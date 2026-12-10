// On a horse page in the game: a small "Send to Herd Book" panel.
// Captured horses wait in the extension's own storage until Herd Book is opened.
(() => {
  // Loaded on every game page: the game often moves between pages without a real reload,
  // so the box shows itself whenever the address is a horse page.
  const horseId = () => /\/horses\/(\d+)/.exec(location.pathname)?.[1] || null
  const store = chrome.storage.local

  const box = document.createElement('div')
  box.id = 'herdbook-sync'
  box.innerHTML = `
    <style>
      #herdbook-sync{position:fixed;right:18px;bottom:18px;z-index:2147483000;font:600 13px/1.3 system-ui,-apple-system,sans-serif;color:#fff;
        background:linear-gradient(135deg,#241a3d,#4b3680);border-radius:16px;box-shadow:0 12px 34px rgba(20,10,40,.35);padding:12px 14px;width:236px}
      #herdbook-sync b{display:block;font-size:14px;margin-bottom:2px}
      #herdbook-sync small{display:block;color:#ddd5ef;font-weight:500;margin-bottom:9px}
      #herdbook-sync button{all:unset;box-sizing:border-box;width:100%;text-align:center;cursor:pointer;border-radius:10px;padding:9px;
        background:linear-gradient(90deg,#f39ac7,#c4a7ff);color:#241a3d;font-weight:800}
      #herdbook-sync button.list{margin-top:0}
      #herdbook-sync button[disabled]{opacity:.6;cursor:wait}
      #herdbook-sync label{display:flex;gap:6px;align-items:center;margin-top:9px;font-weight:500;color:#ddd5ef;cursor:pointer}
      #herdbook-sync .hb-title{display:flex;align-items:center;gap:7px}#herdbook-sync .hb-title img{width:22px;height:22px;border-radius:6px}
      #herdbook-sync .x{position:absolute;top:6px;right:10px;cursor:pointer;color:#bbb0d6;font-size:15px}
    </style>
    <span class="x" title="Hide">×</span>
    <b class="hb-title"><img src="${chrome.runtime.getURL('icons/icon-48.png')}" alt="">Starspyro’s herd book</b>
    <small class="msg">Save this horse to your herd book.</small>
    <button class="go">Send to my herd book</button>
    <button class="list" style="display:none">Read my stable list</button>
    <label class="autol"><input type="checkbox" class="auto"> Save every horse I open</label>`
  document.documentElement.appendChild(box)
  const $ = (s) => box.querySelector(s)
  const say = (t) => { $('.msg').textContent = t }

  async function waiting() {
    const { queueCount } = await store.get('queueCount')
    if (typeof queueCount === 'number') return queueCount
    const { queue = {} } = await store.get('queue')
    return Object.keys(queue).length
  }
  async function refresh() {
    const n = await waiting()
    if (n) say(`${n} horse${n > 1 ? 's' : ''} waiting — open the herd book to review.`)
  }

  async function send() {
    $('.go').disabled = true
    say('Reading Info, Colour and Stats…')
    try {
      const rec = await window.__herdBookCapture()
      const { queue = {} } = await store.get('queue')
      queue[rec.hrId] = rec
      const n = Object.keys(queue).length
      await store.set({ queue, queueCount: n })
      say(`✓ Saved ${rec.name}. ${n} waiting — open the herd book to review.`)
    } catch (e) {
      say(`Could not read this page: ${e.message}`)
    } finally {
      $('.go').disabled = false
    }
  }

  // On the game's Horses list: read every horse's name and game id for Stable check.
  // The ALL tab is split into pages (about 40 horses each), so the reader walks
  // page 1 → Next page → … itself, keeping what it has read in storage between pages.
  const listPage = () => /\/horses\/stall\//.test(location.pathname)
  function listLinks() {
    const out = new Map()
    const add = (id, name) => { name = (name || '').trim().replace(/\s+/g, ' '); if (id && name && !out.has(id)) out.set(id, { hrId: id, name }) }
    const walk = (n) => { for (const c of n.children || []) { if (c.shadowRoot) walk(c.shadowRoot)
      if (c.tagName === 'A') add(/\/horses\/(\d+)/.exec(c.getAttribute('href') || '')?.[1], c.textContent)
      walk(c) } }
    walk(document.body)
    // each horse card also carries its id; take the name from it when the name isn't a link
    for (const li of document.querySelectorAll('[data-horse]')) {
      const id = String(parseInt(li.getAttribute('data-horse'), 10) || '')
      if (!id || out.has(id)) continue
      const el = li.querySelector('.name-and-tagline a, .name-and-tagline, h2, h3, a[href*="/horses/"]')
      add(id, (el?.textContent || li.innerText || '').split('\n').map((t) => t.trim()).find(Boolean))
    }
    return [...out.values()]
  }
  const nextLink = () => [...document.querySelectorAll('a, button')].find((el) =>
    !box.contains(el) && (el.getAttribute('rel') === 'next' || /^next\s*page/i.test(el.textContent.trim())))
  // the row of page numbers: the links next to "Next page »"
  const pager = () => nextLink()?.closest('nav, ul, .pagination') || nextLink()?.parentElement?.parentElement || null
  const pageLinks = () => [...(pager()?.querySelectorAll('a, button, span, li') || [])]
    .filter((el) => !el.children.length && /^\d{1,2}$/.test(el.textContent.trim()))
  const pageNo = () => parseInt(new URL(location.href).searchParams.get('page') || '1', 10) || 1
  const lastPage = () => Math.max(pageNo(), ...pageLinks().map((el) => +el.textContent.trim()))
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  async function readList() {
    if (!/\/stall\/all/.test(location.pathname)) { say('Open the ALL tab of your horse list first, then press again.'); return }
    $('.list').disabled = true
    // always start from page 1
    const first = pageLinks().find((el) => el.textContent.trim() === '1' && el.tagName === 'A' && el.href && el.href !== location.href)
    const u = new URL(location.href); u.searchParams.set('page', '1')
    const goto = pageNo() !== 1 || first ? (first ? first.href : u.href) : null
    await store.set({ listRun: { horses: {}, seen: [], at: Date.now(), goto } })
    if (goto) { say('Going to page 1 of your list…'); location.href = goto; return }
    listStep()
  }
  let stepping = false
  async function listStep() {
    if (stepping) return
    stepping = true
    try {
      const { listRun: run } = await store.get('listRun')
      if (!run || run.seen.includes(location.href)) return
      if (run.goto && location.href !== run.goto) return // still on the way to page 1
      run.goto = null
      $('.list').disabled = true
      // wait for the horse cards to appear on this page
      let found = []
      for (let i = 0; i < 20; i++) { found = listLinks(); if (found.length) break; await sleep(500) }
      for (const h of found) run.horses[h.hrId] = h
      run.seen.push(location.href)
      const n = Object.keys(run.horses).length
      const next = nextLink()
      const href = next?.tagName === 'A' ? next.href : ''
      const more = next && !next.disabled && !/disabled/.test(next.className + (next.parentElement?.className || '')) &&
        !(href && run.seen.includes(href)) && run.seen.length < 60
      if (more) {
        run.at = Date.now()
        await store.set({ listRun: run })
        say(`Reading page ${pageNo()} of ${lastPage()}… ${n} horses so far`)
        await sleep(1500) // a calm pace, like turning the pages by hand
        if (href && !/^javascript:|#$/.test(href)) location.href = href
        else { next.click(); stepping = false; setTimeout(listStep, 2500) }
        return
      }
      const horses = Object.values(run.horses)
      const estate = (document.querySelector('h1')?.textContent || '').trim()
      await store.set({ stableList: { horses, estate, at: new Date().toISOString() } })
      await store.remove('listRun')
      say(`✓ Read ${horses.length} horses from ${run.seen.length} page${run.seen.length > 1 ? 's' : ''}. Open Stable check in the herd book.`)
      $('.list').disabled = false
    } finally { stepping = false }
  }
  // carry on reading after the game opens the next page
  async function resumeList() {
    const { listRun: run } = await store.get('listRun')
    if (!run) return
    if (Date.now() - run.at > 10 * 60 * 1000) { await store.remove('listRun'); return }
    if (!run.seen.includes(location.href)) listStep()
  }
  $('.list').addEventListener('click', readList)

  $('.go').addEventListener('click', send)
  let hiddenFor = null
  $('.x').addEventListener('click', () => { hiddenFor = horseId() || 'list'; box.style.display = 'none' })
  $('.auto').addEventListener('change', (e) => store.set({ auto: e.target.checked }))
  store.get('auto').then(({ auto }) => { $('.auto').checked = !!auto })
  let seen = null
  let wasList = false
  async function onPage() {
    const id = horseId()
    const onList = !id && listPage()
    $('.go').style.display = onList ? 'none' : ''
    $('.autol').style.display = onList ? 'none' : ''
    $('.list').style.display = onList ? '' : 'none'
    if (onList && !wasList) say('Read your whole horse list for Stable check.')
    wasList = onList
    if (onList) { box.style.display = hiddenFor === 'list' ? 'none' : ''; resumeList(); return }
    box.style.display = id && id !== hiddenFor ? '' : 'none'
    if (!id || id === seen) return
    seen = id
    say('Save this horse to your herd book.')
    const { auto } = await store.get('auto')
    // the page builds itself after it opens; give it a moment before reading
    if (auto) setTimeout(() => { if (horseId() === id) send() }, 2500)
    else refresh()
  }
  onPage()
  setInterval(onPage, 800)
})()
