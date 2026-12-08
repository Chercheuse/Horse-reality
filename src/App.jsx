import { useEffect, useState } from 'react'
import { applyTheme } from './lib/theme.js'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useHerd } from './useHerd.js'
import Dashboard from './pages/Dashboard.jsx'
import HorseList from './pages/HorseList.jsx'
import HorsePage from './pages/HorsePage.jsx'
import Compare from './pages/Compare.jsx'
import Colours from './pages/Colours.jsx'
import StableCheck from './pages/StableCheck.jsx'
import Calculator from './pages/Calculator.jsx'
import Parents from './pages/Parents.jsx'
import Bloodlines from './pages/Bloodlines.jsx'
import GpLadder from './pages/GpLadder.jsx'
import Progress from './pages/Progress.jsx'
import Goals from './pages/Goals.jsx'
import Sales from './pages/Sales.jsx'
import Studs from './pages/Studs.jsx'
import ImportPage from './pages/ImportPage.jsx'
import BackupPage from './pages/BackupPage.jsx'
import Welcome from './pages/Welcome.jsx'
import BackupChip from './components/BackupChip.jsx'
import { DialogHost } from './components/Dialog.jsx'
import { useGameInbox } from './lib/inbox.js'

const NAV = [
  ['Herd', [['/', 'Dashboard', '◉'], ['/horses', 'Horses', '♞'], ['/colours', 'Colours', '◐'], ['/compare', 'Compare', '⇄'], ['/stable-check', 'Stable check', '✓']]],
  ['Breeding', [['/calculator', 'Breeding calculator', '✚'], ['/parents', 'Parents & pairings', '⚭'], ['/bloodlines', 'Bloodlines', '⤵'], ['/ladder', 'GP ladder', '≣']]],
  ['Goals', [['/progress', 'Progress', '↗'], ['/goals', 'Goals', '★']]],
  ['Selling', [['/sales', 'Sales card', '✉'], ['/studs', 'Studs & vials', '❄']]],
  ['Your data', [['/import', 'Import from game', '⤓'], ['/backup', 'Backup & settings', '⚙']]],
]

export default function App() {
  const herd = useHerd()
  useGameInbox()
  useEffect(() => { if (!herd.loading) applyTheme(herd.settings?.theme) }, [herd.loading, herd.settings?.theme])
  const loc = useLocation()
  // an empty herd shows the welcome, except on the pages that help her start
  const empty = !herd.loading && herd.horses.length === 0 && !['/import', '/new', '/backup'].includes(loc.pathname)
  const [slim, setSlim] = useState(() => localStorage.getItem('hb-slim') === '1')
  const toggle = () => setSlim((v) => { localStorage.setItem('hb-slim', v ? '0' : '1'); return !v })
  return (
    <div className={`shell ${slim ? 'slim' : ''}`}>
      <DialogHost />
      <aside className="sidebar">
        <div className="brand">
          <img src="/icon-192.png" alt="" className="brand-icon" /><span className="brand-name"><span className="bn-1">Acrylic Paints Ranch</span><span className="bn-2">✦ Starspyro’s herd book</span></span>
          <button className="collapse" onClick={toggle} title={slim ? 'Open the menu' : 'Collapse the menu'} aria-label={slim ? 'Open the menu' : 'Collapse the menu'}>{slim ? '»' : '«'}</button>
        </div>
        {!herd.loading && !slim && <BackupChip settings={herd.settings} />}
        <nav>
          {NAV.map(([group, items]) => (
            <div key={group} className="navgroup">
              <div className="navlabel">{group}</div>
              {items.map(([to, label, icon]) => (
                <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')} title={slim ? label : undefined}>
                  <span className="ico" aria-hidden="true">{icon}</span><span className="navtext">{label}</span>{to === '/import' && herd.inbox?.length > 0 && <span className="navbadge">{herd.inbox.length}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <main>
        {herd.loading ? <p className="muted pad">Loading…</p> : empty ? <Welcome /> : (
          <Routes>
            <Route path="/" element={<Dashboard herd={herd} />} />
            <Route path="/horses" element={<HorseList herd={herd} />} />
            <Route path="/horse/:id" element={<HorsePage key="horse" herd={herd} />} />
            <Route path="/new" element={<HorsePage key="new" herd={herd} isNew />} />
            <Route path="/colours" element={<Colours herd={herd} />} />
            <Route path="/compare" element={<Compare herd={herd} />} />
            <Route path="/stable-check" element={<StableCheck herd={herd} />} />
            <Route path="/calculator" element={<Calculator herd={herd} />} />
            <Route path="/parents" element={<Parents herd={herd} />} />
            <Route path="/bloodlines" element={<Bloodlines herd={herd} />} />
            <Route path="/ladder" element={<GpLadder herd={herd} />} />
            <Route path="/progress" element={<Progress herd={herd} />} />
            <Route path="/goals" element={<Goals herd={herd} />} />
            <Route path="/sales" element={<Sales herd={herd} />} />
            <Route path="/studs" element={<Studs herd={herd} />} />
            <Route path="/import" element={<ImportPage herd={herd} />} />
            <Route path="/backup" element={<BackupPage herd={herd} />} />
            <Route path="*" element={<div className="card" style={{ maxWidth: 520 }}><h1 style={{ marginTop: 0 }}>Page not found</h1><p className="muted">This address isn't part of the herd book.</p><Link className="btn primary" to="/">Back to the dashboard</Link></div>} />
          </Routes>
        )}
      </main>
    </div>
  )
}
