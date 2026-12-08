// Google Drive backup with the narrow `drive.file` scope: the app can only see
// files it created itself, nothing else in her Drive.
//
// Needs an OAuth "Web application" client id at build time:
//   VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
// with the site's address listed under "Authorized JavaScript origins".

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const LATEST = 'Herd Book backup (latest).json'
const DAILY_PREFIX = 'Herd Book backup '
const KEEP_DAILY = 14

let token = null
let tokenExpires = 0
let client = null

export const driveConfigured = () => Boolean(CLIENT_ID)
export const driveReady = () => Boolean(token) && Date.now() < tokenExpires - 60000

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.onload = resolve
    s.onerror = () => reject(new Error('Could not load Google sign-in.'))
    document.head.appendChild(s)
  })
}

/** Must be called from a click (it may open Google's consent popup). */
export async function connectDrive({ silent = false } = {}) {
  if (!CLIENT_ID) throw new Error('Drive backup is not set up for this site yet.')
  await loadGis()
  return new Promise((resolve, reject) => {
    client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE,
      callback: (resp) => {
        if (resp.error) return reject(new Error(resp.error_description || resp.error))
        token = resp.access_token
        tokenExpires = Date.now() + (Number(resp.expires_in) || 3600) * 1000
        resolve(true)
      },
      error_callback: (e) => reject(new Error(e?.message || 'Google sign-in was closed.')),
    })
    client.requestAccessToken({ prompt: silent ? '' : 'consent' })
  })
}

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } })
  if (res.status === 401) { token = null; throw new Error('Drive sign-in expired — reconnect.') }
  if (!res.ok) throw new Error(`Drive error ${res.status}`)
  return res
}

async function findFiles(q) {
  const url = `https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc&q=${encodeURIComponent(q + ' and trashed=false')}`
  return (await (await api(url)).json()).files || []
}

async function upsert(name, body, existingId) {
  if (existingId) {
    await api(`https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body,
    })
    return existingId
  }
  const boundary = 'hb' + Math.random().toString(16).slice(2)
  const multipart = `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name, mimeType: 'application/json' })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
  const res = await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart,
  })
  return (await res.json()).id
}

/** Writes the rolling "latest" file plus one copy per day (last 14 kept). */
export async function backupToDrive(backupObj) {
  if (!driveReady()) throw new Error('Drive not connected')
  const body = JSON.stringify(backupObj)
  const day = backupObj.exportedAt.slice(0, 10)
  const [latest] = await findFiles(`name='${LATEST}'`)
  await upsert(LATEST, body, latest?.id)
  const [today] = await findFiles(`name='${DAILY_PREFIX}${day}.json'`)
  await upsert(`${DAILY_PREFIX}${day}.json`, body, today?.id)
  const dailies = (await findFiles(`name contains '${DAILY_PREFIX}20'`)).sort((a, b) => b.name.localeCompare(a.name))
  for (const old of dailies.slice(KEEP_DAILY)) {
    await api(`https://www.googleapis.com/drive/v3/files/${old.id}`, { method: 'DELETE' })
  }
}

export async function listDriveBackups() {
  return findFiles(`name contains 'Herd Book backup'`)
}

export async function readDriveBackup(id) {
  return (await api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).json()
}
