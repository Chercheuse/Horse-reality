import { photosChanged } from '../useHerd.js'
import { db, getKv, setKv, getSettings, patchSettings, DEFAULT_LISTS, newId } from './db.js'

// One format for everything: the sheet migration, file backups and Drive backups.
export async function buildBackup() {
  const [horses, photos, kv] = await Promise.all([db.horses.toArray(), db.photos.toArray(), db.kv.toArray()])
  const get = (k) => kv.find((r) => r.key === k)?.value
  return {
    app: 'herd-book', version: 1, exportedAt: new Date().toISOString(),
    horses, photos, lists: get('lists') || DEFAULT_LISTS, settings: get('settings') || {},
    studs: get('studs') || [], goals: get('goals') || [], goalEntries: get('goalEntries') || [],
  }
}

export function validateBackup(b) {
  if (!b || b.app !== 'herd-book' || !Array.isArray(b.horses)) throw new Error('Not a Herd Book backup file.')
  return { horses: b.horses.length, photos: (b.photos || []).length, exportedAt: b.exportedAt }
}

/** Replaces everything in this browser with the backup. */
export async function restoreBackup(b) {
  validateBackup(b)
  const keepDrive = await getSettings() // don't lose the Drive link on restore
  await db.transaction('rw', db.horses, db.photos, db.kv, async () => {
    await db.horses.clear(); await db.photos.clear(); await db.kv.clear()
    await db.horses.bulkAdd(b.horses)
    if (b.photos?.length) await db.photos.bulkAdd(b.photos)
    await setKv('lists', { ...DEFAULT_LISTS, ...(b.lists || {}) })
    await setKv('settings', { ...(b.settings || {}), driveConnected: keepDrive.driveConnected, lastDriveBackupAt: keepDrive.lastDriveBackupAt })
    await setKv('studs', (b.studs || []).map((x) => ({ id: x.id || newId(), ...x })))
    await setKv('goals', (b.goals || []).map((g) => ({ id: g.id || newId(), ...g })))
    await setKv('goalEntries', b.goalEntries || [])
  })
  photosChanged()
}

export async function downloadBackup() {
  const b = await buildBackup()
  const blob = new Blob([JSON.stringify(b)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `herd-book-backup-${b.exportedAt.slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  await patchSettings({ lastBackupAt: b.exportedAt })
}

export async function readBackupFile(file) {
  return JSON.parse(await file.text())
}

/** Ask the browser not to evict our data under storage pressure. */
export async function askPersistentStorage() {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

export { getKv }
