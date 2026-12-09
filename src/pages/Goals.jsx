import { gpTargetFor } from '../lib/model.js'
import { useEffect, useMemo, useState } from 'react'
import { useRemembered } from '../lib/remember.js'
import { ask, tell } from '../components/Dialog.jsx'
import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import Select from '../components/Select.jsx'
import { db, setKv, markDirty, newId } from '../lib/db.js'
import { goalScore, tokenMatches } from '../lib/goals.js'
import { Photo } from '../components/bits.jsx'
import HorsePicker from '../components/HorsePicker.jsx'
import { breedColor } from '../components/charts.jsx'
import { useTip } from '../components/viz.jsx'

const STEPS = 8
const pct = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`)
const tone = (v) => (v === null || v === undefined ? '#d6cdea' : v >= 0.8 ? '#0aac23' : v >= 0.6 ? '#f2a600' : '#f18a59')

export default function Goals({ herd }) {
  const entries = useLiveQuery(() => db.kv.get('goalEntries').then((r) => r?.value || []), []) || []
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState(null)
  const [breedF, setBreedF] = useRemembered('goals.breed', '')
  useEffect(() => { if (herd.goals.some((g) => !g.id)) setKv('goals', herd.goals.map((g) => ({ id: g.id || newId(), ...g }))) }, [herd.goals])
  const goals = herd.goals.filter((g) => g.id)
  const opts = { target: (h) => gpTargetFor(herd.settings, h.breed), floor: herd.settings.progFloor || 0 }
  const stable = herd.list.filter((h) => h.stable === 'In My Stable')
  const saveGoals = async (next) => { await setKv('goals', next); markDirty() }
  const saveEntries = async (next) => { await setKv('goalEntries', next); markDirty() }

  const boards = useMemo(() => goals.map((g) => {
    const mine = entries.filter((e) => e.goalId === g.id && herd.byId.get(e.horseId))
    const scored = mine.map((e) => ({ e, h: herd.byId.get(e.horseId), s: goalScore(herd.byId.get(e.horseId), g, herd.list, opts) }))
    const active = scored.filter((x) => !['Replaced', 'Excluded'].includes(x.e.status) && x.s).sort((a, b) => b.s.total - a.s.total)
    const onBoard = new Set(mine.map((e) => e.horseId))
    const candidates = stable.filter((h) => (!g.breed || h.breed === g.breed) && !onBoard.has(h.id))
      .map((h) => ({ h, s: goalScore(h, g, herd.list, opts) })).filter((x) => x.s).sort((a, b) => b.s.total - a.s.total)
    const lead = active[0] || null
    const better = candidates[0] && (!lead || candidates[0].s.total > lead.s.total) ? candidates[0] : null
    return { g, scored, lead, better, candidates, best: lead || candidates[0] || null }
  }), [goals, entries, herd])

  const selId = params.get('g') || boards[0]?.g.id
  const sel = boards.find((b) => b.g.id === selId)
  const inTwo = new Set(entries.map((e) => e.horseId).filter((id, i, a) => a.indexOf(id) !== i))
  const shown = boards.filter((b) => !breedF || b.g.breed === breedF)

  return (
    <div>
      <div className="page-head">
        <div><h1>Goals</h1><p className="muted">Pick a goal to see who leads it, what they still need, and who in your stable could do better.</p></div>
        <div className="row">
          <Select value={breedF} onChange={(e) => setBreedF(e.target.value)}><option value="">All breeds</option>{herd.lists.breeds.map((b) => <option key={b}>{b}</option>)}</Select>
          <button className="btn primary" onClick={() => setEditing({ id: newId(), goal: '', breed: herd.lists.breeds[0], aim: 'Max', colourTarget: '', notes: '', isNew: true })}>+ New goal</button>
        </div>
      </div>

      {editing && <GoalEditor goal={editing} breeds={herd.lists.breeds} onCancel={() => setEditing(null)}
        onSave={async (g) => { const { isNew, ...clean } = g; await saveGoals(isNew ? [...goals, clean] : goals.map((x) => (x.id === g.id ? clean : x))); setEditing(null); setParams({ g: g.id }, { replace: true }) }}
        onDelete={async (g) => { if (!(await ask({ title: `Delete the goal “${g.goal}”?`, message: 'Its journey (which horses are on which step) goes too.', ok: 'Delete goal', danger: true }))) return; await saveGoals(goals.filter((x) => x.id !== g.id)); await saveEntries(entries.filter((e) => e.goalId !== g.id)); setEditing(null); setParams({}, { replace: true }) }} />}

      <div className="goalgrid">
        {shown.map((b) => <GoalTile key={b.g.id} b={b} on={b.g.id === selId} breeds={herd.lists.breeds} herd={herd} onClick={() => setParams({ g: b.g.id }, { replace: true })} />)}
      </div>

      {sel && <GoalDetail b={sel} herd={herd} entries={entries} inTwo={inTwo} saveEntries={saveEntries} onEdit={() => setEditing(sel.g)} stable={stable} />}
    </div>
  )
}

function ScoreRing({ v, size = 64, stroke = 7, label }) {
  const r = size / 2 - stroke, C = 2 * Math.PI * r
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="scorering" style={{ flex: 'none' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ebe5f4" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone(v)} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${C * (v || 0)} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .8s' }} />
      <text x="50%" y={label ? '46%' : '53%'} textAnchor="middle" dominantBaseline="middle" fontSize={size / 4.2} fontWeight="800" fill="var(--ink)">{pct(v)}</text>
      {label && <text x="50%" y="68%" textAnchor="middle" fontSize={size / 10} fill="#5d6671">{label}</text>}
    </svg>
  )
}

function Token({ m }) {
  const cls = m.score === null ? 'tk-na' : m.score === 1 ? 'tk-yes' : m.score === 0.5 ? 'tk-half' : 'tk-no'
  const icon = m.score === null ? '?' : m.score === 1 ? '✓' : m.score === 0.5 ? '½' : '✗'
  const tip = m.score === null ? 'Cannot be tested — shown, not scored' : m.score === 1 ? 'Has it' : m.score === 0.5 ? 'Carries one copy' : 'Missing'
  return <span className={`tk ${cls}`} title={`${m.t}: ${tip}`}><i>{icon}</i>{m.t}</span>
}

function GoalTile({ b, on, onClick, breeds, herd }) {
  const x = b.best
  const toks = x ? tokenMatches(x.h, b.g.colourTarget, herd.list) : []
  return (
    <button className={`goaltile ${on ? 'on' : ''}`} onClick={onClick}>
      <div className="gt-top">
        <ScoreRing v={x?.s.total ?? null} size={58} stroke={6} />
        <div style={{ minWidth: 0 }}>
          <b className="gt-name">{b.g.goal}</b>
          <div className="row" style={{ gap: 4, marginTop: 3 }}>
            <span className="gt-breed" style={{ background: breedColor(breeds, b.g.breed) }}>{b.g.breed || 'Any'}</span>
            {b.g.aim === 'Backwards' && <span className="gt-breed" style={{ background: '#6a4ce2' }}>Backwards</span>}
          </div>
        </div>
      </div>
      {toks.length > 0 && <div className="gt-toks">{toks.map((m) => <span key={m.t} className={`dotk ${m.score === null ? 'na' : m.score === 1 ? 'yes' : m.score === 0.5 ? 'half' : 'no'}`} title={m.t} />)}</div>}
      <div className="gt-lead">
        {x ? <><Photo horse={x.h} /><span>{b.lead ? '' : 'Suggested: '}{x.h.name}</span></> : <span className="muted">No horse yet</span>}
      </div>
      {b.better && b.lead && <span className="gt-alert">▲ better horse waiting</span>}
    </button>
  )
}

function Part({ label, v, sub }) {
  return (
    <div className="part">
      <div className="row" style={{ justifyContent: 'space-between' }}><span>{label}</span><b>{sub}</b></div>
      <div className="part-bar"><span style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: tone(v) }} /></div>
    </div>
  )
}

function GoalDetail({ b, herd, entries, inTwo, saveEntries, onEdit, stable }) {
  const [pickEntry, setPickEntry] = useState(null)
  const [tip, show, hide] = useTip()
  const { g, scored, lead, better, candidates } = b
  const focus = lead || better
  const back = g.aim === 'Backwards'
  const target = gpTargetFor(herd.settings, focus?.h.breed)
  const toks = focus ? tokenMatches(focus.h, g.colourTarget, herd.list) : []
  const upd = (id, patch) => saveEntries(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  const add = (h, step = 1) => saveEntries([...entries, { id: newId(), goalId: g.id, horseId: h.id, step }])
  const chosen = scored.find((x) => x.e.id === pickEntry)

  return (
    <div className="goaldetail">
      <div className="gd-head">
        <div>
          <h2 style={{ margin: 0, fontSize: 22 }}>{g.goal}</h2>
          <div className="muted">{g.breed || 'Any breed'} · {back ? 'Backwards: low GP, Poor conformation, health still Excellent' : 'Max: top GP, 12 Very good, 6 Excellent'}{g.colourTarget ? ' · plus a colour target' : ''}</div>
          {g.notes && <div className="gd-notes">{g.notes}</div>}
        </div>
        <button className="btn" onClick={onEdit}>Edit goal</button>
      </div>

      <div className="gd-grid">
        <div className="card gd-lead">
          <h3>{lead ? 'Leading this goal' : 'Best from your stable'}</h3>
          {!focus ? <div className="emptybox"><span>★</span>No {g.breed} horse with a GP yet.</div> : (
            <>
              <div className="row" style={{ gap: 16, alignItems: 'center' }}>
                <Photo horse={focus.h} className="gd-photo" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link to={`/horse/${focus.h.id}`} className="gd-name">{focus.h.name}</Link>
                  <div className="muted" style={{ fontSize: 13 }}>{focus.h.d.coat}</div>
                  {!lead && <button className="btn small primary" style={{ marginTop: 8 }} onClick={() => add(focus.h)}>+ Put on this goal</button>}
                </div>
                <ScoreRing v={focus.s.total} size={96} stroke={9} label="of the goal" />
              </div>
              <div className="parts">
                <Part label={back ? 'GP (lower is better)' : 'GP'} v={back ? (target - focus.h.d.gp) / Math.max(1, target - (herd.settings.progFloor || 0)) : focus.h.d.gp / target} sub={`${focus.h.d.gp} / ${back ? herd.settings.progFloor || 0 : target}`} />
                <Part label={back ? 'Poor conformation' : 'Very good conformation'} v={(back ? focus.h.d.poor : focus.h.d.vg) / 12} sub={`${back ? focus.h.d.poor : focus.h.d.vg} / 12`} />
                <Part label="Excellent health" v={focus.h.d.exc / 6} sub={`${focus.h.d.exc} / 6`} />
                {focus.s.colour.of > 0 && <Part label="Colour target" v={focus.s.colour.score / focus.s.colour.of} sub={`${focus.s.colour.score} / ${focus.s.colour.of}`} />}
              </div>
              {toks.length > 0 && <div className="toks">{toks.map((m) => <Token key={m.t} m={m} />)}</div>}
              {toks.length > 0 && <div className="tk-legend"><span><i className="tk-yes">✓</i>has it</span><span><i className="tk-half">½</i>carries one copy</span><span><i className="tk-no">✗</i>missing</span><span><i className="tk-na">?</i>can't be tested</span></div>}
            </>
          )}
        </div>

        <div className="card">
          <h3>Who in your stable could do it</h3>
          <p className="muted" style={{ marginTop: -4, fontSize: 13 }}>Best {g.breed} horses not on this goal yet.</p>
          {candidates.length === 0 && <div className="emptybox"><span>✓</span>Every suitable horse is already on this goal.</div>}
          {candidates.slice(0, 6).map((x, i) => (
            <div key={x.h.id} className={`cand ${i === 0 && better && lead ? 'cand-top' : ''}`}>
              <Photo horse={x.h} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link to={`/horse/${x.h.id}`}><b>{x.h.name}</b></Link>
                <div className="part-bar" style={{ marginTop: 4 }}><span style={{ width: `${x.s.total * 100}%`, background: tone(x.s.total) }} /></div>
              </div>
              <b className="num" style={{ width: 42, textAlign: 'right' }}>{pct(x.s.total)}</b>
              <button className="btn small" onClick={() => add(x.h)}>+ Add</button>
            </div>
          ))}
          {better && lead && <p className="okbox" style={{ marginBottom: 0, marginTop: 8, fontSize: 13 }}>▲ <b>{better.h.name}</b> scores higher than the current leader ({pct(better.s.total)} vs {pct(lead.s.total)}).</p>}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>The journey · {scored.length} horse{scored.length === 1 ? '' : 's'}</h3>
          <div style={{ width: 300 }}><HorsePicker horses={stable.filter((h) => !g.breed || h.breed === g.breed)} value={null} onChange={(id) => id && add(herd.byId.get(id))} placeholder="+ Add a horse to step 1…" /></div>
        </div>
        <p className="muted" style={{ fontSize: 13 }}>Step 1 is where a line starts, step 8 is the goal reached. Click a horse to move it along.</p>
        <div className="journey" onMouseLeave={hide}>
          <div className="j-track" />
          {Array.from({ length: STEPS }, (_, i) => i + 1).map((step) => {
            const here = scored.filter((x) => (x.e.step || 1) === step)
            return (
              <div key={step} className="j-step">
                <div className={`j-dot ${here.length ? 'has' : ''} ${step === STEPS ? 'goal' : ''}`}>{step === STEPS ? '★' : step}</div>
                <div className="j-label">{step === 1 ? 'Started' : step === STEPS ? 'Goal' : `Step ${step}`}</div>
                <div className="j-horses">
                  {here.map((x) => (
                    <button key={x.e.id} className={`j-horse ${x.e.status ? 'dim' : ''} ${pickEntry === x.e.id ? 'on' : ''}`} style={{ borderColor: tone(x.s?.total) }}
                      onClick={() => setPickEntry(pickEntry === x.e.id ? null : x.e.id)}
                      onMouseMove={(e) => show(e, <><b>{x.h.name}</b><br />{pct(x.s?.total)} of the goal{x.e.status ? ` · ${x.e.status}` : ''}{inTwo.has(x.h.id) ? <><br />also on another goal</> : null}</>)}>
                      <Photo horse={x.h} /><span>{x.h.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
          {tip}
        </div>
        {chosen && (
          <div className="j-panel">
            <Photo horse={chosen.h} /><b>{chosen.h.name}</b><span className="muted">step {chosen.e.step || 1} · {pct(chosen.s?.total)}</span>
            <span className="row" style={{ marginLeft: 'auto', gap: 6 }}>
              <button className="btn small" disabled={(chosen.e.step || 1) <= 1} onClick={() => upd(chosen.e.id, { step: (chosen.e.step || 1) - 1 })}>◀ Back a step</button>
              <button className="btn small primary" disabled={(chosen.e.step || 1) >= STEPS} onClick={() => upd(chosen.e.id, { step: (chosen.e.step || 1) + 1 })}>Forward a step ▶</button>
              <Select value={chosen.e.status || ''} onChange={(ev) => upd(chosen.e.id, { status: ev.target.value || null })}><option value="">Active</option><option>Replaced</option><option>Excluded</option></Select>
              <button className="btn small danger" onClick={() => { saveEntries(entries.filter((e) => e.id !== chosen.e.id)); setPickEntry(null) }}>Take off goal</button>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

function GoalEditor({ goal, breeds, onSave, onCancel, onDelete }) {
  const [g, setG] = useState(goal)
  const set = (k, v) => setG((x) => ({ ...x, [k]: v }))
  return (
    <div className="card" style={{ marginBottom: 14, borderColor: 'var(--accent)' }}>
      <h2>{goal.isNew ? 'New goal' : `Edit “${goal.goal}”`}</h2>
      <div className="form-grid">
        <label>Goal name<input value={g.goal} onChange={(e) => set('goal', e.target.value)} autoFocus /></label>
        <label>Breed<Select value={g.breed || ''} onChange={(e) => set('breed', e.target.value)}><option value="">Any</option>{breeds.map((b) => <option key={b}>{b}</option>)}</Select></label>
        <label>Aim<Select value={g.aim} onChange={(e) => set('aim', e.target.value)}><option>Max</option><option>Backwards</option></Select></label>
        <label style={{ gridColumn: 'span 2' }}>Colour target (comma separated)<input value={g.colourTarget || ''} onChange={(e) => set('colourTarget', e.target.value)} placeholder="E/E, A/A, prl/prl, Peacock" /></label>
      </div>
      <label className="ctl" style={{ marginTop: 10 }}>Notes<textarea value={g.notes || ''} onChange={(e) => set('notes', e.target.value)} /></label>
      <div className="row" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
        {!goal.isNew && <button className="btn danger" onClick={() => onDelete(g)}>Delete goal</button>}
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!g.goal?.trim()} onClick={() => onSave(g)}>Save goal</button>
      </div>
    </div>
  )
}
