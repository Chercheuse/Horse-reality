import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_LISTS, DEFAULT_SETTINGS } from './lib/db.js'
import { deriveHerd } from './lib/model.js'

/** The whole herd with calculated fields, plus lists and settings. Live. */
export function useHerd() {
  const horses = useLiveQuery(() => db.horses.toArray(), [])
  const kv = useLiveQuery(() => db.kv.toArray(), [])
  const get = (k) => kv?.find((r) => r.key === k)?.value
  // the calculated herd only depends on the horses and the settings: a new game import waiting,
  // a goal or a stud edit does not recalculate every horse
  const settingsJson = JSON.stringify(get('settings') || {})
  const derived = useMemo(() => {
    if (!horses) return null
    const settings = { ...DEFAULT_SETTINGS, ...JSON.parse(settingsJson) }
    return { settings, herd: deriveHerd(horses, settings) }
  }, [horses, settingsJson])
  return useMemo(() => {
    if (!derived || !kv) return { loading: true }
    const lists = { ...DEFAULT_LISTS, ...(get('lists') || {}) }
    return { loading: false, horses, ...derived.herd, settings: derived.settings, lists, studs: get('studs') || [], goals: get('goals') || [], inbox: get('gameInbox') || [] }
  }, [derived, kv]) // eslint-disable-line react-hooks/exhaustive-deps
}

// ---- stored photos: one shared cache instead of a live database query per picture
const cache = new Map() // horseId -> dataUrl | null
const pending = new Map()
const subs = new Set()
let keysP = null // which horses have a stored photo at all, read once
const keys = () => (keysP ||= db.photos.toCollection().primaryKeys().then((k) => new Set(k)))
function changed(id) {
  if (id == null) cache.clear(); else cache.delete(id)
  pending.clear(); keysP = null
  for (const f of subs) f(id)
}
db.photos.hook('creating', function (pk, obj) { this.onsuccess = () => changed(obj.horseId) })
db.photos.hook('updating', function (mods, pk) { this.onsuccess = () => changed(pk) })
db.photos.hook('deleting', function (pk) { this.onsuccess = () => changed(pk) })
/** call after a bulk change that bypasses the hooks (clear on restore) */
export const photosChanged = () => changed(null)

function getPhoto(id) {
  if (cache.has(id)) return Promise.resolve(cache.get(id))
  if (!pending.has(id)) {
    pending.set(id, keys().then(async (k) => {
      const url = k.has(id) ? (await db.photos.get(id))?.dataUrl || null : null
      cache.set(id, url); pending.delete(id)
      return url
    }))
  }
  return pending.get(id)
}

export function usePhoto(id) {
  const [url, setUrl] = useState(() => (id && cache.has(id) ? cache.get(id) : undefined))
  useEffect(() => {
    if (!id) { setUrl(null); return }
    let live = true
    const load = () => getPhoto(id).then((u) => { if (live) setUrl(u) })
    if (cache.has(id)) setUrl(cache.get(id)); else load()
    const f = (cid) => { if (cid == null || cid === id) load() }
    subs.add(f)
    return () => { live = false; subs.delete(f) }
  }, [id])
  return url
}
