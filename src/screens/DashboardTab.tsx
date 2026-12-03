import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, ApiError, getApplied, getDocuments, type AppliedJob, type AppStatus, type DocSummary } from '../api'
import { AddApplication, ImportApplications } from '../components/AddApplication'
import { GmailCard } from '../components/GmailCard'
import { JobDetails } from '../components/JobDetails'
import { ProgressTrack } from '../components/ProgressTrack'
import { getGmailStatus, type GmailStatus } from '../lib/helperClient'
import { EDITABLE, formatDay, PIPELINE, STATUS_LABELS } from '../lib/stages'

type Filter = AppStatus | 'no_reply' | 'all' | 'starred'
type Sort = 'applied' | 'updated' | 'company'

const SORTS: Record<Sort, string> = { applied: 'Newest applications', updated: 'Recently updated', company: 'Company A–Z' }

export function DashboardTab() {
  const [jobs, setJobs] = useState<AppliedJob[] | null>(null)
  const [docs, setDocs] = useState<DocSummary[]>([])
  const [gmail, setGmail] = useState<GmailStatus | 'offline' | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('applied')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState<'add' | 'import' | null>(null)

  const load = useCallback(async () => {
    const [applied, documents] = await Promise.all([getApplied(), getDocuments()])
    setJobs(applied.jobs)
    setDocs(documents.documents)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([getApplied(), getDocuments()])
      .then(([applied, documents]) => {
        if (!active) return
        setJobs(applied.jobs)
        setDocs(documents.documents)
      })
      .catch(() => active && setError("Couldn't load your applications. Refresh to try again."))
    getGmailStatus()
      .then((s) => active && setGmail(s))
      .catch(() => active && setGmail('offline'))
    return () => {
      active = false
    }
  }, [])

  // Keep checking while the AI agent writes a message, so it shows up when ready.
  const pending = docs.some((d) => d.status === 'pending')
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => {
      getDocuments()
        .then((d) => setDocs(d.documents))
        .catch(() => {})
    }, 5000)
    return () => window.clearInterval(timer)
  }, [pending])

  const shown = useMemo(() => {
    if (!jobs) return []
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const list = jobs.filter((j) => {
      if (filter === 'starred' ? !j.starred : filter !== 'all' && j.displayStatus !== filter) return false
      const haystack = `${j.company} ${j.title} ${j.location} ${j.label} ${j.salary}`.toLowerCase()
      return words.every((w) => haystack.includes(w))
    })
    return list.sort((a, b) => {
      if (sort === 'company') return a.company.localeCompare(b.company)
      if (sort === 'updated') return b.updatedAt - a.updatedAt
      // Applications with an unknown date go last, since the date shown for them is just when they were added.
      return Number(a.appliedAt === null || a.appliedDateUnknown) - Number(b.appliedAt === null || b.appliedDateUnknown) || (b.appliedAt ?? 0) - (a.appliedAt ?? 0)
    })
  }, [jobs, filter, query, sort])

  async function setStatus(job: AppliedJob, status: AppStatus) {
    setNotice(null)
    try {
      await api(`/jobs/${job.id}/status`, { method: 'PUT', json: { status } })
      await load()
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof ApiError ? err.message : 'Couldn’t save that. Try again.' })
    }
  }

  const refresh = () => load().catch(() => setNotice({ kind: 'error', text: "Couldn't refresh your applications." }))

  if (error) {
    return (
      <p className="error" role="alert">
        {error}
      </p>
    )
  }
  if (!jobs) return <p className="muted">Loading…</p>

  const counts = PIPELINE.map((s) => [s, jobs.filter((j) => j.displayStatus === s).length] as const)
  const starred = jobs.filter((j) => j.starred).length
  const savedCount = jobs.filter((j) => j.status === 'saved').length
  const applicationCount = jobs.length - savedCount
  const openJob = jobs.find((j) => j.id === openId) ?? null
  const toReview = jobs.filter((j) => j.needsReview).length

  // Gmail sits at the top until it's connected, then moves below the table.
  const gmailConnected = gmail !== null && gmail !== 'offline' && gmail.connected
  const gmailCard = (
    <GmailCard
      status={gmail}
      onChange={() => {
        getGmailStatus()
          .then(setGmail)
          .catch(() => setGmail('offline'))
        refresh()
      }}
    />
  )

  return (
    <div className="dashboard">
      {!gmailConnected && gmailCard}
      <div className="dashboard-bar">
        <p className="muted">
          {applicationCount} {applicationCount === 1 ? 'application' : 'applications'} · {savedCount} saved
          {toReview > 0 && (
            <>
              {' '}
              · <strong className="review-count">{toReview} to review from email</strong>
            </>
          )}
        </p>
        <div className="actions">
          <button type="button" className="button button-primary button-small" onClick={() => setAdding('add')}>
            Add a job
          </button>
          <button type="button" className="button button-quiet button-small" onClick={() => setAdding('import')}>
            Import a file
          </button>
        </div>
      </div>

      {notice && (
        <p className={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}

      {!jobs.length ? (
        <div className="empty">
          <p className="empty-title">No saved jobs or applications yet</p>
          <p className="muted">
            When you apply from Matches and confirm you submitted, the job shows up here. Applied somewhere else? Add it
            or import a spreadsheet. You can also save a job for later without marking it applied.
          </p>
        </div>
      ) : (
        <>
          <div className="dashboard-controls">
            <label className="search-field">
              <span className="visually-hidden">Search jobs and applications</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search company, title, location, or label"
              />
            </label>
            <label className="sort-field">
              <span className="fine-print muted">Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {(Object.keys(SORTS) as Sort[]).map((s) => (
                  <option key={s} value={s}>
                    {SORTS[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pipeline" role="group" aria-label="Filter by status">
            <button type="button" className="pill" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
              All <span>{jobs.length}</span>
            </button>
            {starred > 0 && (
              <button type="button" className="pill" aria-pressed={filter === 'starred'} onClick={() => setFilter('starred')}>
                ★ Starred <span>{starred}</span>
              </button>
            )}
            {counts
              .filter(([, n]) => n > 0)
              .map(([s, n]) => (
                <button key={s} type="button" className="pill" aria-pressed={filter === s} onClick={() => setFilter(s)}>
                  {STATUS_LABELS[s]} <span>{n}</span>
                </button>
              ))}
          </div>

          {shown.length === 0 ? (
            <p className="muted">No jobs match. Clear the search or pick another filter.</p>
          ) : (
            <div className="table-scroll">
              <table className="apps">
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="visually-hidden">Starred</span>
                    </th>
                    <th scope="col">Job</th>
                    <th scope="col">How far it got</th>
                    <th scope="col">Status</th>
                    <th scope="col">Applied</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((job) => (
                    <tr key={job.id} className={job.displayStatus === 'no_reply' ? 'is-quiet' : undefined}>
                      <td className="apps-star">{job.starred && <span aria-label="Starred">★</span>}</td>
                      <td className="apps-main">
                        <button type="button" className="apps-open" onClick={() => setOpenId(job.id)}>
                          <span className="apps-company">{job.company}</span>
                          <span className="apps-title">{job.title.trim() || 'Untitled role'}</span>
                        </button>
                        <span className="apps-meta">
                          {[job.location, job.label, job.salary].filter(Boolean).join(' · ')}
                          {job.needsReview && job.suggestedStatus && (
                            <span className="apps-flag"> Email suggests {STATUS_LABELS[job.suggestedStatus]}</span>
                          )}
                        </span>
                      </td>
                      <td>
                        <ProgressTrack furthest={job.furthest} status={job.status} />
                      </td>
                      <td>
                        <label className="status-select">
                          <span className="visually-hidden">Status for {job.title} at {job.company}</span>
                          <select value={job.status} onChange={(e) => setStatus(job, e.target.value as AppStatus)}>
                            {EDITABLE.map((s) => (
                              <option key={s} value={s}>
                                {STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </label>
                        {job.displayStatus === 'no_reply' && <span className="apps-quiet fine-print">No reply in 30+ days</span>}
                      </td>
                      <td className="apps-date">{job.appliedAt === null ? <span className="muted">Not applied</span> : job.appliedDateUnknown ? <span className="muted">Unknown</span> : formatDay(job.appliedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {gmailConnected && gmailCard}

      <JobDetails
        job={openJob}
        docs={docs}
        onClose={() => setOpenId(null)}
        onChanged={refresh}
        onRemoved={(text) => {
          setOpenId(null)
          setNotice({ kind: 'success', text })
          refresh()
        }}
      />
      <AddApplication
        open={adding === 'add'}
        onClose={() => setAdding(null)}
        onAdded={(text) => {
          setAdding(null)
          setNotice({ kind: 'success', text })
          refresh()
        }}
      />
      <ImportApplications
        open={adding === 'import'}
        onClose={() => setAdding(null)}
        onImported={(text) => {
          setAdding(null)
          setNotice({ kind: 'success', text })
          refresh()
        }}
      />
    </div>
  )
}
