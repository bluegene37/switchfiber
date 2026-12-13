import apiClient from './api.js'

/**
 * Generic CRUD calls shared by every table-driven page.
 *
 * DynamicApiTable (and anything else that works on an endpoint name rather
 * than a fixed entity) goes through here instead of calling the axios client
 * directly, so URL building and the request shape live in one place. Callers
 * pass the endpoint name ("JobOrders", "Users", "JobOrders/status-date") and
 * the payload or id; the auth header, error flattening and 401 handling stay
 * in api.js.
 */

/*
export const toPath = (endpoint) => {
  const trimmed = String(endpoint ?? '').trim().replace(/^\/+|\/+$/g, '')
  return `/${trimmed}`
}
*/
/*
// Gene - Sept 30, 2026: Normalize 'Payments' endpoint to singular '/Payment' matching the ASP.NET controller route
export const toPath = (endpoint) => {
  let trimmed = String(endpoint ?? '').trim().replace(/^\/+|\/+$/g, '')
  if (/^Payments([/?#]|$)/i.test(trimmed)) {
    trimmed = trimmed.replace(/^Payments([/?#]|$)/i, 'Payment$1')
  }
  return `/${trimmed}`
}
*/
// Gene - Nov 5, 2026: Backend migrated Payments controller to plural /Payments (singular /Payment returns 404). Retained plural /Payments endpoint.
export const toPath = (endpoint) => {
  const trimmed = String(endpoint ?? '').trim().replace(/^\/+|\/+$/g, '')
  return `/${trimmed}`
}

// Gene - Dec, 12, 2026: route read-only list queries for migrated tables through /v2
export const toV2Path = (endpoint) => {
  const trimmed = String(endpoint ?? '').trim().replace(/^\/+|\/+$/g, '')
  if (/^v2(\/|$)/i.test(trimmed)) return `/${trimmed}`
  return `/v2/${trimmed}`
}

/** GET /{endpoint}, optionally with a query string. */
export const list = (endpoint, params, config = {}) => {
  return apiClient.get(toPath(endpoint), { ...config, params })
}

/** GET /v2/{endpoint} for paginated read-only list endpoints. */
export const listV2 = (endpoint, params, config = {}) => {
  return apiClient.get(toV2Path(endpoint), { ...config, params })
}

/** GET /{endpoint}/{id} */
export const getById = (endpoint, id, config = {}) => {
  return apiClient.get(`${toPath(endpoint)}/${id}`, config)
}

// Gene - Dec, 12, 2026: read single record from /api/v2/{endpoint}/{id}
export const getByIdV2 = (endpoint, id, config = {}) => {
  return apiClient.get(`${toV2Path(endpoint)}/${id}`, config)
}

// /** POST /{endpoint} */
// export const create = (endpoint, payload, config = {}) => {
//   return apiClient.post(toPath(endpoint), payload, config)
// }
// Gene - Nov, 27, 2026: Strip manual Content-Type header when creating with FormData payload so Axios and browser XHR generate the dynamic multipart boundary delimiter
/** POST /{endpoint} */
export const create = (endpoint, payload, config = {}) => {
  if (typeof FormData !== 'undefined' && payload instanceof FormData) {
    const cleanHeaders = { ...(config && config.headers) }
    delete cleanHeaders['Content-Type']
    delete cleanHeaders['content-type']
    return apiClient.post(toPath(endpoint), payload, {
      ...config,
      headers: cleanHeaders
    })
  }
  return apiClient.post(toPath(endpoint), payload, config)
}

// /** PUT /{endpoint}/{id} */
// export const update = (endpoint, id, payload, config = {}) => {
//   return apiClient.put(`${toPath(endpoint)}/${id}`, payload, config)
// }
/*
// Gene - Nov 5, 2026: Explicitly pass multipart/form-data header when updating with FormData payload to prevent 415 Unsupported Media Type
export const update = (endpoint, id, payload, config = {}) => {
  if (typeof FormData !== 'undefined' && payload instanceof FormData) {
    return apiClient.put(`${toPath(endpoint)}/${id}`, payload, {
      ...config,
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(config && config.headers)
      }
    })
  }
  return apiClient.put(`${toPath(endpoint)}/${id}`, payload, config)
}
*/
// Gene - Nov 6, 2026: Strip manual Content-Type header when updating with FormData payload so Axios and browser XHR generate the dynamic boundary delimiter (preventing 400 Missing content-type boundary error)
export const update = (endpoint, id, payload, config = {}) => {
  if (typeof FormData !== 'undefined' && payload instanceof FormData) {
    const cleanHeaders = { ...(config && config.headers) }
    delete cleanHeaders['Content-Type']
    delete cleanHeaders['content-type']
    return apiClient.put(`${toPath(endpoint)}/${id}`, payload, {
      ...config,
      headers: cleanHeaders
    })
  }
  return apiClient.put(`${toPath(endpoint)}/${id}`, payload, config)
}

// Gene - Dec, 13, 2026: add v2 write helpers (POST/PATCH/PUT) stripping manual Content-Type on FormData
const sendWithFormDataHandling = (method, path, payload, config = {}) => {
  if (typeof FormData !== 'undefined' && payload instanceof FormData) {
    const cleanHeaders = { ...(config && config.headers) }
    delete cleanHeaders['Content-Type']
    delete cleanHeaders['content-type']
    return apiClient[method](path, payload, {
      ...config,
      headers: cleanHeaders
    })
  }
  return apiClient[method](path, payload, config)
}

/** POST /v2/{endpoint} */
export const createV2 = (endpoint, payload, config = {}) => {
  return sendWithFormDataHandling('post', toV2Path(endpoint), payload, config)
}

/** PATCH /v2/{endpoint}/{id} */
export const patchV2 = (endpoint, id, payload, config = {}) => {
  return sendWithFormDataHandling('patch', `${toV2Path(endpoint)}/${id}`, payload, config)
}

/** PUT /v2/{endpoint}/{id} */
export const updateV2 = (endpoint, id, payload, config = {}) => {
  return sendWithFormDataHandling('put', `${toV2Path(endpoint)}/${id}`, payload, config)
}

// /** DELETE /{endpoint}/{id} */
/** DELETE /{endpoint}/{id} */
export const remove = (endpoint, id, config = {}) => {
  return apiClient.delete(`${toPath(endpoint)}/${id}`, config)
}

/**
 * Send `verb` to `path`; if the server answers 404, retry once at `altPath`.
 *
 * Some ASP.NET routes are registered under a different casing than the one
 * the rest of the API uses (AccesslevelMenu vs AccessLevelMenu). A 404 from
 * the first spelling is a routing miss, not a missing record, so the second
 * spelling is tried before the error is surfaced.
 */
export const requestWithRouteFallback = async (verb, path, altPath, payload) => {
  const send = (target) => (payload === undefined
    ? apiClient[verb](toPath(target))
    : apiClient[verb](toPath(target), payload))
  try {
    return await send(path)
  } catch (err) {
    if (err.status !== 404) throw err
    return await send(altPath)
  }
}

// export const CrudService = { toPath, toV2Path, list, getById, create, update, remove, requestWithRouteFallback }
// export const CrudService = { toPath, toV2Path, list, listV2, getById, create, update, remove, requestWithRouteFallback }
// Gene - Dec, 12, 2026: expose getByIdV2 alongside listV2
// export const CrudService = { toPath, toV2Path, list, listV2, getById, getByIdV2, create, update, remove, requestWithRouteFallback }
// Gene - Dec, 13, 2026: export v2 write helpers on CrudService
export const CrudService = {
  toPath,
  toV2Path,
  list,
  listV2,
  getById,
  getByIdV2,
  create,
  createV2,
  update,
  patchV2,
  updateV2,
  remove,
  requestWithRouteFallback
}

export default CrudService
