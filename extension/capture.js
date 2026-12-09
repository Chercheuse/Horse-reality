// Reads one horse off a Horse Reality horse page, the way a player would:
// it opens the Info, Colour and Stats tabs in turn and reads what they show.
// It only reads the page. It never sends anything to the game.
(() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  // every visible-or-hidden text line on the page, through shadow roots
  function lines() {
    const L = []
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.nodeType === 3) { const s = c.textContent.trim().replace(/\s+/g, ' '); if (s) L.push(s) }
        else if (c.nodeType === 1) {
          if (/^(STYLE|SCRIPT|NOSCRIPT|TEMPLATE)$/.test(c.tagName)) continue
          if (c.shadowRoot) walk(c.shadowRoot)
          walk(c)
        }
      }
    }
    walk(document.body)
    return L
  }
  function deepAll(pred) {
    const out = []
    const walk = (node) => { for (const c of node.children || []) { if (c.shadowRoot) walk(c.shadowRoot); if (pred(c)) out.push(c); walk(c) } }
    walk(document.body)
    return out
  }
  // every <hr-horse-image-layer url> inside an element, through shadow roots
  const layersOf = (el) => { const out = []; const w = (n) => { for (const c of n.children || []) { if (c.shadowRoot) w(c.shadowRoot); if (c.tagName === 'HR-HORSE-IMAGE-LAYER' && c.getAttribute('url')) out.push(c.getAttribute('url').split('?')[0]); w(c) } }; if (el.shadowRoot) w(el.shadowRoot); w(el); return out }
  const after = (L, label, n = 1) => { const i = L.findIndex((s) => s === label); return i < 0 ? null : L[i + n] ?? null }
  const afterMatch = (L, label, re, within = 4) => {
    const i = L.findIndex((s) => s === label)
    if (i < 0) return null
    for (let k = i + 1; k <= i + within && k < L.length; k++) if (re.test(L[k])) return L[k]
    return null
  }

  async function openTab(name, waitFor) {
    const btn = deepAll((e) => e.tagName === 'BUTTON' && e.textContent.trim() === name)[0]
    if (!btn) return false
    btn.click()
    for (let i = 0; i < 30; i++) { await sleep(100); if (!waitFor || lines().includes(waitFor)) return true }
    return false
  }

  async function capture() {
    const id = /\/horses\/(\d+)/.exec(location.pathname)?.[1]
    if (!id) throw new Error('Open a horse page first.')
    const rec = { hrId: id, url: `https://www.horsereality.com/horses/${id}/${location.pathname.split('/')[3] || ''}`, capturedAt: new Date().toISOString() }

    // --- Info tab: identity, dates, owner, COI, parents
    await openTab('Info', 'Life number')
    // the passport and pedigree panel fill in a moment after the page opens: wait for them
    for (let i = 0; i < 40; i++) {
      const T = lines(), h = T.indexOf('Height')
      const ready = h >= 0 && /\d/.test(T[h + 1] || '') && !/undefined/.test(T[h + 1] || '')
      if (ready && deepAll((e) => e.tagName === 'A' && /pedigree-link/.test(e.className)).length) break
      await sleep(150)
    }
    let L = lines()
    rec.name = document.title.replace(/\s*-\s*Horse Reality\s*$/, '').trim()
    const o = L.indexOf('Owner:')
    if (o > 3) { rec.gender = L[o - 3]; rec.breed = L[o - 1]; rec.owner = L[o + 1] }
    rec.dob = after(L, 'Date of Birth')
    rec.breeder = after(L, 'Breeder')
    rec.coi = L.find((s) => /^COI:/.test(s)) || null
    // Passport: the tagline under the name, then the labelled facts
    const pp = L.indexOf('Passport')
    if (pp >= 0 && L[pp + 2] && !/^(see more|Genetic Potential)$/.test(L[pp + 2])) rec.tagline = L[pp + 2]
    const fact = (label, ok) => { const v = after(L, label); return v && !/undefined|^[-–]$/.test(v) && (!ok || ok.test(v)) ? v : null }
    rec.height = fact('Height', /cm|hh/)
    rec.registry = fact('Breed registry')
    rec.location = fact('Location')
    rec.training = fact('Training', /level|%/i)
    rec.predicates = fact('Predicates', /^[^|]{1,40}$/)
    const ped = deepAll((e) => e.tagName === 'A' && /pedigree-link/.test(e.className))
    const parent = (a) => a && { hrId: /\/horses\/(\d+)/.exec(a.getAttribute('href') || '')?.[1] || null, name: (a.querySelector('.name-text') || a).textContent.trim() }
    if (ped.length >= 2) { rec.sire = parent(ped[0]); rec.dam = parent(ped[ped.length >= 14 ? 7 : Math.floor(ped.length / 2)]) }
    // the pedigree panel lists ancestors depth-first: sire, his sire, (her parents), his dam, …, then the dam's side.
    // Keep who-is-whose-parent, so ancestors in the herd book get their own sire and dam filled in.
    const KIDS = ped.length >= 14 ? { 0: [1, 4], 1: [2, 3], 4: [5, 6], 7: [8, 11], 8: [9, 10], 11: [12, 13] }
      : ped.length >= 6 ? { 0: [1, 2], 3: [4, 5] } : {}
    rec.pedigree = Object.entries(KIDS).map(([i, [s, d]]) => ({ ...parent(ped[i]), sire: parent(ped[s]), dam: parent(ped[d]) }))
      .filter((x) => x.name && (x.sire?.name || x.dam?.name))
    // the whole panel, slot by slot, so the herd book can draw ancestors that are not in it
    const PATHS = ped.length >= 14 ? ['S', 'SS', 'SSS', 'SSD', 'SD', 'SDS', 'SDD', 'D', 'DS', 'DSS', 'DSD', 'DD', 'DDS', 'DDD']
      : ped.length >= 6 ? ['S', 'SS', 'SD', 'D', 'DS', 'DD'] : ped.length >= 2 ? ['S', 'D'] : []
    rec.pedTree = {}
    PATHS.forEach((path, i) => { const p = parent(ped[i]); if (p?.name) rec.pedTree[path] = { ...p, imageUrl: layersOf(ped[i])[0] || null } })
    // the pedigree panel shows each ancestor's picture: keep them so retired / pedigree-only horses get photos too
    rec.ancestorImages = []
    for (const a of ped) {
      const id = /\/horses\/(\d+)/.exec(a.getAttribute('href') || '')?.[1]
      const url = layersOf(a)[0]
      const name = (a.querySelector('.name-text') || a).textContent.trim()
      if (url && (id || name)) rec.ancestorImages.push({ hrId: id || null, name, imageUrl: url })
    }

    // --- Colour tab: lab results, GP stats, image
    await openTab('Colour', 'Acceleration')
    L = lines()
    rec.genes = {}
    for (const row of ['Extension', 'Agouti', 'Grey', 'Creampearl', 'Dun', 'Champagne', 'Silver', 'Frame', 'MITF', 'KIT', 'LP', 'Leopard', 'PATN1', 'Flaxen', 'Rabicano']) {
      const g = afterMatch(L, row, /^\S+\s*\/\s*\S+$/)
      if (g) rec.genes[row] = g
    }
    rec.gp = {}
    for (const s of ['Acceleration', 'Agility', 'Balance', 'Bascule', 'Pulling power', 'Speed', 'Sprint', 'Stamina', 'Strength', 'Surefootedness']) {
      const v = afterMatch(L, s, /^\d+$/, 2); if (v) rec.gp[s] = v
    }
    rec.gpTotal = (L.find((s) => /^GP total:/.test(s)) || '').replace(/\D+/g, '') || null
    // Discipline Scores. The game prints either "278 (92.63%)" on one line or "278", "(92.63%)" on two,
    // then the range "95.0 ‒ 97.0" (with any kind of dash).
    rec.disciplines = {}
    const RANGE = /^([\d.]+)\s*[-‒–—]\s*([\d.]+)$/
    for (const d of ['Dressage', 'Driving', 'Endurance', 'Eventing', 'Flat Racing', 'Show Jumping', 'Western Reining']) {
      // the name also appears in the game's help text: use the place where a score follows it
      let hit = null
      for (let k = 0; k < L.length && !hit; k++) {
        if (L[k] !== d) continue
        const a = L[k + 1] || '', b = L[k + 2] || ''
        let m = /^([\d.]+)\s*\(\s*([\d.]+)\s*%\s*\)$/.exec(a)
        if (m) hit = { score: m[1], pct: m[2], next: k + 2 }
        else if (/^\d+(\.\d+)?$/.test(a) && (m = /^\(\s*([\d.]+)\s*%\s*\)$/.exec(b))) hit = { score: a, pct: m[1], next: k + 3 }
      }
      if (!hit) continue
      const r = RANGE.exec(L[hit.next] || '')
      rec.disciplines[d] = { score: Number(hit.score), pct: Number(hit.pct), low: r ? Number(r[1]) : null, high: r ? Number(r[2]) : null }
    }
    const img = deepAll((e) => e.tagName === 'A' && /horse-img\.horsereality\.com\/large\//.test(e.getAttribute('href') || ''))[0]
    if (img) rec.imageUrl = img.getAttribute('href').split('?')[0]
    else {
      // some pages (e.g. a mare with a foal at foot) give no "full image" link: the picture is a stack of
      // layers — [background, this horse, foal]. Take the horse's own layer.
      const main = deepAll((e) => e.tagName === 'HR-HORSE-IMAGE' && e.getAttribute('type') === 'opaque')[0]
      const ls = main ? layersOf(main) : []
      if (ls.length) rec.imageUrl = ls[ls.length > 1 ? 1 : 0]
    }

    // --- Stats tab: conformation, health, shows
    await openTab('Stats', 'Walk')
    L = lines()
    rec.confo = {}
    for (const s of ['Walk', 'Trot', 'Canter', 'Gallop', 'Posture', 'Head', 'Neck', 'Back', 'Shoulders', 'Frontlegs', 'Hindquarters', 'Socks']) {
      const v = after(L, s); if (v && !/^\d/.test(v)) rec.confo[s] = v
    }
    rec.health = {}
    for (const s of ['Fertility', 'Colic resistance', 'Hoof quality', 'Back problems', 'Respiratory disease', 'Resistance to lameness']) {
      const v = after(L, `${s}:`); if (v) rec.health[s] = v
    }
    const ci = L.indexOf('Current Confo')
    if (ci >= 0) rec.show = { confoHigh: L[ci + 1], confoLow: L[ci + 2] }
    // the show score table: High | Low | Max Range | Gap, for BT and Confo
    const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null }
    const row = (label) => { const i = L.indexOf(label); return i < 0 ? null : { high: num(L[i + 1]), low: num(L[i + 2]), maxRange: num(L[i + 3]), gap: num(L[i + 4]) } }
    rec.scores = { bt: row('Current BT'), confo: row('Current Confo') }
    rec.achievements = {}
    for (const a of ['Day Champion', '1st Premium', '2nd Premium', '3rd Premium', '1st Prize', '2nd Prize', '3rd Prize']) {
      const v = afterMatch(L, a, /^\d+$/, 2); if (v !== null) rec.achievements[a] = Number(v)
    }
    // "Latest 25 … results" tables: 4 header cells, then rows of 4 cells (date, level/category, score/points, position)
    const results = (title, scoreCol) => {
      const i = L.indexOf(title)
      if (i < 0) return null
      const scores = []
      for (let k = i + 5; k + 3 < L.length; k += 4) {
        if (/^(This horse|Health|Latest 25|Fertility)/.test(L[k])) break // end of the table
        const v = parseFloat(String(L[k + scoreCol]).replace(',', '.'))
        if (Number.isFinite(v)) scores.push(v)
      }
      return scores.length ? { best: Math.max(...scores), low: Math.min(...scores), n: scores.length } : { best: null, low: null, n: 0 }
    }
    rec.comp = results('Latest 25 competition results', 2)
    rec.shows = results('Latest 25 show results', 2)

    await openTab('Info')
    return rec
  }

  window.__herdBookCapture = capture
})()
