import Dexie from 'dexie'

// Everything lives in this browser's IndexedDB. Backups (file + Google Drive)
// are the safety net; see backup.js.
export const db = new Dexie('herd-book')
db.version(1).stores({
  horses: 'id, hrId, name, breed, stable, sireId, damId, updatedAt',
  photos: 'horseId', // { horseId, dataUrl }
  kv: 'key', // settings, lists, studs, goals, meta
})

export const DEFAULT_SETTINGS = {
  stallCap: 250, gpTarget: 1000, coiWatch: 6.25, coiHigh: 12.5, oldAge: 25, ranch: null, playerName: 'Starspyro',
  lastBackupAt: null, lastDriveBackupAt: null, driveConnected: false,
}
export const DEFAULT_LISTS = {
  breeds: ['Quarter', 'Appaloosa', 'Norman Cob'], genders: ['Mare', 'Stallion'],
  statuses: ['Alive', 'Retired', 'Sold', 'Deceased'],
  bredBy: ['Bred By Me', 'Purchased', 'Bred Outside', 'No Correlation', 'Pedigree'],
  purposes: [], rolls: ['Roll Up', 'Roll Down', 'Neutral'],
  keptSold: ['Kept', 'Sold and Alive', 'Sold', 'Retired at Birth', 'Retired Later'],
  confoGrades: ['Very good', 'G+', 'Good', 'Average', 'Below average', 'Poor'],
  stables: ['In My Stable', 'Retired', 'Deceased', 'Sold', 'Pedigree Only', 'Outside stud', 'Vials in freezer'],
  healthGrades: ['Poor', 'Fair', 'Average', 'Good', 'Excellent'],
  shades: ['Sooty', 'Liver', 'Pangaré', 'Seal brown', 'Sooty + Seal brown'],
  markings: ['Peacock'],
  patternsSeen: ['Varnish Roan', 'Spotted Blanket', 'Snowcap Blanket', 'Leopard', 'Few Spot', 'Varnished Blanket', 'None'],
}

export async function getKv(key, fallback) {
  const row = await db.kv.get(key)
  return row ? row.value : fallback
}
export const setKv = (key, value) => db.kv.put({ key, value })

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(await getKv('settings', {})) }
}
export async function patchSettings(patch) {
  const s = await getSettings()
  await setKv('settings', { ...s, ...patch })
}

export const newId = () => Math.random().toString(16).slice(2, 8) + Date.now().toString(16).slice(-6)

export async function saveHorse(h) {
  const now = new Date().toISOString()
  await db.horses.put({ ...h, updatedAt: now, createdAt: h.createdAt || now })
  markDirty()
}

export async function deleteHorse(id) {
  await db.transaction('rw', db.horses, db.photos, async () => {
    // children keep the parent's name as text so the pedigree isn't lost
    const h = await db.horses.get(id)
    for (const k of await db.horses.where('sireId').equals(id).toArray()) await db.horses.put({ ...k, sireId: null, sireName: h?.name })
    for (const k of await db.horses.where('damId').equals(id).toArray()) await db.horses.put({ ...k, damId: null, damName: h?.name })
    await db.horses.delete(id)
    await db.photos.delete(id)
  })
  markDirty()
}

// ---- change notifications for auto-backup
const listeners = new Set()
export function onDirty(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export function markDirty() { for (const fn of listeners) fn() }
