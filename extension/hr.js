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
      #herdbook-sync button[disabled]{opacity:.6;cursor:wait}
      #herdbook-sync label{display:flex;gap:6px;align-items:center;margin-top:9px;font-weight:500;color:#ddd5ef;cursor:pointer}
      #herdbook-sync .hb-title{display:flex;align-items:center;gap:7px}#herdbook-sync .hb-title img{width:22px;height:22px;border-radius:6px}
      #herdbook-sync .x{position:absolute;top:6px;right:10px;cursor:pointer;color:#bbb0d6;font-size:15px}
    </style>
    <span class="x" title="Hide">×</span>
    <b class="hb-title"><img src="${chrome.runtime.getURL('icons/icon-48.png')}" alt="">Herd Book</b>
    <small class="msg">Save this horse to your herd book.</small>
    <button class="go">Send to Herd Book</button>
    <label><input type="checkbox" class="auto"> Save every horse I open</label>`
  document.documentElement.appendChild(box)
  const $ = (s) => box.querySelector(s)
  const say = (t) => { $('.msg').textContent = t }

  async function waiting() {
    const { queue = {} } = await store.get('queue')
    return Object.keys(queue).length
  }
  async function refresh() {
    const n = await waiting()
    if (n) say(`${n} horse${n > 1 ? 's' : ''} waiting — open Herd Book to review.`)
  }

  async function send() {
    $('.go').disabled = true
    say('Reading Info, Colour and Stats…')
    try {
      const rec = await window.__herdBookCapture()
      const { queue = {} } = await store.get('queue')
      queue[rec.hrId] = rec
      await store.set({ queue })
      const n = Object.keys(queue).length
      say(`✓ Saved ${rec.name}. ${n} waiting — open Herd Book to review.`)
    } catch (e) {
      say(`Could not read this page: ${e.message}`)
    } finally {
      $('.go').disabled = false
    }
  }

  $('.go').addEventListener('click', send)
  let hiddenFor = null
  $('.x').addEventListener('click', () => { hiddenFor = horseId(); box.style.display = 'none' })
  $('.auto').addEventListener('change', (e) => store.set({ auto: e.target.checked }))
  store.get('auto').then(({ auto }) => { $('.auto').checked = !!auto })
  let seen = null
  async function onPage() {
    const id = horseId()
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
