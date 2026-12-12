// Gene - Dec, 12, 2026: coalesce query-string updates across list views and DynamicApiTable without dropping keys
const pendingPatches = new WeakMap()

/**
 * Merge `patch` onto the current route's query on the next microtask using `router.replace`.
 * Passing `undefined`, `null`, or `''` removes the key.
 */
export function patchRouteQuery(router, patch = {}, expectedPath = '') {
  if (!router?.replace || !patch || typeof patch !== 'object') return

  const targetPath = expectedPath || router.currentRoute?.value?.path || ''
  let state = pendingPatches.get(router)
  if (!state) {
    state = { path: targetPath, patch: {}, scheduled: false }
    pendingPatches.set(router, state)
  }

  if (state.path !== targetPath) {
    state.path = targetPath
    state.patch = {}
  }

  Object.assign(state.patch, patch)
  if (state.scheduled) return
  state.scheduled = true

  Promise.resolve().then(() => {
    state.scheduled = false
    const mergedPatch = state.patch
    const pathAtSchedule = state.path
    state.patch = {}

    const currentRoute = router.currentRoute?.value
    if (!currentRoute) return
    if (pathAtSchedule && currentRoute.path !== pathAtSchedule) return

    const currentQuery = currentRoute.query || {}
    const nextQuery = { ...currentQuery }
    let changed = false

    for (const [key, rawVal] of Object.entries(mergedPatch)) {
      if (rawVal === undefined || rawVal === null || String(rawVal) === '') {
        if (key in nextQuery) {
          delete nextQuery[key]
          changed = true
        }
      } else {
        const nextStr = String(rawVal)
        if (currentQuery[key] !== nextStr) {
          nextQuery[key] = nextStr
          changed = true
        }
      }
    }

    if (changed) {
      router.replace({ path: currentRoute.path, query: nextQuery }).catch(() => {})
    }
  })
}

/**
 * Parse a `YYYY-MM-DD` string into a local-midnight Date object.
 */
export function parseLocalYmd(value) {
  const m = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const d = new Date(year, month - 1, day, 0, 0, 0, 0)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null
  }
  return d
}
