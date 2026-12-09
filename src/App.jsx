import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { applyTheme } from './lib/theme.js'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { savedView, saveView } from './lib/remember.js'
import { useHerd } from './useHerd.js'
import Dashboard from './pages/Dashboard.jsx'
const HorseList = lazy(() => import('./pages/HorseList.jsx'))
const HorsePage = lazy(() => import('./pages/HorsePage.jsx'))
const Compare = lazy(() => import('./pages/Compare.jsx'))
const Colours = lazy(() => import('./pages/Colours.jsx'))
const StableCheck = lazy(() => import('./pages/StableCheck.jsx'))
const Calculator = lazy(() => import('./pages/Calculator.jsx'))
const Parents = lazy(() => import('./pages/Parents.jsx'))
const Bloodlines = lazy(() => import('./pages/Bloodlines.jsx'))
const GpLadder = lazy(() => import('./pages/GpLadder.jsx'))
const Progress = lazy(() => import('./pages/Progress.jsx'))
const Goals = lazy(() => import('./pages/Goals.jsx'))
const Sales = lazy(() => import('./pages/Sales.jsx'))
const Studs = lazy(() => import('./pages/Studs.jsx'))
const ImportPage = lazy(() => import('./pages/ImportPage.jsx'))
const BackupPage = lazy(() => import('./pages/BackupPage.jsx'))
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

// once the app is idle, fetch every page's code in the background so later tab switches are instant
if (typeof window !== 'undefined') {
  const warm = () => { for (const f of [() => import('./pages/HorseList.jsx'), () => import('./pages/HorsePage.jsx'), () => import('./pages/Compare.jsx'), () => import('./pages/Colours.jsx'), () => import('./pages/Calculator.jsx'), () => import('./pages/Parents.jsx'), () => import('./pages/Bloodlines.jsx'), () => import('./pages/GpLadder.jsx'), () => import('./pages/Progress.jsx'), () => import('./pages/Goals.jsx'), () => import('./pages/Sales.jsx'), () => import('./pages/Studs.jsx'), () => import('./pages/ImportPage.jsx'), () => import('./pages/BackupPage.jsx'), () => import('./pages/StableCheck.jsx')]) f().catch(() => {}) }
  ;(window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(warm)
}

const REMEMBER = ['/', '/horses', '/colours', '/compare', '/calculator', '/parents', '/bloodlines', '/ladder', '/progress', '/goals', '/sales', '/studs']

export default function App() {
  const herd = useHerd()
  useGameInbox()
  useEffect(() => { if (!herd.loading) applyTheme(herd.settings?.theme) }, [herd.loading, herd.settings?.theme])
  const loc = useLocation()
  // an empty herd shows the welcome, except on the pages that help her start
  const empty = !herd.loading && herd.horses.length === 0 && !['/import', '/new', '/backup'].includes(loc.pathname)
  // each page reopens on its last view (picked horses, breed, …), even after the tab was closed.
  // Arriving on a page with a bare address brings the saved one back; any change after that is saved.
  const remembers = REMEMBER.includes(loc.pathname)
  const prevPath = useRef(null)
  const arriving = prevPath.current !== loc.pathname
  const saved = remembers && arriving && !loc.search ? savedView(loc.pathname) : null
  const restoreTo = saved && saved !== '?' ? saved : null
  const ready = !herd.loading && !empty // only once the page itself is on screen
  useEffect(() => {
    if (!ready) return
    prevPath.current = loc.pathname
    if (remembers && !restoreTo) saveView(loc.pathname, loc.search || '?')
  }, [loc.pathname, loc.search, ready]) // eslint-disable-line react-hooks/exhaustive-deps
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
        {herd.loading ? <p className="muted pad">Loading…</p> : empty ? <Welcome /> : restoreTo ? <Navigate replace to={loc.pathname + restoreTo} /> : (
          <Suspense fallback={<p className="muted pad">Opening…</p>}><Routes>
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
          </Routes></Suspense>
        )}
      </main>
    </div>
  )
}
