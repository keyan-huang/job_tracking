import { useEffect, useState } from 'react'
import type { Me } from '../api'
import { DashboardTab } from './DashboardTab'
import { InsightsTab } from './InsightsTab'
import { MatchesTab } from './MatchesTab'
import { ProfileTab } from './ProfileTab'

const TABS = [
  { id: 'matches', label: 'Matches' },
  { id: 'dashboard', label: 'Job dashboard' },
  { id: 'insights', label: 'Insights' },
  { id: 'profile', label: 'Profile' },
] as const
type TabId = (typeof TABS)[number]['id']

function tabFromHash(): TabId {
  // The Job dashboard used to be called Applied; old links still open it.
  const hash = window.location.hash.slice(1).replace(/^applied$/, 'dashboard')
  return TABS.some((tab) => tab.id === hash) ? (hash as TabId) : 'matches'
}

type Props = { me: Me; onChanged: () => void; onSignOut: () => void; onDeleted: (notice: string) => void }

export function AppShell({ me, onChanged, onSignOut, onDeleted }: Props) {
  const [tab, setTab] = useState<TabId>(tabFromHash)

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const current = TABS.find((t) => t.id === tab)!
  return (
    <div className="shell">
      <header className="topbar">
        <p className="wordmark">Jobpot</p>
        <nav aria-label="Main" className="tabs">
          {TABS.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="tab" aria-current={t.id === tab ? 'page' : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
        <div className="account">
          <span className="muted">{me.user.name}</span>
          <button type="button" className="link" onClick={onSignOut}>
            Log out
          </button>
        </div>
      </header>
      <main className={tab === 'dashboard' ? 'page page-wide' : 'page'}>
        <h1>{current.label}</h1>
        {tab === 'profile' ? (
          <ProfileTab me={me} onChanged={onChanged} onDeleted={onDeleted} />
        ) : tab === 'matches' ? (
          <MatchesTab />
        ) : tab === 'dashboard' ? (
          <DashboardTab />
        ) : (
          <InsightsTab />
        )}
      </main>
      <footer className="footer">
        <a className="link" href="#privacy">
          Privacy policy
        </a>
      </footer>
    </div>
  )
}
