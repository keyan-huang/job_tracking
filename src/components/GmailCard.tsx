import { useState } from 'react'
import { formatWhen } from '../lib/helperText'
import { checkGmail, connectGmail, disconnectGmail, HELPER_OFFLINE, HelperOffline, type GmailStatus } from '../lib/helperClient'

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
        setMessage({ kind: 'success', text: `Connected ${out.email}. ${result.updates} status ${result.updates === 1 ? 'update' : 'updates'} found.` })
      } else if (kind === 'check') {
        const result = await checkGmail()
        setMessage({
          kind: 'success',
          text: `Checked ${result.emailsRead} new ${result.emailsRead === 1 ? 'email' : 'emails'}: ${result.updates} status ${result.updates === 1 ? 'update' : 'updates'}.`,
        })
      } else {
        if (!window.confirm('Disconnect Gmail? Jobpot will stop updating statuses from your email.')) return
        await disconnectGmail()
      }
      onChange()
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof HelperOffline ? HELPER_OFFLINE : (err as Error).message })
    } finally {
      setBusy('')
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
            Connect Gmail so Jobpot can update each application from replies, and save outreach messages as drafts. Your
            email is read on this computer only; Jobpot keeps just the status and one short line from each update.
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
          <p className="muted">Checked automatically during your daily search.</p>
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
