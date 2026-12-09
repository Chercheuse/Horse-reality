// The toolbar popup: how many horses wait, how to send one, and a way into Herd Book.
const HERD_BOOK = 'https://herd-book.tidysheet-books.workers.dev/import'
const store = chrome.storage.local
store.get(['queue', 'auto']).then(({ queue = {}, auto }) => {
  const n = Object.keys(queue).length
  document.getElementById('n').textContent = n
  document.getElementById('nt').textContent = n === 1 ? 'horse waiting for the herd book' : 'horses waiting for the herd book'
  document.getElementById('auto').checked = !!auto
})
document.getElementById('auto').addEventListener('change', (e) => store.set({ auto: e.target.checked }))
document.getElementById('open').addEventListener('click', (e) => { e.preventDefault(); chrome.tabs.create({ url: HERD_BOOK }) })
