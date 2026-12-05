import { useId, useRef, useState } from 'react'
import { api, ApiError, type Me } from '../api'
import { extractResumeText } from '../lib/resumeText'

const MAX_BYTES = 1_900_000

// LinkedIn's "Save to PDF" export, read in the browser. Only the text is sent and stored, for the Insight report.
export function LinkedInUpload({ linkedin, onChanged }: { linkedin: Me['linkedin']; onChanged: () => void }) {
  const [status, setStatus] = useState<'idle' | 'reading' | 'saving' | 'removing'>('idle')
  const [error, setError] = useState('')
  const [replacing, setReplacing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const id = useId()

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError('')
    if (!file.name.toLowerCase().endsWith('.pdf')) return setError('Upload the PDF that LinkedIn makes with More > Save to PDF.')
    if (file.size > MAX_BYTES) return setError('Choose a PDF under 1.9 MB.')
    try {
      setStatus('reading')
      const text = await extractResumeText(file)
      setStatus('saving')
      await api('/linkedin', { method: 'PUT', json: { fileName: file.name, text } })
      setReplacing(false)
      onChanged()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "We couldn't open this PDF. Make sure it isn't password-protected, then try again.",
      )
    } finally {
      setStatus('idle')
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function remove() {
    setError('')
    setStatus('removing')
    try {
      await api('/linkedin', { method: 'DELETE' })
      onChanged()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't remove it. Try again.")
    } finally {
      setStatus('idle')
    }
  }

  const busy = status !== 'idle'
  return (
    <section aria-labelledby="linkedin-pdf-heading">
      <h2 id="linkedin-pdf-heading">LinkedIn profile</h2>
      <p className="muted">
        Insights compares your LinkedIn with your résumé and the jobs you apply to. On LinkedIn, open your profile, choose More,
        then Save to PDF, and upload that file. Only its text is kept.
      </p>
      {linkedin && (
        <div className="resume-row">
          <div>
            <p className="resume-name">{linkedin.fileName}</p>
            <p className="muted">
              Uploaded {new Date(linkedin.uploadedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}, with{' '}
              {linkedin.wordCount.toLocaleString()} words read
            </p>
          </div>
          <div className="resume-actions">
            <button type="button" className="button button-quiet" onClick={() => setReplacing((r) => !r)} disabled={busy}>
              {replacing ? 'Cancel' : 'Replace'}
            </button>
            <button type="button" className="button button-quiet" onClick={remove} disabled={busy}>
              {status === 'removing' ? 'Removing…' : 'Remove'}
            </button>
          </div>
        </div>
      )}
      {(!linkedin || replacing) && (
        <div className="upload">
          <label htmlFor={id} className={`dropzone${busy ? ' is-busy' : ''}`}>
            <span className="dropzone-title">
              {status === 'reading' ? 'Reading your LinkedIn PDF…' : status === 'saving' ? 'Saving…' : 'Upload your LinkedIn PDF'}
            </span>
            <span className="dropzone-hint">The PDF from LinkedIn’s More &gt; Save to PDF, up to 1.9 MB.</span>
          </label>
          <input
            ref={inputRef}
            id={id}
            className="visually-hidden"
            type="file"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={(event) => handleFile(event.target.files?.[0])}
          />
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
