import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, type ApplicationDraft, type ImportResult } from '../api'
import { COLUMN_HELP, readApplications } from '../lib/csv'
import { dayValue, EDITABLE, STATUS_LABELS } from '../lib/stages'

function useModal(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return ref
}

type AddProps = { open: boolean; onClose: () => void; onAdded: (text: string) => void }

const EMPTY = { company: '', title: '', location: '', url: '', status: 'applied', appliedAt: dayValue(Date.now()), salary: '', label: '', notes: '' }

// For applications sent outside Jobpot: another job site, a referral, or an email.
export function AddApplication({ open, onClose, onAdded }: AddProps) {
  const ref = useModal(open)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [today] = useState(() => dayValue(Date.now()))
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/applications', { json: form })
      onAdded(`Added ${form.title} at ${form.company}.`)
      setForm({ ...EMPTY, appliedAt: dayValue(Date.now()) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t add that. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={ref} className="form-dialog" aria-labelledby="add-title" onClose={onClose} onCancel={onClose}>
      <form onSubmit={submit} className="form-dialog-body">
        <h2 id="add-title">Add a job</h2>
        <p className="muted">Save a job for later, or record an application made outside Jobpot. Saved jobs do not count as applications in Insights.</p>
        <div className="info-form">
          <label className="field">
            <span className="fine-print">Company</span>
            <input value={form.company} onChange={set('company')} maxLength={200} required autoFocus />
          </label>
          <label className="field">
            <span className="fine-print">Job title</span>
            <input value={form.title} onChange={set('title')} maxLength={200} required />
          </label>
          <label className="field">
            <span className="fine-print">Status</span>
            <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value, appliedAt: e.target.value === 'saved' ? '' : f.status === 'saved' ? today : f.appliedAt }))}>
              {EDITABLE.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          {form.status !== 'saved' && <label className="field">
            <span className="fine-print">Applied on</span>
            <input type="date" value={form.appliedAt} max={today} onChange={set('appliedAt')} />
            <span className="hint">Leave empty if you don’t remember.</span>
          </label>}
          <label className="field">
            <span className="fine-print">Location</span>
            <input value={form.location} onChange={set('location')} maxLength={200} />
          </label>
          <label className="field">
            <span className="fine-print">Salary</span>
            <input value={form.salary} onChange={set('salary')} maxLength={100} />
          </label>
          <label className="field field-wide">
            <span className="fine-print">Job link</span>
            <input type="url" value={form.url} onChange={set('url')} maxLength={1000} placeholder="https://" />
          </label>
          <label className="field">
            <span className="fine-print">Label</span>
            <input value={form.label} onChange={set('label')} maxLength={60} placeholder="Fintech" />
          </label>
          <label className="field field-wide">
            <span className="fine-print">Notes</span>
            <textarea rows={3} value={form.notes} onChange={set('notes')} />
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add job'}
          </button>
          <button type="button" className="button button-quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}

type ImportProps = { open: boolean; onClose: () => void; onImported: (text: string) => void }

const VERDICT_TEXT: Record<ImportResult['verdict'], string> = {
  new: 'New',
  duplicate: 'Already in Jobpot',
  possible_duplicate: 'Might be a repeat',
  invalid: 'Can’t import',
}

// Imports a CSV from a spreadsheet or another tracker, after showing what will be added and what will be skipped.
export function ImportApplications({ open, onClose, onImported }: ImportProps) {
  const ref = useModal(open)
  const [fileName, setFileName] = useState('')
  const [drafts, setDrafts] = useState<ApplicationDraft[]>([])
  const [results, setResults] = useState<ImportResult[] | null>(null)
  const [keep, setKeep] = useState<Set<number>>(new Set())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function reset() {
    setFileName('')
    setDrafts([])
    setResults(null)
    setKeep(new Set())
    setError('')
  }

  async function choose(file: File | undefined) {
    reset()
    if (!file) return
    if (file.size > 5_000_000) return setError('Choose a CSV file under 5 MB.')
    setFileName(file.name)
    const { drafts: rows, error: readError } = readApplications(await file.text())
    if (readError) return setError(readError)
    setDrafts(rows)
    setBusy(true)
    try {
      const { results: checked } = await api<{ results: ImportResult[] }>('/applications/import', { json: { rows, preview: true } })
      setResults(checked)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t read that file. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function importRows() {
    setBusy(true)
    setError('')
    try {
      const out = await api<{ imported: number; skipped: number }>('/applications/import', { json: { rows: drafts, keep: [...keep] } })
      onImported(
        `Imported ${out.imported} ${out.imported === 1 ? 'application' : 'applications'}${out.skipped ? `; skipped ${out.skipped}` : ''}.`,
      )
      reset()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t import that. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const adding = results ? results.filter((r) => r.verdict === 'new' || (r.verdict === 'possible_duplicate' && keep.has(r.row))).length : 0
  const close = () => {
    reset()
    onClose()
  }

  return (
    <dialog ref={ref} className="form-dialog form-dialog-wide" aria-labelledby="import-title" onClose={close} onCancel={close}>
      <div className="form-dialog-body">
        <h2 id="import-title">Import applications</h2>
        <p className="muted">
          Choose a CSV file from a spreadsheet or another tracker. The first row needs column names. Jobpot reads:{' '}
          {COLUMN_HELP}. You’ll see what will be added before anything is saved.
        </p>
        <label className="button button-quiet file-button">
          {fileName ? 'Choose a different file' : 'Choose a CSV file'}
          <input type="file" accept=".csv,text/csv" className="visually-hidden" onChange={(e) => choose(e.target.files?.[0])} />
        </label>
        {fileName && <p className="fine-print muted">{fileName}</p>}
        {busy && !results && <p className="muted">Checking the file…</p>}
        {results && (
          <div className="import-preview">
            <p>
              <strong>{adding}</strong> to add ·{' '}
              {results.filter((r) => r.verdict !== 'new' && !(r.verdict === 'possible_duplicate' && keep.has(r.row))).length} skipped
            </p>
            <div className="table-scroll">
              <table className="import-table">
                <thead>
                  <tr>
                    <th scope="col">Row</th>
                    <th scope="col">Application</th>
                    <th scope="col">Status</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.row} className={`verdict-${r.verdict}`}>
                      <td>{r.row + 1}</td>
                      <td>
                        <strong>{r.company || 'No company'}</strong>
                        <br />
                        <span className="muted">{r.title || 'No title'}</span>
                      </td>
                      <td>{r.status ? STATUS_LABELS[r.status] : '—'}</td>
                      <td>
                        <span className="verdict">{VERDICT_TEXT[r.verdict]}</span>
                        {r.message && <span className="fine-print muted"> {r.message}</span>}
                        {r.verdict === 'possible_duplicate' && (
                          <label className="check-inline">
                            <input
                              type="checkbox"
                              checked={keep.has(r.row)}
                              onChange={(e) =>
                                setKeep((k) => {
                                  const next = new Set(k)
                                  if (e.target.checked) next.add(r.row)
                                  else next.delete(r.row)
                                  return next
                                })
                              }
                            />{' '}
                            Import anyway
                          </label>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="button button-primary" disabled={busy || !adding} onClick={importRows}>
            {busy && results ? 'Importing…' : adding ? `Import ${adding} ${adding === 1 ? 'application' : 'applications'}` : 'Import'}
          </button>
          <button type="button" className="button button-quiet" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  )
}
