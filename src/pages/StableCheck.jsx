import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { saveHorse } from '../lib/db.js'
import { gameOrder } from '../lib/model.js'
import { Photo } from '../components/bits.jsx'
import { Ring } from '../components/viz.jsx'

// Is the herd book in step with the game? Compare "In My Stable" against a
// list pasted from the game.
const norm = (s) => (s || '').replace(/\s+/g, '').toLowerCase()

export default function StableCheck({ herd }) {
  const [pasted, setPasted] = useState('')
  const [view, setViewRaw] = useState(() => localStorage.getItem('hb-stable-view') || 'cards')
  const setView = (v) => { setViewRaw(v); localStorage.setItem('hb-stable-view', v) }
  const stable = useMemo(() => herd.list.filter((h) => h.stable === 'In My Stable').sort(gameOrder), [herd.list])

  const gameNames = pasted.split('\n').map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter((l) => l.length > 1)
  const has = gameNames.length > 0
  const gameSet = new Set(gameNames.map(norm))
  const bookSet = new Set(stable.map((h) => norm(h.name)))
  const matched = stable.filter((h) => gameSet.has(norm(h.name)))
  const notInGame = stable.filter((h) => !gameSet.has(norm(h.name)))
  const notInBook = gameNames.filter((n) => !bookSet.has(norm(n)))
  const elsewhere = notInBook.map((n) => ({ n, h: herd.list.find((x) => norm(x.name) === norm(n)) }))

  const move = (h, stable) => saveHorse({ ...herd.horses.find((x) => x.id === h.id), stable })

  return (
    <div>
      <div className="page-head"><div><h1>Stable check</h1><p className="muted">Is your herd book the same as your stable in the game? Three steps.</p></div></div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.1fr) minmax(0,1fr)' }}>
        <div className="card">
          <div className="step"><span>1</span>Get your horse list from the game</div>
          <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>In the game open <b>Horses</b>, select the names, copy and paste here — one horse per line. Numbers at the start are ignored.</p>
          <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={9} style={{ width: '100%' }} placeholder={'Example Horse One\nExample Horse Two\n…'} />
        </div>

        <div className="card">
          <div className="step"><span>2</span>How they compare</div>
          {!has ? <div className="emptybox"><span>⇄</span>Add the game's list on the left and the comparison appears here.</div> : (
            <div className="row" style={{ gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
              <Ring value={matched.length} total={stable.length} label="of your stable found in the game" size={130} />
              <div className="cmpstats">
                <div><b style={{ color: 'var(--good-ink)' }}>✓ {matched.length}</b> match</div>
                <div><b style={{ color: 'var(--bad)' }}>✗ {notInGame.length}</b> in the herd book but not in the game</div>
                <div><b style={{ color: '#8a5a00' }}>＋ {notInBook.length}</b> in the game but not in your stable here</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {has && (
        <>
          <div className="step" style={{ marginTop: 20 }}><span>3</span>Fix what doesn't match</div>
          <div className="grid g2">
            <div className="card">
              <h3 style={{ color: 'var(--bad)' }}>✗ Not in the game any more ({notInGame.length})</h3>
              <p className="muted" style={{ fontSize: 13, marginTop: -4 }}>Sold, retired or died? Move them with one click.</p>
              {notInGame.length === 0 ? <div className="okbox">All good — every stable horse is in the game.</div> : notInGame.map((h) => (
                <div key={h.id} className="fixrow">
                  <Photo horse={h} /><Link to={`/horse/${h.id}`}><b>{h.name}</b></Link>
                  <span className="row" style={{ gap: 4, marginLeft: 'auto' }}>
                    {['Retired', 'Sold', 'Deceased'].map((s) => <button key={s} className="btn small" onClick={() => move(h, s)}>{s}</button>)}
                  </span>
                </div>
              ))}
            </div>
            <div className="card">
              <h3 style={{ color: '#8a5a00' }}>＋ In the game, not in your stable here ({notInBook.length})</h3>
              <p className="muted" style={{ fontSize: 13, marginTop: -4 }}>New foals or purchases to add, or horses filed under another stable.</p>
              {notInBook.length === 0 ? <div className="okbox">Nothing missing.</div> : elsewhere.map(({ n, h }) => (
                <div key={n} className="fixrow">
                  {h ? <><Photo horse={h} /><Link to={`/horse/${h.id}`}><b>{h.name}</b></Link><span className="pill">{h.stable}</span>
                    <button className="btn small" style={{ marginLeft: 'auto' }} onClick={() => move(h, 'In My Stable')}>Move to my stable</button></>
                    : <><div className="thumb" /><b>{n}</b><Link className="btn small" style={{ marginLeft: 'auto' }} to={`/new?name=${encodeURIComponent(n)}`}>Add horse</Link></>}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="row" style={{ alignItems: 'flex-end', gap: 12 }}>
        <h2 className="section-title" style={{ flex: 1 }}>Your stable in game order ({stable.length})</h2>
        <div className="seg" style={{ marginBottom: 12 }}>
          <button className={view === 'cards' ? 'on' : ''} onClick={() => setView('cards')}>▦ Cards</button>
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>☰ List</button>
        </div>
      </div>
      <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Same order as the game's horse list, numbered, so you can check them side by side.{has ? ' Green = found in the game.' : ''}</p>
      {view === 'list' ? (
        <div className="card orderlist">
          <div className="ol-row ol-head"><span>#</span><span /><span>Name</span><span>Breed</span><span>Coat</span><span>Age</span><span>GP</span>{has && <span>Game</span>}</div>
          {stable.map((h, i) => {
            const ok = has && gameSet.has(norm(h.name))
            return (
              <Link key={h.id} to={`/horse/${h.id}`} className={`ol-row ${has ? (ok ? 'ok' : 'bad') : ''}`}>
                <span className="num">{i + 1}</span><Photo horse={h} />
                <b>{h.name} <small className={h.gender === 'Mare' ? 'g-mare' : 'g-stal'}>{h.gender === 'Mare' ? '♀' : h.gender ? '♂' : ''}</small></b>
                <span>{h.breed || '—'}</span>
                <span className="ol-coat">{h.d?.coat || 'Not tested'}</span>
                <span>{h.d?.age != null ? `${Math.floor(h.d.age)} yrs` : '—'}</span>
                <span className="ol-gp">{h.d?.gp ?? '—'}</span>
                {has && <em>{ok ? '✓' : '✗'}</em>}
              </Link>
            )
          })}
        </div>
      ) : (
      <div className="ordergrid">
        {stable.map((h, i) => {
          const ok = has && gameSet.has(norm(h.name))
          return (
            <Link key={h.id} to={`/horse/${h.id}`} className={`orderitem ${has ? (ok ? 'ok' : 'bad') : ''}`}>
              <span className="num">{i + 1}</span><Photo horse={h} /><b>{h.name}</b>{has && <em>{ok ? '✓' : '✗'}</em>}
            </Link>
          )
        })}
      </div>
      )}
    </div>
  )
}
