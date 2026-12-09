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
    let L = lines()
    rec.name = document.title.replace(/\s*-\s*Horse Reality\s*$/, '').trim()
    const o = L.indexOf('Owner:')
    if (o > 3) { rec.gender = L[o - 3]; rec.breed = L[o - 1]; rec.owner = L[o + 1] }
    rec.dob = after(L, 'Date of Birth')
    rec.breeder = after(L, 'Breeder')
    rec.coi = L.find((s) => /^COI:/.test(s)) || null
    const ped = deepAll((e) => e.tagName === 'A' && /pedigree-link/.test(e.className))
    const parent = (a) => a && { hrId: /\/horses\/(\d+)/.exec(a.getAttribute('href') || '')?.[1] || null, name: (a.querySelector('.name-text') || a).textContent.trim() }
    if (ped.length >= 2) { rec.sire = parent(ped[0]); rec.dam = parent(ped[ped.length >= 14 ? 7 : Math.floor(ped.length / 2)]) }
    // the pedigree panel lists ancestors depth-first: sire, his sire, (her parents), his dam, …, then the dam's side.
    // Keep who-is-whose-parent, so ancestors in the herd book get their own sire and dam filled in.
    const KIDS = ped.length >= 14 ? { 0: [1, 4], 1: [2, 3], 4: [5, 6], 7: [8, 11], 8: [9, 10], 11: [12, 13] }
      : ped.length >= 6 ? { 0: [1, 2], 3: [4, 5] } : {}
    rec.pedigree = Object.entries(KIDS).map(([i, [s, d]]) => ({ ...parent(ped[i]), sire: parent(ped[s]), dam: parent(ped[d]) }))
      .filter((x) => x.name && (x.sire?.name || x.dam?.name))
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
    // Discipline Scores: "Dressage", "278 (92.63%)", "95.0 - 97.0"
    rec.disciplines = {}
    for (const d of ['Dressage', 'Driving', 'Endurance', 'Eventing', 'Flat Racing', 'Show Jumping', 'Western Reining']) {
      // the name also appears in the game's help text: use the place where a score follows it
      let i = -1
      for (let k = 0; k < L.length && i < 0; k++) if (L[k] === d) for (let j = k + 1; j <= k + 3 && j < L.length; j++) if (/^\d+(\.\d+)?\s*\(\s*[\d.]+\s*%\s*\)$/.test(L[j])) { i = j; break }
      if (i < 0) continue
      const v = L[i], m = /^([\d.]+)\s*\(\s*([\d.]+)/.exec(v)
      const r = /^([\d.]+)\s*-\s*([\d.]+)$/.exec(L[i + 1] || '')
      rec.disciplines[d] = { score: Number(m[1]), pct: Number(m[2]), low: r ? Number(r[1]) : null, high: r ? Number(r[2]) : null }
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
