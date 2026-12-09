import { useCallback, useState } from 'react'

// Page choices (filters, picked horses, sorting) survive closing the tab:
// each one is kept in this browser's localStorage under "hb-ui:<page>.<name>".
export function useRemembered(key, init) {
  const k = `hb-ui:${key}`
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(k); if (s !== null) return JSON.parse(s) } catch { /* fall through */ }
    return typeof init === 'function' ? init() : init
  })
  const set = useCallback((nv) => setV((old) => {
    const val = typeof nv === 'function' ? nv(old) : nv
    try { localStorage.setItem(k, JSON.stringify(val)) } catch { /* storage full or blocked: keep it for this visit */ }
    return val
  }), [k])
  return [v, set]
}

// The address part (?h=…&breed=…) of each page, so opening a page again brings back its last view.
const VIEW = 'hb-view:'
export const viewKey = (path) => VIEW + path
export function savedView(path) { try { return localStorage.getItem(viewKey(path)) } catch { return null } }
export function saveView(path, search) { try { localStorage.setItem(viewKey(path), search) } catch { /* ignore */ } }
