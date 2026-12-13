// Gene - Dec, 13, 2026: pure location catalog, tree builder, search filter, and row matcher for City/Town -> Barangay navigation

const LOCATION_FILTER_ENDPOINTS = new Set([
  'applications',
  'application',
  'joborders',
  'joborder',
  'serviceorders',
  'serviceorder',
  'billingdetails',
  'billingdetail',
  'billing',
  'radiususer',
  'radiususers',
  'lcpnaplocations',
  'lcpnaplocation',
  'payments',
  'payment',
  'invoice',
  'invoices',
  'discounts',
  'discount'
])

const NOISE_LOCATION_TOKENS = new Set([
  'test',
  'test barangay',
  'all',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  '-',
  '--'
])

const normalizeEndpointToken = (endpoint) =>
  String(endpoint || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/^api\/v2\//i, '')
    .replace(/^v2\//i, '')
    .replace(/^api\//i, '')
    .replace(/[-_]/g, '')
    .toLowerCase()

/** Whether a table/view endpoint carries City/Town & Barangay columns and should show location filters. */
export const endpointSupportsLocationFilter = (endpoint) =>
  LOCATION_FILTER_ENDPOINTS.has(normalizeEndpointToken(endpoint))

export const normalizeExactLocation = (value) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()

export const normalizeLooseLocation = (value) =>
  normalizeExactLocation(value)
    .replace(/^(?:barangay|brgy\.?|bgy\.?|city of|municipality of)\s+/i, '')
    .replace(/\s*\(pob\.?(?:lacion)?\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()

export const isNoiseLocationValue = (value) => {
  const exact = normalizeExactLocation(value)
  if (!exact) return true
  if (NOISE_LOCATION_TOKENS.has(exact)) return true
  if (/^\d+$/.test(exact)) return true
  return false
}

const cleanDisplayText = (value) => String(value ?? '').trim().replace(/\s+/g, ' ')

/**
 * Build a sorted City/Town -> Barangay tree and ID index from `/api/Barangays` rows
 * plus optional extra data rows (e.g. LCP NAP sites).
 */
export const buildLocationTree = (barangayRows = [], extraRows = []) => {
  const cityMap = new Map()
  const looseToExactCity = new Map()
  const barangayById = new Map()

  const ensureCityNode = (rawCity) => {
    const displayCity = cleanDisplayText(rawCity)
    if (isNoiseLocationValue(displayCity)) return null
    const exactKey = normalizeExactLocation(displayCity)
    if (cityMap.has(exactKey)) return cityMap.get(exactKey)

    const looseKey = normalizeLooseLocation(displayCity)
    const existingKey = looseToExactCity.get(looseKey)
    if (existingKey && cityMap.has(existingKey)) {
      return cityMap.get(existingKey)
    }

    const node = {
      name: displayCity,
      key: exactKey,
      looseKey,
      barangays: [],
      _barangayExact: new Set(),
      _barangayLoose: new Set()
    }
    cityMap.set(exactKey, node)
    if (looseKey && !looseToExactCity.has(looseKey)) {
      looseToExactCity.set(looseKey, exactKey)
    }
    return node
  }

  const addBarangayToCity = (cityNode, rawBarangay, rawId = null) => {
    if (!cityNode) return
    const displayBrgy = cleanDisplayText(rawBarangay)
    if (isNoiseLocationValue(displayBrgy)) return

    const exactKey = normalizeExactLocation(displayBrgy)
    const looseKey = normalizeLooseLocation(displayBrgy)

    if (rawId !== null && rawId !== undefined && String(rawId).trim() !== '') {
      const idKey = String(rawId).trim()
      if (!barangayById.has(idKey)) {
        barangayById.set(idKey, {
          id: rawId,
          name: displayBrgy,
          city: cityNode.name
        })
      }
    }

    if (cityNode._barangayExact.has(exactKey) || (looseKey && cityNode._barangayLoose.has(looseKey))) {
      return
    }

    cityNode._barangayExact.add(exactKey)
    if (looseKey) cityNode._barangayLoose.add(looseKey)
    cityNode.barangays.push({
      id: rawId ?? null,
      name: displayBrgy,
      key: exactKey,
      city: cityNode.name
    })
  }

  const primaryList = Array.isArray(barangayRows) ? barangayRows : []
  for (const row of primaryList) {
    if (!row || typeof row !== 'object') continue
    const rawCity = row.city ?? row.City
    const rawBrgy = row.name ?? row.Name ?? row.barangay ?? row.Barangay
    const rawId = row.id ?? row.Id ?? null
    const cityNode = ensureCityNode(rawCity)
    if (cityNode) {
      addBarangayToCity(cityNode, rawBrgy, rawId)
    }
  }

  const extraList = Array.isArray(extraRows) ? extraRows : []
  for (const row of extraList) {
    if (!row || typeof row !== 'object') continue
    const rawCity = resolveRowLocationField(row, 'city')
    const rawBrgy = resolveRowLocationField(row, 'barangay')
    const cityNode = ensureCityNode(rawCity)
    if (cityNode) {
      addBarangayToCity(cityNode, rawBrgy, null)
    }
  }

  const cities = Array.from(cityMap.values())
    .map((node) => {
      const sortedBarangays = [...node.barangays].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
      )
      return {
        name: node.name,
        key: node.key,
        looseKey: node.looseKey,
        barangays: sortedBarangays,
        barangayCount: sortedBarangays.length
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))

  const finalCityMap = new Map()
  for (const c of cities) {
    finalCityMap.set(c.key, c)
  }

  const totalBarangays = cities.reduce((sum, c) => sum + c.barangayCount, 0)
  return {
    cities,
    cityMap: finalCityMap,
    looseToExactCity,
    barangayById,
    totalCities: cities.length,
    totalBarangays
  }
}

/** Return child barangays for a selected City/Town from the location tree. */
export const getBarangaysForCity = (tree, cityName) => {
  if (!tree || !cityName) return []
  const exactKey = normalizeExactLocation(cityName)
  if (!exactKey) return []
  const direct = tree.cityMap?.get(exactKey)
  if (direct) return direct.barangays || []

  const looseKey = normalizeLooseLocation(cityName)
  const mappedKey = tree.looseToExactCity?.get(looseKey)
  if (mappedKey && tree.cityMap?.has(mappedKey)) {
    return tree.cityMap.get(mappedKey).barangays || []
  }
  const fallback = (tree.cities || []).find(
    c => c.key === exactKey || (looseKey && c.looseKey === looseKey)
  )
  return fallback ? fallback.barangays || [] : []
}

/** Case-insensitive location field getter with nested `billingDetails` fallback. */
export const resolveRowLocationField = (row, field) => {
  if (!row || typeof row !== 'object' || !field) return ''
  const want = String(field).toLowerCase()
  const directKey = Object.keys(row).find(k => k.toLowerCase() === want)
  if (directKey && row[directKey] !== null && row[directKey] !== undefined) {
    const val = cleanDisplayText(row[directKey])
    if (val) return val
  }
  const nested = row.billingDetails || row.BillingDetails
  if (nested && typeof nested === 'object') {
    const nestedKey = Object.keys(nested).find(k => k.toLowerCase() === want)
    if (nestedKey && nested[nestedKey] !== null && nested[nestedKey] !== undefined) {
      return cleanDisplayText(nested[nestedKey])
    }
  }
  return ''
}

const stringsMatchLocation = (a, b) => {
  const exactA = normalizeExactLocation(a)
  const exactB = normalizeExactLocation(b)
  if (!exactA || !exactB) return false
  if (exactA === exactB) return true
  const looseA = normalizeLooseLocation(a)
  const looseB = normalizeLooseLocation(b)
  return Boolean(looseA && looseB && looseA === looseB)
}

/**
 * Match a data row against optional `{ city, barangay }` filters, handling
 * `"Brgy. "` / `"(Pob.)"` / `"City of "` variants and numeric Invoice barangay IDs.
 */
export const matchesLocationFilter = (
  row,
  { city = '', barangay = '' } = {},
  { barangayById = null } = {}
) => {
  const wantCity = cleanDisplayText(city)
  const wantBrgy = cleanDisplayText(barangay)
  if (!wantCity && !wantBrgy) return true
  if (!row || typeof row !== 'object') return false

  const rowCity = resolveRowLocationField(row, 'city')
  const rowBrgy = resolveRowLocationField(row, 'barangay')
  const idLookup = barangayById instanceof Map && rowBrgy && /^\d+$/.test(rowBrgy)
    ? barangayById.get(rowBrgy) || null
    : null

  if (wantCity) {
    const cityMatches = rowCity
      ? stringsMatchLocation(rowCity, wantCity)
      : Boolean(idLookup?.city && stringsMatchLocation(idLookup.city, wantCity))
    if (!cityMatches) return false
  }

  if (wantBrgy) {
    if (!rowBrgy) return false
    if (stringsMatchLocation(rowBrgy, wantBrgy)) return true
    if (idLookup?.name && stringsMatchLocation(idLookup.name, wantBrgy)) {
      if (wantCity && idLookup.city && !stringsMatchLocation(idLookup.city, wantCity)) {
        return false
      }
      return true
    }
    return false
  }

  return true
}

/**
 * Filter a location tree by search query. Matching a City shows all its child
 * barangays; matching child barangays keeps only the matching children under that City.
 */
export const filterLocationTree = (tree, query = '') => {
  const list = Array.isArray(tree?.cities) ? tree.cities : []
  const qExact = normalizeExactLocation(query)
  const qLoose = normalizeLooseLocation(query)
  if (!qExact) {
    return list.map(c => ({ ...c, expandedBySearch: false }))
  }

  const out = []
  for (const cityEntry of list) {
    const cityMatches =
      cityEntry.key.includes(qExact) ||
      (qLoose && cityEntry.looseKey.includes(qLoose))

    if (cityMatches) {
      out.push({
        ...cityEntry,
        expandedBySearch: true
      })
      continue
    }

    const matchingBarangays = (cityEntry.barangays || []).filter((b) => {
      const bExact = b.key || normalizeExactLocation(b.name)
      const bLoose = normalizeLooseLocation(b.name)
      return bExact.includes(qExact) || (qLoose && bLoose.includes(qLoose))
    })

    if (matchingBarangays.length > 0) {
      out.push({
        ...cityEntry,
        barangays: matchingBarangays,
        barangayCount: matchingBarangays.length,
        expandedBySearch: true
      })
    }
  }
  return out
}

/**
 * Build fallback `{ id: null, name, city }` rows from PSGC static JSON when
 * `/api/Barangays` is unreachable or empty.
 */
export const buildFallbackRowsFromPsgc = (
  cities = [],
  barangaysByCityCode = {},
  regionCode = '040000000'
) => {
  const cityList = Array.isArray(cities) ? cities : []
  const scopedCities = regionCode
    ? cityList.filter(c => c && c.regionCode === regionCode)
    : cityList

  const rows = []
  for (const city of scopedCities) {
    const code = city?.code
    const cityName = cleanDisplayText(city?.name)
    if (!code || !cityName) continue
    const brgys = Array.isArray(barangaysByCityCode?.[code]) ? barangaysByCityCode[code] : []
    for (const b of brgys) {
      const bName = cleanDisplayText(b?.name)
      if (!bName) continue
      rows.push({
        id: null,
        name: bName,
        city: cityName
      })
    }
  }
  return rows
}
