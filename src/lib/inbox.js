import { useEffect } from 'react'
import { db } from './db.js'

// Horses sent by the Herd Book extension wait in kv "gameInbox" until
// she reviews them on the Import page. The extension keeps its own copy until
// we say they are stored, so nothing is lost if the tab closes halfway.
export async function addToInbox(records) {
  await db.transaction('rw', db.kv, async () => {
    const cur = (await db.kv.get('gameInbox'))?.value || []
    const byId = new Map(cur.map((r) => [r.hrId, r]))
    for (const r of records) if (r?.hrId) byId.set(r.hrId, r) // newest capture wins
    await db.kv.put({ key: 'gameInbox', value: [...byId.values()] })
  })
}
export async function removeFromInbox(ids) {
  const cur = (await db.kv.get('gameInbox'))?.value || []
  const drop = new Set(ids)
  await db.kv.put({ key: 'gameInbox', value: cur.filter((r) => !drop.has(r.hrId)) })
}

export function useGameInbox() {
  useEffect(() => {
    const onMsg = async (e) => {
      if (e.source !== window || e.origin !== location.origin || e.data?.source !== 'herd-book-ext') return
      if (e.data.type === 'stable') {
        const sl = e.data.stableList
        if (sl && Array.isArray(sl.horses) && localStorage.getItem('hb-game-stable-at') !== sl.at) {
          localStorage.setItem('hb-game-stable', JSON.stringify(sl)); localStorage.setItem('hb-game-stable-at', sl.at)
          window.dispatchEvent(new Event('hb-game-stable'))
        }
        return
      }
      if (e.data.type !== 'horses') return
      const horses = (e.data.horses || []).filter((r) => r && r.hrId && r.name)
      if (!horses.length) return
      await addToInbox(horses)
      window.postMessage({ source: 'herd-book-app', type: 'stored', ids: horses.map((r) => r.hrId) }, location.origin)
    }
    window.addEventListener('message', onMsg)
    window.postMessage({ source: 'herd-book-app', type: 'hello' }, location.origin)
    return () => window.removeEventListener('message', onMsg)
  }, [])
}
