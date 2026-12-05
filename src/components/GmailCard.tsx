import { useState } from 'react'
import { formatWhen } from '../lib/helperText'
import { checkGmail, connectGmail, disconnectGmail, HELPER_OFFLINE, HelperOffline, type GmailCheckResult, type GmailStatus } from '../lib/helperClient'

function checkMessage(result: GmailCheckResult) {
  const updates = `${result.updates} status ${result.updates === 1 ? 'update' : 'updates'}`
  if (result.discoveryUnavailable || result.applicationsAdded === undefined) {
    return `${updates} found. Update the Jobpot website and helper to also discover missing applications.`
  }
  const added = `${result.applicationsAdded} new ${result.applicationsAdded === 1 ? 'application' : 'applications'} added`
  const skipped = result.discoverySkipped
    ? ` ${result.discoverySkipped} ${result.discoverySkipped === 1 ? 'confirmation was' : 'confirmations were'} skipped because the details were unclear.`
    : ''
  return `${added}, ${updates}.${skipped}${result.discoveryPending ? ' The search time limit was reached; remaining emails will be checked next time.' : ''}`
}

export function GmailCard({ status, onChange }: { status: GmailStatus | 'offline' | null; onChange: () => void }) {
  const [busy, setBusy] = useState<'' | 'connect' | 'check' | 'disconnect'>('')
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  async function run(kind: 'connect' | 'check' | 'disconnect') {
    setBusy(kind)
    setMessage(null)
    try {
      if (kind === 'connect') {
        const out = await connectGmail()
        setMessage({ kind: 'success', text: `Connected ${out.email}. Checking for updates…` })
        const result = await checkGmail()
        setMessage({ kind: 'success', text: `Connected ${out.email}. ${checkMessage(result)}` })
      } else if (kind === 'check') {
        const result = await checkGmail()
        setMessage({
          kind: 'success',
          text: checkMessage(result),
        })
      } else {
        if (!window.confirm('Disconnect Gmail? Jobpot will stop updating statuses from your email.')) return
        await disconnectGmail()
      }
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof HelperOffline ? HELPER_OFFLINE : (err as Error).message })
    } finally {
      setBusy('')
      onChange()
    }
  }

  return (
    <section className="gmail-card" aria-labelledby="gmail-heading">
      <h2 id="gmail-heading">Gmail</h2>
      {status === null && <p className="muted">Checking…</p>}
      {status === 'offline' && <p className="muted">{HELPER_OFFLINE}</p>}
      {status && status !== 'offline' && !status.connected && (
        <>
          <p>
            Connect Gmail so Jobpot can find application confirmations from the past 90 days, add missing applications,
            update statuses from replies, and save outreach messages as drafts. Gmail access stays on this computer.
            Copilot reads matching confirmation excerpts; Jobpot saves application details and short email references.
          </p>
          <div className="actions">
            <button type="button" className="button button-primary" onClick={() => run('connect')} disabled={!!busy}>
              {busy === 'connect' ? 'Waiting for Google sign-in…' : 'Connect Gmail'}
            </button>
          </div>
        </>
      )}
      {status && status !== 'offline' && status.connected && (
        <>
          <p className="computer-state">
            <span className="dot" aria-hidden="true" /> Connected: {status.email}
            <span className="muted">
              {' '}
              · {status.lastCheckedAt ? `last checked ${formatWhen(status.lastCheckedAt)}` : 'not checked yet'}
            </span>
          </p>
          <p className="muted">
            Finds confirmations from the past 90 days on the first check, adds missing applications without duplicates,
            and updates existing statuses. Checked automatically during your daily search.
          </p>
          <div className="actions">
            <button type="button" className="button button-primary button-small" onClick={() => run('check')} disabled={!!busy}>
              {busy === 'check' ? 'Checking Gmail…' : 'Check Gmail now'}
            </button>
            <button type="button" className="button button-quiet button-small" onClick={() => run('disconnect')} disabled={!!busy}>
              Disconnect
            </button>
          </div>
        </>
      )}
      {message && (
        <p className={message.kind === 'error' ? 'error' : 'success'} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}
    </section>
  )
}
