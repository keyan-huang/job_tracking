import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  api,
  ApiError,
  getJobDetails,
  type AppliedJob,
  type AppStatus,
  type ContactPurpose,
  type DocSummary,
  type JobDetails as Details,
} from '../api'
import { documentBlob, downloadBlob } from '../lib/documentPdf'
import { HELPER_OFFLINE, HelperOffline, helperOnline, writeDocument } from '../lib/helperClient'
import { sourceLabel } from '../lib/helperText'
import {
  CONTACT_LABELS,
  dayValue,
  EDITABLE,
  formatDay,
  isWebLink,
  SOURCE_TEXT,
  STATUS_LABELS,
} from '../lib/stages'
import { Outreach } from './Outreach'
import { ProgressTrack } from './ProgressTrack'

type Props = {
  job: AppliedJob | null
  docs: DocSummary[]
  onClose: () => void
  // Called after anything changes, so the dashboard list stays current.
  onChanged: () => void
  onRemoved: (text: string) => void
}

type Message = { kind: 'error' | 'success'; text: string; section: string } | null

const DOC_NAMES: Record<string, string> = { resume: 'Tailored resume', cover_letter: 'Cover letter' }

function errorText(err: unknown) {
  if (err instanceof HelperOffline) return HELPER_OFFLINE
  return err instanceof ApiError ? err.message : 'Couldn’t save that. Try again.'
}

function contactHref(value: string) {
  if (isWebLink(value)) return value
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`
  return null
}

export function JobDetails({ job, docs, onClose, onChanged, onRemoved }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  // Everything loaded or shown is tagged with its job, so switching jobs never shows the previous one's details.
  const [loaded, setLoaded] = useState<{ id: string; details: Details | null; error: string } | null>(null)
  const [tagged, setMessage] = useState<(Message & { id: string }) | null>(null)
  const [busy, setBusy] = useState('')

  // The list refreshes after every save, so follow the job by id rather than by object.
  const jobId = job?.id ?? null
  const details = loaded?.id === jobId ? loaded.details : null
  const loadError = loaded?.id === jobId ? loaded.error : ''
  const message = tagged?.id === jobId ? tagged : null

  const load = useCallback(async (id: string) => {
    try {
      const data = await getJobDetails(id)
      setLoaded({ id, details: data, error: '' })
    } catch {
      setLoaded({ id, details: null, error: 'Couldn’t load this application. Close it and try again.' })
    }
  }, [])

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (jobId && !dialog.open) dialog.showModal()
    if (!jobId && dialog.open) dialog.close()
  }, [jobId])

  useEffect(() => {
    if (!jobId) return
    let active = true
    getJobDetails(jobId)
      .then((data) => active && setLoaded({ id: jobId, details: data, error: '' }))
      .catch(() => active && setLoaded({ id: jobId, details: null, error: 'Couldn’t load this application. Close it and try again.' }))
    return () => {
      active = false
    }
  }, [jobId])

  async function save(section: string, work: () => Promise<unknown>, done: string) {
    if (!job) return
    setBusy(section)
    setMessage(null)
    try {
      await work()
      await load(job.id)
      onChanged()
      setMessage({ kind: 'success', text: done, section, id: job.id })
    } catch (err) {
      setMessage({ kind: 'error', text: errorText(err), section, id: job.id })
    } finally {
      setBusy('')
    }
  }

  const note = (section: string) =>
    message?.section === section ? (
      <p className={`${message.kind} fine-print`} role={message.kind === 'error' ? 'alert' : 'status'}>
        {message.text}
      </p>
    ) : null

  const jobDocs = job ? docs.filter((d) => d.jobId === job.id) : []
  const outreach = jobDocs.find((d) => d.kind === 'outreach')

  async function draftMessage() {
    if (!job) return
    setMessage(null)
    try {
      if (!(await helperOnline())) return setMessage({ kind: 'error', text: HELPER_OFFLINE, section: 'documents', id: job.id })
      const { id } = await api<{ id: string }>(`/jobs/${job.id}/documents`, { json: { kind: 'outreach' } })
      onChanged()
      await writeDocument(id)
    } catch (err) {
      setMessage({ kind: 'error', text: errorText(err), section: 'documents', id: job.id })
    }
  }

  async function download(doc: DocSummary) {
    if (!job) return
    try {
      const { blob, fileName } = await documentBlob(doc, job.company)
      downloadBlob(blob, fileName)
    } catch {
      setMessage({ kind: 'error', text: 'Couldn’t make the PDF. Try again.', section: 'documents', id: job.id })
    }
  }

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sheet-title" onClose={onClose} onCancel={onClose}>
      {job && (
        <div className="sheet-body">
          <header className="sheet-head">
            <div>
              <h2 id="sheet-title">{job.company}</h2>
              <p className="sheet-role">
                {job.url ? (
                  <a href={job.url} target="_blank" rel="noopener noreferrer">
                    {job.title.trim() || 'Untitled role'}
                  </a>
                ) : (
                  job.title.trim() || 'Untitled role'
                )}
              </p>
              <p className="job-meta">{[job.location, sourceLabel(job.source)].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="sheet-head-actions">
              <button
                type="button"
                className="star"
                aria-pressed={details?.starred ?? job.starred}
                aria-label={(details?.starred ?? job.starred) ? 'Remove star' : 'Star this application'}
                onClick={() => save('star', () => api(`/jobs/${job.id}`, { method: 'PATCH', json: { starred: !(details?.starred ?? job.starred) } }), '')}
              >
                {(details?.starred ?? job.starred) ? '★' : '☆'}
              </button>
              <button type="button" className="button button-quiet button-small" onClick={onClose}>
                Close
              </button>
            </div>
          </header>

          {loadError && (
            <p className="error" role="alert">
              {loadError}
            </p>
          )}
          {!details && !loadError && <p className="muted">Loading…</p>}

          {details && (
            <>
              <section className="sheet-section" aria-labelledby="progress-heading">
                <h3 id="progress-heading">Progress</h3>
                <ProgressTrack furthest={job.furthest} status={details.status} size="large" />
                {job.needsReview && job.suggestedStatus && (
                  <div className="review">
                    <p>
                      An email might mean <strong>{STATUS_LABELS[job.suggestedStatus]}</strong>
                      {job.lastUpdate?.quote ? `: “${job.lastUpdate.quote}”` : '.'} Is that right?
                    </p>
                    <div className="job-actions">
                      <button
                        type="button"
                        className="button button-primary button-small"
                        onClick={() => save('status', () => api(`/jobs/${job.id}/status`, { method: 'PUT', json: { status: job.suggestedStatus } }), 'Status updated.')}
                      >
                        Yes, mark {STATUS_LABELS[job.suggestedStatus]}
                      </button>
                      <button
                        type="button"
                        className="button button-quiet button-small"
                        onClick={() => save('status', () => api(`/jobs/${job.id}/status`, { method: 'PUT', json: { status: details.status } }), 'Kept the current status.')}
                      >
                        No, keep {STATUS_LABELS[details.status]}
                      </button>
                    </div>
                  </div>
                )}
                <StatusForm
                  key={`${details.status}-${details.history.length}`}
                  status={details.status}
                  busy={busy === 'status'}
                  onSave={(status, at) =>
                    save('status', () => api(`/jobs/${job.id}/status`, { method: 'PUT', json: { status, at } }), 'Status updated.')
                  }
                />
                {note('status')}
                <ol className="history">
                  {details.appliedAt && !details.history.some((h) => h.status === 'applied' && h.at === details.appliedAt && !h.unsure) && (
                    <li>
                      <span className="history-status">Applied</span>
                      <span className="muted">
                        {details.appliedDateUnknown ? 'Date unknown' : formatDay(details.appliedAt)} ·{' '}
                        {details.origin === 'search' ? SOURCE_TEXT.apply : SOURCE_TEXT[details.origin === 'manual' ? 'added' : details.origin === 'email' ? 'gmail' : 'import']}
                      </span>
                    </li>
                  )}
                  {details.history.map((h, i) => (
                    <li key={i} className={h.unsure ? 'is-unsure' : undefined}>
                      <span className="history-status">
                        {STATUS_LABELS[h.status] ?? h.status}
                        {h.unsure && <span className="muted"> (suggested)</span>}
                      </span>
                      <span className="muted">
                        {h.dateUnknown ? 'Status when it was ' + (h.source === 'import' ? 'imported' : 'added') : `${formatDay(h.at)} · ${SOURCE_TEXT[h.source] ?? h.source}`}
                      </span>
                      {h.quote && <span className="history-quote">“{h.quote}”</span>}
                    </li>
                  ))}
                </ol>
              </section>

              {details.appliedAt !== null && details.status !== 'saved' && (
                <SentSection
                  details={details}
                  busy={busy === 'sent'}
                  onResumeUnknown={() =>
                    save('sent', () => api(`/jobs/${job.id}/submission`, { method: 'PATCH', json: { resumeUnknown: true } }), 'Marked as not known.')
                  }
                />
              )}
              {note('sent')}

              <section className="sheet-section" aria-labelledby="notes-heading">
                <h3 id="notes-heading">Notes</h3>
                <TextSave
                  key={`notes-${details.notes}`}
                  label="Notes"
                  initial={details.notes}
                  rows={5}
                  placeholder="Who you spoke with, what they asked, what to follow up on."
                  busy={busy === 'notes'}
                  onSave={(notes) => save('notes', () => api(`/jobs/${job.id}`, { method: 'PATCH', json: { notes } }), 'Notes saved.')}
                  saveLabel="Save notes"
                />
                {note('notes')}
              </section>

              <section className="sheet-section" aria-labelledby="contacts-heading">
                <h3 id="contacts-heading">Contacts</h3>
                {details.contacts.length > 0 && (
                  <ul className="contact-list">
                    {details.contacts.map((contact) => {
                      const href = contactHref(contact.value)
                      return (
                        <li key={contact.id}>
                          <div>
                            <p>
                              <strong>{contact.name || contact.value}</strong>{' '}
                              <span className="contact-purpose">{CONTACT_LABELS[contact.purpose]}</span>
                            </p>
                            {contact.name && (
                              <p className="fine-print">
                                {href ? (
                                  <a className="link" href={href} target="_blank" rel="noopener noreferrer">
                                    {contact.value}
                                  </a>
                                ) : (
                                  contact.value
                                )}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            className="link fine-print"
                            onClick={() => save('contacts', () => api(`/jobs/${job.id}/contacts/${contact.id}`, { method: 'DELETE' }), 'Contact removed.')}
                          >
                            Remove
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <ContactForm
                  busy={busy === 'contacts'}
                  onAdd={(contact) =>
                    save('contacts', () => api(`/jobs/${job.id}/contacts`, { json: contact }), 'Contact added.')
                  }
                />
                {note('contacts')}
              </section>

              <section className="sheet-section" aria-labelledby="documents-heading">
                <h3 id="documents-heading">Documents and messages</h3>
                <ul className="doc-list">
                  {(['resume', 'cover_letter'] as const).map((kind) => {
                    const doc = jobDocs.find((d) => d.kind === kind)
                    return (
                      <li key={kind}>
                        <span>{DOC_NAMES[kind]}</span>
                        {doc?.status === 'ready' ? (
                          <button type="button" className="link fine-print" onClick={() => download(doc)}>
                            Download PDF
                          </button>
                        ) : (
                          <span className="muted fine-print">
                            {doc?.status === 'pending' ? 'Writing…' : details.origin === 'search' ? 'Write it from Matches before applying' : 'None'}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
                <div className="job-actions">
                  <button type="button" className="button button-quiet button-small" onClick={draftMessage} disabled={outreach?.status === 'pending'}>
                    {outreach?.status === 'pending'
                      ? 'Writing message…'
                      : outreach?.status === 'ready'
                        ? 'Rewrite message'
                        : outreach?.status === 'failed'
                          ? 'Try message again'
                          : 'Draft message'}
                  </button>
                </div>
                {outreach?.status === 'pending' && (
                  <p className="muted fine-print" role="status">
                    Your AI agent is writing a LinkedIn note and an email. It usually takes 1–3 minutes.
                  </p>
                )}
                {outreach?.status === 'failed' && outreach.error && <p className="error fine-print">{outreach.error}</p>}
                {outreach?.status === 'ready' && <Outreach doc={outreach} />}
                {note('documents')}
              </section>

              <section className="sheet-section" aria-labelledby="description-heading">
                <h3 id="description-heading">Job description</h3>
                <p className="muted fine-print">
                  A copy saved in Jobpot, so you still have it after the posting comes down. Paste it from the posting.
                </p>
                <TextSave
                  key={`description-${details.description}`}
                  label="Job description"
                  initial={details.description}
                  rows={details.description ? 10 : 4}
                  placeholder="Paste the job description here."
                  busy={busy === 'description'}
                  onSave={(description) =>
                    save('description', () => api(`/jobs/${job.id}`, { method: 'PATCH', json: { description } }), 'Job description saved.')
                  }
                  saveLabel="Save description"
                />
                {note('description')}
              </section>

              <section className="sheet-section" aria-labelledby="info-heading">
                <h3 id="info-heading">Job details</h3>
                <InfoForm
                  key={JSON.stringify([details.title, details.company, details.location, details.salary, details.label, details.url, details.appliedAt, details.lastContactAt])}
                  details={details}
                  busy={busy === 'info'}
                  onSave={(changes) => save('info', () => api(`/jobs/${job.id}`, { method: 'PATCH', json: changes }), 'Details saved.')}
                />
                {note('info')}
              </section>

              <section className="sheet-section sheet-remove">
                {details.origin === 'search' ? (
                  <>
                    <p className="muted fine-print">Didn’t actually apply? Move it back to Matches.</p>
                    <button
                      type="button"
                      className="link fine-print"
                      onClick={async () => {
                        try {
                          await api(`/jobs/${job.id}/applied`, { method: 'DELETE' })
                          onRemoved(`Moved ${job.title} at ${job.company} back to Matches.`)
                        } catch (err) {
                          setMessage({ kind: 'error', text: errorText(err), section: 'remove', id: job.id })
                        }
                      }}
                    >
                      Move back to Matches
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="link fine-print"
                    onClick={async () => {
                      if (!window.confirm(`Delete ${job.title} at ${job.company}? Its notes, contacts, and history are deleted too.`)) return
                      try {
                        await api(`/jobs/${job.id}`, { method: 'DELETE' })
                        onRemoved(`Deleted ${job.title} at ${job.company}.`)
                      } catch (err) {
                        setMessage({ kind: 'error', text: errorText(err), section: 'remove', id: job.id })
                      }
                    }}
                  >
                    Delete this job
                  </button>
                )}
                {note('remove')}
              </section>
            </>
          )}
        </div>
      )}
    </dialog>
  )
}

function StatusForm({ status, busy, onSave }: { status: AppStatus; busy: boolean; onSave: (status: AppStatus, at: string) => void }) {
  const [value, setValue] = useState(status)
  const [today] = useState(() => dayValue(Date.now()))
  const [day, setDay] = useState(today)
  return (
    <form
      className="status-form"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(value, day)
      }}
    >
      <label className="field">
        <span className="fine-print">Status</span>
        <select value={value} onChange={(e) => setValue(e.target.value as AppStatus)}>
          {EDITABLE.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="fine-print">When</span>
        <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} required />
      </label>
      <button type="submit" className="button button-primary button-small" disabled={busy}>
        {busy ? 'Saving…' : 'Update status'}
      </button>
    </form>
  )
}

type TextSaveProps = {
  label: string
  initial: string
  rows: number
  placeholder: string
  busy: boolean
  saveLabel: string
  onSave: (value: string) => void
}

function TextSave({ label, initial, rows, placeholder, busy, saveLabel, onSave }: TextSaveProps) {
  const [value, setValue] = useState(initial)
  const changed = value !== initial
  return (
    <div className="text-save">
      <textarea aria-label={label} rows={rows} value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} />
      <div>
        <button type="button" className="button button-quiet button-small" disabled={busy || !changed} onClick={() => onSave(value)}>
          {busy ? 'Saving…' : saveLabel}
        </button>
      </div>
    </div>
  )
}

function ContactForm({ busy, onAdd }: { busy: boolean; onAdd: (c: { name: string; value: string; purpose: ContactPurpose }) => void }) {
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [purpose, setPurpose] = useState<ContactPurpose>('recruiter')
  function submit(e: FormEvent) {
    e.preventDefault()
    onAdd({ name, value, purpose })
    setName('')
    setValue('')
  }
  return (
    <form className="contact-form" onSubmit={submit}>
      <label className="field">
        <span className="fine-print">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
      </label>
      <label className="field">
        <span className="fine-print">Email, profile link, or phone</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={500} required />
      </label>
      <label className="field">
        <span className="fine-print">Who they are</span>
        <select value={purpose} onChange={(e) => setPurpose(e.target.value as ContactPurpose)}>
          {(Object.keys(CONTACT_LABELS) as ContactPurpose[]).map((p) => (
            <option key={p} value={p}>
              {CONTACT_LABELS[p]}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="button button-quiet button-small" disabled={busy}>
        Add contact
      </button>
    </form>
  )
}

function InfoForm({ details, busy, onSave }: { details: Details; busy: boolean; onSave: (changes: Record<string, unknown>) => void }) {
  const [form, setForm] = useState({
    title: details.title,
    company: details.company,
    location: details.location,
    salary: details.salary,
    label: details.label,
    url: details.url,
    appliedAt: details.appliedAt && !details.appliedDateUnknown ? dayValue(details.appliedAt) : '',
    lastContactAt: details.lastContactAt ? dayValue(details.lastContactAt) : '',
  })
  const [today] = useState(() => dayValue(Date.now()))
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const canEditLink = details.origin !== 'search'
  function submit(e: FormEvent) {
    e.preventDefault()
    const changes: Record<string, unknown> = {}
    for (const key of ['title', 'company', 'location', 'salary', 'label'] as const) {
      if (form[key] !== details[key]) changes[key] = form[key]
    }
    if (canEditLink && form.url !== details.url) changes.url = form.url
    const originalDay = details.appliedAt && !details.appliedDateUnknown ? dayValue(details.appliedAt) : ''
    if (form.appliedAt && form.appliedAt !== originalDay) changes.appliedAt = form.appliedAt
    if (form.lastContactAt !== (details.lastContactAt ? dayValue(details.lastContactAt) : '')) changes.lastContactAt = form.lastContactAt
    if (Object.keys(changes).length) onSave(changes)
  }
  return (
    <form className="info-form" onSubmit={submit}>
      <label className="field">
        <span className="fine-print">Job title</span>
        <input value={form.title} onChange={set('title')} maxLength={200} required={details.title !== ''} />
      </label>
      <label className="field">
        <span className="fine-print">Company</span>
        <input value={form.company} onChange={set('company')} maxLength={200} required />
      </label>
      <label className="field">
        <span className="fine-print">Location</span>
        <input value={form.location} onChange={set('location')} maxLength={200} />
      </label>
      <label className="field">
        <span className="fine-print">Salary</span>
        <input value={form.salary} onChange={set('salary')} maxLength={100} placeholder="$120k–$140k" />
      </label>
      <label className="field">
        <span className="fine-print">Label</span>
        <input value={form.label} onChange={set('label')} maxLength={60} placeholder="Fintech" />
      </label>
      <label className="field">
        <span className="fine-print">Applied on</span>
        <input type="date" value={form.appliedAt} max={today} onChange={set('appliedAt')} disabled={details.appliedAt === null} />
        {details.appliedAt === null && <span className="hint">Change the status to Applied after submitting.</span>}
        {details.appliedDateUnknown && !form.appliedAt && <span className="hint">Not known yet.</span>}
      </label>
      <label className="field">
        <span className="fine-print">Last contact</span>
        <input type="date" value={form.lastContactAt} max={today} onChange={set('lastContactAt')} />
      </label>
      <label className="field field-wide">
        <span className="fine-print">Job link</span>
        <input
          value={form.url}
          onChange={set('url')}
          type="url"
          maxLength={1000}
          readOnly={!canEditLink}
          placeholder="https://"
        />
        {!canEditLink && <span className="hint">Links from your daily search stay as they are.</span>}
      </label>
      <div className="field-wide">
        <button type="submit" className="button button-quiet button-small" disabled={busy}>
          {busy ? 'Saving…' : 'Save details'}
        </button>
      </div>
    </form>
  )
}

const RESUME_TEXT: Record<string, (name: string) => string> = {
  tailored: () => 'The tailored resume Jobpot wrote for this job',
  uploaded: (name) => `Your uploaded resume${name ? `: ${name}` : ''}`,
  unknown: () => 'Not known which resume you sent',
}

// What the employer received, saved when the user confirmed they applied. Later edits don't change it.
function SentSection({ details, busy, onResumeUnknown }: { details: Details; busy: boolean; onResumeUnknown: () => void }) {
  const sent = details.submission
  return (
    <section className="sheet-section" aria-labelledby="sent-heading">
      <h3 id="sent-heading">What you sent</h3>
      {!sent ? (
        <p className="muted">
          Not recorded. Jobpot keeps a copy of the resume and job description only for applications you send with its
          Apply button.
        </p>
      ) : (
        <>
          <p className="muted fine-print">Saved when you applied on {formatDay(sent.submittedAt)}. Later edits don’t change it.</p>
          <div className="sent-item">
            <p>
              <strong>{RESUME_TEXT[sent.resumeSource]?.(sent.resumeName) ?? 'Resume'}</strong>
              {sent.resumeVersionAt && <span className="muted"> · version from {formatDay(sent.resumeVersionAt)}</span>}
            </p>
            {sent.resumeSource !== 'unknown' && (
              <>
                {sent.resumeText && (
                  <details className="sent-text">
                    <summary>Show the resume text</summary>
                    <p>{sent.resumeText}</p>
                  </details>
                )}
                <p className="fine-print muted">
                  This is the file Jobpot attached. Uploaded a different one in the form?{' '}
                  <button
                    type="button"
                    className="link fine-print"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Mark the resume for this application as not known? Its saved copy is removed, so Insights won’t rely on it.')) onResumeUnknown()
                    }}
                  >
                    That’s not what I sent
                  </button>
                </p>
              </>
            )}
          </div>
          <div className="sent-item">
            {sent.description ? (
              <>
                <p>
                  <strong>Job description</strong>
                  <span className="muted">
                    {' '}
                    · {sent.descriptionSource === 'posting' ? 'read from the posting right after you applied' : 'as it was when you applied'}
                  </span>
                </p>
                <details className="sent-text">
                  <summary>Show the job description</summary>
                  <p>{sent.description}</p>
                </details>
              </>
            ) : (
              <p className="muted">
                No copy of the job description was saved. If you paste it under Job description below, Insights can still
                use it.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
