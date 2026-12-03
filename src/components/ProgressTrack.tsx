import type { AppStatus } from '../api'
import { STAGE_SHORT, STAGES, STATUS_LABELS } from '../lib/stages'

type Props = { furthest: AppStatus; status: AppStatus; size?: 'row' | 'large' }

// How far an application got: filled steps up to the furthest stage, and a closed end when it was rejected or withdrawn.
export function ProgressTrack({ furthest, status, size = 'row' }: Props) {
  if (furthest === 'saved') return <span className="muted fine-print">Saved · not applied</span>
  const reached = Math.max(0, STAGES.indexOf(furthest))
  const ended = status === 'rejected' || status === 'withdrawn'
  const summary = ended
    ? `Got as far as ${STATUS_LABELS[furthest]}, then ${STATUS_LABELS[status].toLowerCase()}`
    : status === 'saved' ? `Previously reached ${STATUS_LABELS[furthest]}; currently saved` : `At ${STATUS_LABELS[furthest]}`
  return (
    <div className={`track track-${size}${ended ? ' track-ended' : ''}`} role="img" aria-label={summary} title={summary}>
      <ol className="track-steps" aria-hidden="true">
        {STAGES.map((stage, i) => (
          <li
            key={stage}
            className={i < reached ? 'is-passed' : i === reached ? 'is-current' : undefined}
          >
            {size === 'large' && <span className="track-label">{STAGE_SHORT[stage]}</span>}
          </li>
        ))}
      </ol>
      {ended && size === 'large' && <span className="track-end">{STATUS_LABELS[status]}</span>}
    </div>
  )
}
