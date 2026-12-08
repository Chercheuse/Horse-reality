// Four looks for the whole app. The choice lives in settings (so it travels with backups)
// and in localStorage, so the page opens in the right colours before the herd has loaded.
export const THEMES = [
  { id: 'lavender', name: 'Lavender', dark: false, note: 'Light · soft violet accent', page: '#f4f4f2', side: '#262629', card: '#ffffff', acc: '#9a8fc0' },
  { id: 'meadow', name: 'Sage', dark: false, note: 'Light · sage green accent', page: '#f4f4f2', side: '#262629', card: '#ffffff', acc: '#8aa68f' },
  { id: 'night', name: 'Dusk', dark: true, note: 'Dark · soft blue accent', page: '#18181a', side: '#1c1c1f', card: '#212124', acc: '#8ea6c8' },
  { id: 'ember', name: 'Mocha', dark: true, note: 'Dark · caramel accent', page: '#18181a', side: '#1c1c1f', card: '#212124', acc: '#c6a283' },
]
export function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0]
  const el = document.documentElement
  el.dataset.theme = t.id
  if (t.dark) el.dataset.dark = '1'; else delete el.dataset.dark
  try { localStorage.setItem('hb-theme', t.id) } catch { /* private mode */ }
}
// called once at start-up, before React draws anything
export function applySavedTheme() {
  try { applyTheme(localStorage.getItem('hb-theme')) } catch { /* ignore */ }
}

// her own banner: shrink to a sensible size so it stays light in the database and backups
export async function shrinkBanner(file, maxW = 1800) {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    const scale = Math.min(1, maxW / img.naturalWidth)
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.85)
  } finally { URL.revokeObjectURL(url) }
}
