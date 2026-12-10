// On Herd Book: hand the waiting horses to the app, clear them once it says
// it has stored them. Only talks to a page that says it is Herd Book.
(() => {
  if (!document.querySelector('meta[name="herd-book-app"]')) return
  const store = chrome.storage.local
  const post = (msg) => window.postMessage({ source: 'herd-book-ext', ...msg }, location.origin)

  async function offer() {
    const { queue = {} } = await store.get('queue')
    const horses = Object.values(queue)
    post({ type: 'horses', horses, version: chrome.runtime.getManifest().version })
    const { stableList } = await store.get('stableList')
    if (stableList) post({ type: 'stable', stableList })
  }
  window.addEventListener('message', async (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.source !== 'herd-book-app') return
    if (e.data.type === 'hello') offer()
    if (e.data.type === 'stored') {
      const { queue = {} } = await store.get('queue')
      for (const id of e.data.ids || []) delete queue[id]
      await store.set({ queue, queueCount: Object.keys(queue).length })
    }
  })
  chrome.storage.onChanged.addListener((ch) => { if (ch.queue || ch.stableList) offer() })
  offer()
})()
