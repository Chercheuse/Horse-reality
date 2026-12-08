import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_LISTS, DEFAULT_SETTINGS } from './lib/db.js'
import { deriveHerd } from './lib/model.js'

/** The whole herd with calculated fields, plus lists and settings. Live. */
export function useHerd() {
  const horses = useLiveQuery(() => db.horses.toArray(), [])
  const kv = useLiveQuery(() => db.kv.toArray(), [])
  return useMemo(() => {
    if (!horses || !kv) return { loading: true }
    const get = (k) => kv.find((r) => r.key === k)?.value
    const settings = { ...DEFAULT_SETTINGS, ...(get('settings') || {}) }
    const lists = { ...DEFAULT_LISTS, ...(get('lists') || {}) }
    const herd = deriveHerd(horses, settings)
    return { loading: false, horses, ...herd, settings, lists, studs: get('studs') || [], goals: get('goals') || [], inbox: get('gameInbox') || [] }
  }, [horses, kv])
}

export function usePhoto(id) {
  return useLiveQuery(() => (id ? db.photos.get(id).then((p) => p?.dataUrl || null) : null), [id])
}
