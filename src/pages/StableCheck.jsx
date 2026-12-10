import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { saveHorse } from '../lib/db.js'
import { gameOrder } from '../lib/model.js'
import { Photo } from '../components/bits.jsx'
import { Ring } from '../components/viz.jsx'

// Is the herd book in step with the game? Compare "In My Stable" against a
// list pasted from the game.
const norm = (s) => (s || '').replace(/\s+/g, '').toLowerCase()
// lines the game copies along with the names: breed, age, stats, stall labels
const JUNK = /^(\d[\d\s.,%]*|.*\b(years?|months?)\b.*|.*\bHorse,?$|Unassigned.*|ALL|\+|Move|Filter|Settings|Facilities|Roundpen all|Care for all|\d+\/\d+)$/i
const readGame = () => { try { return JSON.parse(localStorage.getItem('hb-game-stable')) } catch { return null } }
const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago` }

export default function StableCheck({ herd }) {
  const [pasted, setPasted] = useState('')
  const [game, setGame] = useState(readGame)
  const [usePaste, setUsePaste] = useState(false)
  useEffect(() => { const f = () => setGame(readGame()); window.addEventListener('hb-game-stable', f); return () => window.removeEventListener('hb-game-stable', f) }, [])
  const clearGame = () => { localStorage.removeItem('hb-game-stable'); localStorage.removeItem('hb-game-stable-at'); setGame(null) }
  const [view, setViewRaw] = useState(() => localStorage.getItem('hb-stable-view') || 'cards')
  const setView = (v) => { setViewRaw(v); localStorage.setItem('hb-stable-view', v) }
  const stable = useMemo(() => herd.list.filter((h) => h.stable === 'In My Stable').sort(gameOrder), [herd.list])

  const fromExt = !!game?.horses?.length && !usePaste
  // each game horse: { name, hrId? } — the extension gives ids, a paste gives names only
  const gameList = fromExt ? game.horses : pasted.split('\n').map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter((l) => l.length > 1 && !JUNK.test(l)).map((name) => ({ name }))
  const has = gameList.length > 0
  const gameIds = new Set(gameList.map((g) => g.hrId).filter(Boolean))
  const gameSet = new Set(gameList.map((g) => norm(g.name)))
  const inGame = (h) => (h.hrId && gameIds.has(String(h.hrId))) || gameSet.has(norm(h.name))
  const matched = stable.filter(inGame)
  const notInGame = stable.filter((h) => !inGame(h))
  const stableIds = new Set(stable.map((h) => String(h.hrId || '')).filter(Boolean))
  const bookSet = new Set(stable.map((h) => norm(h.name)))
  const notInBook = gameList.filter((g) => !(g.hrId && stableIds.has(g.hrId)) && !bookSet.has(norm(g.name)))
  const findAnywhere = (g) => herd.list.find((x) => (g.hrId && String(x.hrId) === g.hrId) || norm(x.name) === norm(g.name))
  const elsewhere = notInBook.map((g) => ({ n: g.name, g, h: findAnywhere(g) }))

  // names equal once emojis and symbols are dropped: maybe a renamed horse, maybe a namesake, so she decides
  const bare = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const twin = (g) => g.hrId && bare(g.name) ? notInGame.find((h) => !h.hrId && bare(h.name) === bare(g.name)) : null
  const link = (h, g) => saveHorse({ ...herd.horses.find((x) => x.id === h.id), hrId: g.hrId })
  const move = (h, stable) => saveHorse({ ...herd.horses.find((x) => x.id === h.id), stable })

  return (
    <div>
      <div className="page-head"><div><h1>Stable check</h1><p className="muted">Is your herd book the same as your stable in the game? Three steps.</p></div></div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.1fr) minmax(0,1fr)' }}>
        <div className="card">
          <div className="step"><span>1</span>Get your horse list from the game</div>
          {game?.horses?.length && !usePaste ? (
            <div className="extlist">
              <div className="extlist-n"><b>{game.horses.length}</b> horses read from the game{game.estate ? <> · <i>{game.estate}</i></> : null}</div>
              <p className="muted" style={{ fontSize: 13, margin: '4px 0 10px' }}>Read by the extension {ago(game.at)} — matched by game ID, then by name. To refresh, press <b>Read my stable list</b> again in the game.</p>
              <div className="row" style={{ gap: 8 }}><button className="btn small" onClick={() => setUsePaste(true)}>Paste a list instead</button><button className="btn small" onClick={clearGame}>Forget this list</button></div>
            </div>
          ) : (
            <>
              <p className="muted" style={{ fontSize: 13, marginTop: 0 }}><b>Easiest:</b> in the game open <b>Horses → ALL</b> and press <b>Read my stable list</b> in the herd book box at the bottom-right. The list arrives here by itself.</p>
              <p className="muted" style={{ fontSize: 13 }}>Or select the whole horse list in the game, copy and paste it here. Breed, age and number lines are ignored, so you don't need to pick out just the names.</p>
              <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={7} style={{ width: '100%' }} placeholder={'Paste the copied horse list here'} />
              {game?.horses?.length ? <button className="btn small" style={{ marginTop: 8 }} onClick={() => setUsePaste(false)}>Use the list from the extension ({game.horses.length})</button> : null}
            </>
          )}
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
                  <Photo horse={h} /><Link className="fx-name" to={`/horse/${h.id}`} title={h.name}><b>{h.name}</b></Link>
                  <span className="fx-acts">
                    {['Retired', 'Sold', 'Deceased'].map((s) => <button key={s} className="btn small" onClick={() => move(h, s)}>{s}</button>)}
                  </span>
                </div>
              ))}
            </div>
            <div className="card">
              <h3 style={{ color: '#8a5a00' }}>＋ In the game, not in your stable here ({notInBook.length})</h3>
              <p className="muted" style={{ fontSize: 13, marginTop: -4 }}>New foals or purchases to add, or horses filed under another stable.</p>
              {elsewhere.some(({ g, h }) => !h && g.hrId) && <p className="muted" style={{ fontSize: 13 }}>To bring a horse in with all its details: press <b>Bring in from game</b>, then <b>Send to my herd book</b> on its game page, and finish on <Link to="/import">Import</Link>.</p>}
              {notInBook.length === 0 ? <div className="okbox">Nothing missing.</div> : elsewhere.map(({ n, g, h }) => (
                <div key={n} className="fixrow">
                  {h ? <><Photo horse={h} /><Link className="fx-name" to={`/horse/${h.id}`} title={h.name}><b>{h.name}</b></Link><span className="fx-acts"><span className="pill">{h.stable}</span>
                    <button className="btn small" onClick={() => move(h, 'In My Stable')}>Move to my stable</button></span></>
                    : <><div className="thumb" /><b className="fx-name" title={n}>{n}</b><span className="fx-acts">{twin(g)
                      ? <><Link className="ut-game" to={`/horse/${twin(g).id}`} title={`Your herd book has ${twin(g).name}`}>{twin(g).name}?</Link><button className="btn small" onClick={() => link(twin(g), g)} title="Saves this game number on your horse, so they match from now on. Only if they are the same horse: some different horses share a name">Same horse</button><a className="ut-game" href={`https://www.horsereality.com/horses/${g.hrId}/`} target="_blank" rel="noreferrer" title="A different horse? Open it in the game and press Send to my herd book">game ↗</a></>
                      : g.hrId
                      ? <><Link className="ut-game" to={`/new?name=${encodeURIComponent(n)}`} title="Type its details in yourself">by hand</Link><a className="btn small" href={`https://www.horsereality.com/horses/${g.hrId}/`} target="_blank" rel="noreferrer" title="Opens the horse in the game: press Send to my herd book there">Bring in from game ↗</a></>
                      : <Link className="btn small" to={`/new?name=${encodeURIComponent(n)}`}>Add horse</Link>}</span></>}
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
            const ok = has && inGame(h)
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
          const ok = has && inGame(h)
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
