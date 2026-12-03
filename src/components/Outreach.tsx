import { useEffect, useState } from 'react'
import { getDocument, type DocSummary } from '../api'

function parseOutreach(content: string) {
  const part = (name: string) => content.match(new RegExp(`===${name}===\\s*([\\s\\S]*?)\\s*(?====[A-Z ]+===|$)`))?.[1]?.trim() ?? ''
  return { linkedin: part('LINKEDIN'), subject: part('SUBJECT'), email: part('EMAIL') }
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="button button-quiet button-small"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? 'Copied' : label}
    </button>
  )
}

export function Outreach({ doc }: { doc: DocSummary & { content?: string } }) {
  const [content, setContent] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    getDocument(doc.id).then((full) => active && setContent(full.content)).catch(() => {})
    return () => {
      active = false
    }
  }, [doc.id, doc.updatedAt])
  if (!content) return null
  const parts = parseOutreach(content)
  return (
    <div className="outreach">
      <div className="outreach-part">
        <p className="outreach-label">LinkedIn note ({parts.linkedin.length} characters)</p>
        <p className="outreach-text">{parts.linkedin}</p>
        <CopyButton text={parts.linkedin} label="Copy note" />
      </div>
      <div className="outreach-part">
        <p className="outreach-label">Email: {parts.subject}</p>
        <p className="outreach-text">{parts.email}</p>
        <div className="job-actions">
          {doc.gmailDraftId ? (
            <a className="button button-quiet button-small" href="https://mail.google.com/mail/u/0/#drafts" target="_blank" rel="noopener noreferrer">
              Open Gmail drafts
            </a>
          ) : null}
          <CopyButton text={`${parts.subject}\n\n${parts.email}`} label="Copy email" />
        </div>
        <p className="muted fine-print">
          {doc.gmailDraftId
            ? 'Saved as a draft in your Gmail with no recipient. Add who it’s to, review it, and send it yourself.'
            : doc.error || 'Connect Gmail to save this as a draft automatically.'}
        </p>
      </div>
    </div>
  )
}
