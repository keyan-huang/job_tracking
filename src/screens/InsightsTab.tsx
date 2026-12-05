import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, getInsights, type FixItem, type InsightReport, type Insights, type ProfileSource, type ReportApplication } from '../api'
import { formatWhen } from '../lib/helperText'
import {
  funnel,
  GAP_LABELS,
  gapMix,
  groups,
  interviews,
  isReport,
  MIN_GROUP,
  pct,
  sixPlusShare,
  topSkills,
  traits,
  yearBands,
  type GapKey,
} from '../lib/insightStats'
import { STATUS_LABELS } from '../lib/stages'

const CONFIDENCE = { confirmed: 'Confirmed', likely: 'Likely', unknown: 'Unknown' } as const
const EVIDENCE = { shown: 'Shown', partly: 'Partly shown', missing: 'Missing' } as const
const OUTCOME = { forward: 'Moved forward', rejected: 'Rejected', no_reply: 'No reply', waiting: 'Still waiting' } as const

export function InsightsTab() {
  const [data, setData] = useState<Insights | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [requesting, setRequesting] = useState(false)

  const load = useCallback(() => getInsights().then(setData), [])

  useEffect(() => {
    let active = true
    getInsights()
      .then((d) => active && setData(d))
      .catch(() => active && setError("Couldn't load your insights. Refresh to try again."))
    return () => {
      active = false
    }
  }, [])

  const queued = data?.status === 'queued'
  const pending = queued || data?.status === 'pending'
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => {
      load()
        .then(() => setNotice(''))
        .catch(() => setNotice("Couldn't check the report's progress. Check your connection; Jobpot will try again."))
    }, 5000)
    return () => window.clearInterval(timer)
  }, [pending, load])

  async function generate() {
    if (requesting || pending) return
    setNotice('')
    setRequesting(true)
    try {
      await api('/insights/refresh', { method: 'POST' })
      setData((current) => (current ? { ...current, status: 'queued', error: '' } : current))
      await load()
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Couldn't request a report. Try again.")
    } finally {
      setRequesting(false)
    }
  }

  if (error) {
    return (
      <p className="error" role="alert">
        {error}
      </p>
    )
  }
  if (!data) return <p className="muted">Loading…</p>

  const apps = data.applications
  if (!apps.length) {
    return (
      <div className="empty">
        <p className="empty-title">Nothing to analyze yet</p>
        <p className="muted">
          Once you’ve applied to jobs, Jobpot compares the ones that moved forward with the ones that were rejected or got no
          reply, and explains why. Saved jobs aren’t included.
        </p>
      </div>
    )
  }

  const report = isReport(data.content) ? data.content : null
  const g = groups(apps)
  return (
    <div className="ir">
      <div className="ir-head">
        <div className="ir-head-meta">
          {report && data.updatedAt ? (
            <p>
              <strong>Report from {apps.length} applications</strong>, made {formatWhen(data.updatedAt)}
            </p>
          ) : (
            <p>
              <strong>{apps.length} applications</strong> ready to analyze
            </p>
          )}
          <p className="fine-print">
            Compares the {g.forward} that moved forward with the {g.stopped} that were rejected or got no reply after 30 days.
            {g.waiting ? ` ${g.waiting} still waiting aren’t counted yet.` : ''}
          </p>
        </div>
        <button type="button" className="button button-primary" onClick={generate} disabled={requesting || pending}>
          {requesting ? 'Requesting…' : queued ? 'Waiting for computer…' : pending ? 'Generating…' : 'Generate report'}
        </button>
      </div>

      {pending && (
        <p className="notice" role="status">
          {queued
            ? 'Waiting for your computer. Keep your Mac awake and the Jobpot helper running; it checks for requests every 30 seconds.'
            : 'Your AI agent is reading your applications, profile, and public pages on your computer. This usually takes 10–25 minutes; you can leave this page.'}
        </p>
      )}
      {data.status === 'failed' && data.error && <p className="error">{data.error}</p>}
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}
      {report && data.newSinceReport > 0 && !pending && (
        <p className="notice">
          {data.newSinceReport} {data.newSinceReport === 1 ? 'application has' : 'applications have'} new outcomes since this
          report. Generate a new one to include them.
        </p>
      )}

      {!report && !pending && (
        <div className="empty">
          <p className="empty-title">{data.content ? 'Generate a new report' : 'Ready for your first report'}</p>
          <p className="muted">
            The report finds why applications get rejected or go quiet: hard skills, soft skills, or seniority. It checks your
            résumé, LinkedIn PDF, and portfolio, and compares you with people already in these roles using public pages. It runs
            only when you click Generate report.
          </p>
        </div>
      )}

      {report && <Report report={report} apps={apps} />}
    </div>
  )
}

function Report({ report, apps }: { report: InsightReport; apps: ReportApplication[] }) {
  const g = groups(apps)
  const small = g.forward + g.stopped < MIN_GROUP
  return (
    <>
      <section className="ir-verdict-wrap" aria-labelledby="ir-verdict">
        <p className="ir-verdict" id="ir-verdict">
          {report.verdict}
        </p>
        {report.summary && <p className="ir-summary">{report.summary}</p>}
      </section>

      {small ? (
        <Standing apps={apps} />
      ) : (
        <>
          <WhereTheyStop apps={apps} />
          <WhyTheyStop report={report} apps={apps} />
          <YearsAsked report={report} apps={apps} />
          <InCommon report={report} apps={apps} />
          <Skills report={report} total={apps.length} />
        </>
      )}
      <ProfileSideBySide report={report} />
      {!small && <Compare report={report} />}
      {!small && <Market report={report} />}
      <FixFirst items={report.fixFirst} small={small} />
      {report.notEnoughData.length > 0 && (
        <section className="ir-section" aria-labelledby="ir-thin">
          <header>
            <h2 id="ir-thin">Not enough data yet</h2>
          </header>
          <ul className="ir-checks">
            {report.notEnoughData.map((note) => (
              <li key={note}>
                <span className="ir-mark" aria-hidden="true">
                  ?
                </span>
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Applications report={report} apps={apps} />
    </>
  )
}

function Standing({ apps }: { apps: ReportApplication[] }) {
  const g = groups(apps)
  return (
    <section className="ir-section" aria-labelledby="ir-standing">
      <header>
        <h2 id="ir-standing">Where your applications stand</h2>
        <p className="muted">
          Charts and reasons appear once {MIN_GROUP} applications have a known outcome. Until then, here’s what you can fix in
          your profile.
        </p>
      </header>
      <OutcomeBar apps={apps} />
      <p className="fine-print">
        {g.forward + g.stopped} of {apps.length} have a known outcome.
      </p>
    </section>
  )
}

function OutcomeBar({ apps }: { apps: ReportApplication[] }) {
  const g = groups(apps)
  const parts = [
    { n: g.noReply, color: 'var(--ink)', label: 'No reply after 30 days' },
    { n: g.rejected, color: 'var(--error)', label: 'Rejected before a screen' },
    { n: g.forward, color: 'var(--marigold)', label: 'Moved forward' },
    { n: g.waiting, color: 'var(--line)', label: 'Still waiting' },
  ]
  return (
    <>
      <div className="ir-outcome-bar" role="img" aria-label={parts.map((p) => `${p.label}: ${p.n}`).join(', ')}>
        {parts.filter((p) => p.n).map((p) => (
          <span key={p.label} style={{ flex: p.n, background: p.color }} />
        ))}
      </div>
      <div className="ir-legend">
        {parts.map((p) => (
          <span key={p.label}>
            <i style={{ background: p.color }} />
            {p.label}, {p.n}
          </span>
        ))}
      </div>
    </>
  )
}

function WhereTheyStop({ apps }: { apps: ReportApplication[] }) {
  const steps = funnel(apps)
  const g = groups(apps)
  const heard = steps[1].count
  return (
    <section className="ir-section" aria-labelledby="ir-stop">
      <header>
        <h2 id="ir-stop">Where applications stop</h2>
        <p className="muted">Each step counts applications that reached it.</p>
      </header>
      <ol className="ir-funnel">
        {steps.map((s, i) => (
          <li key={s.label}>
            <span className="ir-funnel-label">{s.label}</span>
            <span className="ir-track">
              <span style={{ width: `${pct(s.count, steps[0].count)}%` }} />
            </span>
            <span className="ir-num">
              <strong>{s.count}</strong> {i > 0 && s.count > 0 ? `${pct(s.count, steps[0].count)}%` : ''}
            </span>
          </li>
        ))}
      </ol>
      {g.rejected > 0 && heard > 0 && (
        <p className="ir-drop">
          {g.rejected} of {heard} replies were rejections before a screen.
        </p>
      )}
      <OutcomeBar apps={apps} />
    </section>
  )
}

const CAUSES: Array<{ key: GapKey; className: string }> = [
  { key: 'hard', className: '' },
  { key: 'seniority', className: 'ir-cause-seniority' },
  { key: 'soft', className: 'ir-cause-soft' },
]

function WhyTheyStop({ report, apps }: { report: InsightReport; apps: ReportApplication[] }) {
  const { counts, total } = gapMix(report, apps)
  const order: GapKey[] = ['hard', 'seniority', 'field', 'soft', 'unclear']
  const interviewCount = interviews(apps)
  return (
    <section className="ir-section" aria-labelledby="ir-why">
      <header>
        <h2 id="ir-why">Why they stop</h2>
        <p className="muted">
          Each half-sun is one of the {total} applications that were rejected or got no reply, colored by its most likely gap.
        </p>
      </header>
      <div
        className="ir-suns"
        role="img"
        aria-label={`${total} applications: ${order.map((k) => `${counts[k]} ${GAP_LABELS[k].toLowerCase()}`).join(', ')}`}
      >
        {order.flatMap((k) => Array.from({ length: counts[k] }, (_, i) => <span key={`${k}-${i}`} className={`ir-sun ir-t-${k}`} />))}
      </div>
      <div className="ir-legend">
        {order.map((k) => (
          <span key={k}>
            <i className={`ir-t-${k}`} />
            {GAP_LABELS[k]}, {counts[k]}
          </span>
        ))}
      </div>
      <div className="ir-causes">
        {CAUSES.map(({ key, className }) => {
          const finding = report.findings.find((f) => f.type.toLowerCase().startsWith(key))
          const thin = key === 'soft' && interviewCount < MIN_GROUP
          return (
            <div key={key} className={`ir-cause ${className}`}>
              <h3>{GAP_LABELS[key]}</h3>
              <p className="ir-share">
                {pct(counts[key], total)}% <small>of stopped applications</small>
              </p>
              {finding && <p className="fine-print">{finding.text}</p>}
              <p className="ir-confidence">
                {thin
                  ? `Not enough data yet: ${interviewCount} ${interviewCount === 1 ? 'interview' : 'interviews'}`
                  : finding
                    ? CONFIDENCE[finding.confidence]
                    : `${counts[key]} of ${total}`}
              </p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function YearsAsked({ report, apps }: { report: InsightReport; apps: ReportApplication[] }) {
  const bands = yearBands(report, apps)
  const top = Math.max(1, ...bands.filter((b) => b.jobs >= MIN_GROUP).map((b) => b.rate))
  const sixPlus = sixPlusShare(report, apps)
  return (
    <section className="ir-section" aria-labelledby="ir-years">
      <header>
        <h2 id="ir-years">How often you move forward, by years asked</h2>
        <p className="muted">Share of applications that reached a recruiter screen or further.</p>
      </header>
      <div>
        <div
          className="ir-years"
          role="img"
          aria-label={bands.map((b) => `${b.label}: ${b.jobs >= MIN_GROUP ? `${b.rate} percent` : 'not enough data'}`).join(', ')}
        >
          {bands.map((b) => (
            <div key={b.label} className={`ir-year${b.you ? ' ir-year-you' : ''}`}>
              {b.you && report.userYears != null && <span className="ir-you-flag">You: {report.userYears} years</span>}
              {b.jobs >= MIN_GROUP ? (
                <>
                  <span className="ir-year-pct">{b.rate}%</span>
                  <span className="ir-year-bar" style={{ height: `${Math.max(0.2, (b.rate / top) * 9)}rem` }} />
                </>
              ) : (
                <span className="ir-year-thin">Not enough data yet</span>
              )}
            </div>
          ))}
        </div>
        <div className="ir-year-axis">
          {bands.map((b) => (
            <span key={b.label}>
              <strong>{b.label}</strong>
              {b.jobs} {b.jobs === 1 ? 'job' : 'jobs'}
            </span>
          ))}
        </div>
      </div>
      <p className="fine-print">
        {pct(sixPlus, apps.length)}% of your applications went to roles asking for 6+ years.
      </p>
    </section>
  )
}

function InCommon({ report, apps }: { report: InsightReport; apps: ReportApplication[] }) {
  const t = traits(report, apps)
  return (
    <section className="ir-section" aria-labelledby="ir-common">
      <header>
        <h2 id="ir-common">What the applications that moved forward had in common</h2>
        <p className="muted">Share of each group with that trait.</p>
      </header>
      {t.forward < MIN_GROUP || t.stopped < MIN_GROUP ? (
        <p className="fine-print">
          Not enough data yet: each group needs {MIN_GROUP} applications ({t.forward} moved forward, {t.stopped} stopped).
        </p>
      ) : (
        <>
          <div className="ir-legend">
            <span>
              <i style={{ background: 'var(--marigold)' }} />
              Moved forward, {t.forward}
            </span>
            <span>
              <i style={{ background: 'var(--ink)' }} />
              Rejected or no reply, {t.stopped}
            </span>
          </div>
          <table className="ir-table">
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.label}>
                  <td className="ir-strong">{r.label}</td>
                  <td>
                    <div className="ir-pair">
                      <div className="ir-fwd">
                        <b style={{ width: `${r.forward}%` }} />
                        {r.forward}%
                      </div>
                      <div>
                        <b style={{ width: `${r.stopped}%` }} />
                        {r.stopped}%
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

function Dot({ value }: { value: 'shown' | 'partly' | 'missing' | null }) {
  if (!value) return <span className="fine-print">Not added</span>
  return <span className={`ir-dot ir-dot-${value}`} role="img" aria-label={EVIDENCE[value]} title={EVIDENCE[value]} />
}

function Skills({ report, total }: { report: InsightReport; total: number }) {
  const skills = topSkills(report, total)
  if (!skills.length) return null
  return (
    <section className="ir-section" aria-labelledby="ir-skills">
      <header>
        <h2 id="ir-skills">Skills employers asked for, and where you show them</h2>
        <p className="muted">Top requirements across all {total} jobs.</p>
      </header>
      <div className="ir-scroll">
        <table className="ir-table">
          <thead>
            <tr>
              <th>Requirement</th>
              <th>Asked by</th>
              <th className="ir-c">Résumé</th>
              <th className="ir-c">LinkedIn</th>
              <th className="ir-c ir-hide-narrow">Portfolio</th>
            </tr>
          </thead>
          <tbody>
            {skills.map((s) => (
              <tr key={s.name}>
                <td className="ir-strong">
                  {s.name}
                  <span className="ir-kind">{s.type === 'soft' ? 'Soft skill' : 'Hard skill'}</span>
                </td>
                <td>
                  <div className="ir-demand">
                    <b style={{ width: `${s.share}%` }} />
                    {s.count} of {total}
                  </div>
                </td>
                <td className="ir-c">
                  <Dot value={s.resume} />
                </td>
                <td className="ir-c">
                  <Dot value={s.linkedin} />
                </td>
                <td className="ir-c ir-hide-narrow">
                  <Dot value={s.portfolio} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ir-legend">
        <span>
          <Dot value="shown" /> Shown
        </span>
        <span>
          <Dot value="partly" /> Partly shown
        </span>
        <span>
          <Dot value="missing" /> Missing
        </span>
      </div>
    </section>
  )
}

function YesNo({ value }: { value: boolean }) {
  return <span className={value ? 'ir-ok' : 'ir-miss'}>{value ? 'Yes' : 'No'}</span>
}

function ProfileSideBySide({ report }: { report: InsightReport }) {
  const { sources, missing, checklist } = report.profile
  const columns: Array<{ key: 'resume' | 'linkedin' | 'portfolio'; label: string; value: ProfileSource | null }> = [
    { key: 'resume', label: 'Résumé', value: sources.resume },
    { key: 'linkedin', label: 'LinkedIn', value: sources.linkedin },
    { key: 'portfolio', label: 'Portfolio', value: sources.portfolio },
  ]
  const cell = (value: ProfileSource | null, render: (s: ProfileSource) => ReactNode) =>
    value ? render(value) : <span className="fine-print">Not added</span>
  return (
    <section className="ir-section" aria-labelledby="ir-profile">
      <header>
        <h2 id="ir-profile">Your profile, side by side</h2>
        <p className="muted">How well your résumé, LinkedIn, and portfolio each show what your jobs asked for.</p>
      </header>
      <div className="ir-block ir-side">
        <table className="ir-table">
          <thead>
            <tr>
              <th />
              {columns.map((c) => (
                <th key={c.key} className="ir-c">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="ir-strong">Target title</td>
              {columns.map((c) => (
                <td key={c.key} className="ir-c">
                  {cell(c.value, (s) => <YesNo value={s.targetTitle} />)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="ir-strong">Top 5 skills shown</td>
              {columns.map((c) => (
                <td key={c.key} className="ir-c">
                  {cell(c.value, (s) => (
                    <span className={s.topSkills === 5 ? 'ir-ok' : 'ir-part'}>{s.topSkills ?? '?'} of 5</span>
                  ))}
                </td>
              ))}
            </tr>
            <tr>
              <td className="ir-strong">Measured results</td>
              {columns.map((c) => (
                <td key={c.key} className="ir-c">
                  {cell(c.value, (s) => <span className={(s.results ?? 0) >= 3 ? 'ir-ok' : 'ir-part'}>{s.results ?? '?'}</span>)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="ir-strong">Evidence for your top gap</td>
              {columns.map((c) => (
                <td key={c.key} className="ir-c">
                  {cell(c.value, (s) => s.topGapEvidence || '—')}
                </td>
              ))}
            </tr>
            <tr>
              <td className="ir-strong">Dates and titles match</td>
              {columns.map((c) => (
                <td key={c.key} className="ir-c">
                  {cell(c.value, (s) => <YesNo value={s.datesMatch} />)}
                </td>
              ))}
            </tr>
          </tbody>
          <tfoot>
            <tr className="ir-score">
              <td>Score</td>
              {columns.map((c) => (
                <td key={c.key} className="ir-c">
                  {c.value?.score ?? '—'}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
        <ul className="ir-checks">
          {checklist.map((item) => (
            <li key={item.text}>
              <span className={`ir-mark${item.ok ? ' ir-mark-ok' : ''}`} aria-label={item.ok ? 'Good' : 'Fix'}>
                {item.ok ? '✓' : '!'}
              </span>
              <span>{item.text}</span>
            </li>
          ))}
          {missing.map((m) => (
            <li key={m}>
              <span className="ir-mark" aria-label="Add">
                +
              </span>
              <span>
                <a className="link" href="#profile">
                  {m === 'linkedin' ? 'Upload your LinkedIn PDF in Profile' : 'Add your portfolio link in Profile'}
                </a>{' '}
                so the next report can check it.
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Compare({ report }: { report: InsightReport }) {
  const p = report.peers
  return (
    <section className="ir-section" aria-labelledby="ir-compare">
      <header>
        <h2 id="ir-compare">How you compare</h2>
        <p className="muted">
          What people already in these roles show that you don’t yet
          {p && p.people ? `. From ${p.people} public profiles and team pages at ${p.companies} companies you applied to. Names aren’t saved.` : '.'}
        </p>
      </header>
      {!p || (!p.missingProjects.length && !p.missingSkills.length) ? (
        <p className="fine-print">{p?.note || 'Not enough public information for these roles.'}</p>
      ) : (
        <>
          {p.missingProjects.length > 0 && (
            <div className="ir-block">
              <h3>Projects you’re missing</h3>
              <ul className="ir-peer-list">
                {p.missingProjects.map((x) => (
                  <li key={x.name}>
                    <div className="ir-peer-main">
                      <strong>{x.name}</strong>
                      {x.detail && <span className="fine-print">{x.detail}</span>}
                    </div>
                    <div className="ir-demand">
                      <b style={{ width: `${pct(x.count ?? 0, p.people)}%` }} />
                      {x.count ?? '?'} of {p.people}
                    </div>
                    <span className="ir-pill ir-pill-ink">You: {x.you || 'not shown'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {p.missingSkills.length > 0 && (
            <div className="ir-block">
              <h3>Skills you lack</h3>
              <table className="ir-table">
                <thead>
                  <tr>
                    <th>Skill</th>
                    <th>Type</th>
                    <th>People who list it</th>
                    <th>You</th>
                  </tr>
                </thead>
                <tbody>
                  {p.missingSkills.map((x) => (
                    <tr key={x.name}>
                      <td className="ir-strong">{x.name}</td>
                      <td>{x.type === 'soft' ? 'Soft skill' : 'Hard skill'}</td>
                      <td>
                        <div className="ir-demand">
                          <b style={{ width: `${pct(x.count ?? 0, p.people)}%` }} />
                          {x.count ?? '?'} of {p.people}
                        </div>
                      </td>
                      <td className={/partly/i.test(x.you) ? 'ir-part' : 'ir-miss'}>{x.you || 'Missing'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {p.matches.length > 0 && (
                <p className="fine-print">
                  <strong>Where you already match:</strong>{' '}
                  {p.matches.map((m) => `${m.name}${m.count != null ? ` (${m.count} of ${p.people})` : ''}`).join(', ')}.
                </p>
              )}
            </div>
          )}
        </>
      )}
      {p?.typicalYears?.low != null && (
        <p className="ir-note">
          <strong>Experience:</strong> people in these roles typically have {p.typicalYears.low}
          {p.typicalYears.high != null && p.typicalYears.high !== p.typicalYears.low ? `–${p.typicalYears.high}` : ''} years
          {report.userYears != null ? `. You have ${report.userYears}` : ''}. A project can’t close this quickly.
        </p>
      )}
    </section>
  )
}

function Market({ report }: { report: InsightReport }) {
  const m = report.market
  if (!m || (!m.pay.length && !m.quotes.length)) return null
  const low = Math.min(...m.pay.map((x) => x.low))
  const high = Math.max(...m.pay.map((x) => x.high))
  const span = Math.max(1, high - low)
  const money = (n: number) => `$${Math.round(n / 1000)}k`
  return (
    <section className="ir-section" aria-labelledby="ir-market">
      <header>
        <h2 id="ir-market">Market notes</h2>
        <p className="muted">Pay, experience asked, and what people say. Supporting context, not proof.</p>
      </header>
      <div className="ir-context">
        {m.pay.length > 0 && (
          <div className="ir-block">
            <h3>Pay and years by level</h3>
            <p className="fine-print">
              {[m.pay[0].location, m.pay[0].source].filter(Boolean).join(', from ')}
            </p>
            {m.pay.map((x) => (
              <div key={x.level} className="ir-range-row">
                <span>{x.level}</span>
                <span className="ir-range" role="img" aria-label={`${x.level}: ${money(x.low)} to ${money(x.high)}`}>
                  <b style={{ left: `${((x.low - low) / span) * 100}%`, right: `${((high - x.high) / span) * 100}%` }} />
                </span>
              </div>
            ))}
            <p className="fine-print">
              {m.pay.map((x) => `${x.level}: ${money(x.low)}–${money(x.high)}${x.years ? `, usually ${x.years} years` : ''}`).join('. ')}.
            </p>
          </div>
        )}
        {m.quotes.length > 0 && (
          <div className="ir-block">
            <h3>Community notes</h3>
            {m.quotes.map((q) => (
              <p key={q.text} className="ir-quote">
                “{q.text}”
                <cite>
                  {q.url ? (
                    <a href={q.url} target="_blank" rel="noopener noreferrer">
                      {q.source}
                    </a>
                  ) : (
                    q.source
                  )}
                  {q.age ? `, ${q.age}` : ''}
                </cite>
              </p>
            ))}
          </div>
        )}
      </div>
      {m.notRead.length > 0 && <p className="fine-print">Not read: {m.notRead.join('; ')}.</p>}
    </section>
  )
}

function Keywords({ item }: { item: FixItem }) {
  const [copied, setCopied] = useState(false)
  return (
    <>
      {item.keywords && item.keywords.length > 0 && (
        <table className="ir-table">
          <thead>
            <tr>
              <th>Keyword</th>
              <th>Jobs that used it</th>
              <th className="ir-hide-narrow">Where to add it</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {item.keywords.map((k) => (
              <tr key={k.name}>
                <td className="ir-strong">{k.name}</td>
                <td>{k.count ?? '?'}</td>
                <td className="ir-hide-narrow">{k.where.join(', ')}</td>
                <td>
                  <span className={`ir-pill ${k.status === 'ready' ? 'ir-pill-forward' : 'ir-pill-quiet'}`}>
                    {k.status === 'ready' ? 'Ready to add' : 'After your project'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {item.alreadyOnLinkedin && item.alreadyOnLinkedin.length > 0 && (
        <p className="fine-print">
          <strong>Already on your LinkedIn:</strong>{' '}
          {item.alreadyOnLinkedin.map((k) => `${k.name}${k.count != null ? ` (${k.count})` : ''}`).join(', ')}.
        </p>
      )}
      {item.headline && (
        <div className="ir-headline">
          <div>
            <p className="fine-print">Suggested headline</p>
            <p>{item.headline}</p>
          </div>
          <button
            type="button"
            className="button button-quiet button-small"
            onClick={() =>
              navigator.clipboard
                .writeText(item.headline ?? '')
                .then(() => setCopied(true))
                .catch(() => setCopied(false))
            }
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      <p className="fine-print">“Ready to add” means your résumé already shows it. Add the others only once they’re true.</p>
    </>
  )
}

function FixFirst({ items, small }: { items: FixItem[]; small: boolean }) {
  if (!items.length) return null
  return (
    <section className="ir-section" aria-labelledby="ir-fix">
      <header>
        <h2 id="ir-fix">Fix first</h2>
        <p className="muted">
          {small ? 'Profile changes you can make now.' : 'Ordered by how many stopped applications each change could affect.'}
        </p>
      </header>
      <ol className="ir-fixes">
        {items.map((item) => (
          <li key={item.title}>
            <div className="ir-fix">
              <h3>{item.title}</h3>
              {item.what && (
                <p>
                  {item.what}
                  {item.size ? ` About ${item.size}.` : ''}
                </p>
              )}
              {item.why && <p className="ir-fix-why">{item.why}</p>}
              {item.kind === 'linkedin_keywords' && <Keywords item={item} />}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Applications({ report, apps }: { report: InsightReport; apps: ReportApplication[] }) {
  const years = new Map(report.facts.map((f) => [f.jobId, f.yearsAsked]))
  return (
    <details className="ir-apps">
      <summary>Applications in this report ({apps.length})</summary>
      <div className="ir-scroll">
        <table className="ir-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Years asked</th>
              <th className="ir-hide-narrow">Furthest step</th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {apps.map((a) => (
              <tr key={a.id}>
                <td>
                  {a.url ? (
                    <a className="link" href={a.url} target="_blank" rel="noopener noreferrer">
                      {a.title}
                    </a>
                  ) : (
                    <strong>{a.title}</strong>
                  )}
                  <span className="ir-kind">{a.company}</span>
                </td>
                <td>{years.get(a.id) != null ? `${years.get(a.id)}+` : '—'}</td>
                <td className="ir-hide-narrow">{STATUS_LABELS[a.furthest]}</td>
                <td>
                  <span
                    className={`ir-pill ${a.outcome === 'forward' ? 'ir-pill-forward' : a.outcome === 'rejected' ? 'ir-pill-ink' : 'ir-pill-quiet'}`}
                  >
                    {OUTCOME[a.outcome]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
