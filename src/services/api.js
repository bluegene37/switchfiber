import axios from 'axios'
// Gene - Dec, 11, 2026: capture safe server/DB headers passively for Super-Admin diagnostics
import { recordObservedApiHeaders } from '../utils/serverDatabaseInfo.js'

/*
const apiClient = axios.create({
  baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV ? '/api' : 'https://103.249.198.50:8090/api'),
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  },
  // Allow up to 60 seconds for large unpaginated backend datasets, or customize via env
  timeout: Number(typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_TIMEOUT) || 60000,
})
*/
/*
// Gene - Oct 5, 2026: Updated production fallback API URL to use the new domain https://admin.switchfiber.ph/api
const apiClient = axios.create({
  baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV ? '/api' : 'https://admin.switchfiber.ph/api'),
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  },
  // Allow up to 60 seconds for large unpaginated backend datasets, or customize via env
  timeout: Number(typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_TIMEOUT) || 60000,
})
*/
// Gene - Dec, 7, 2026: use api.switchfiber.ph as production API fallback
const apiClient = axios.create({
  baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV ? '/api' : 'https://api.switchfiber.ph/api'),
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  },
  // Allow up to 60 seconds for large unpaginated backend datasets, or customize via env
  timeout: Number(typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_TIMEOUT) || 60000,
})

// The app and the API share one origin (Vite proxy in dev, nginx/Vercel
// rewrites in production), and over HTTP/1.1 a browser opens at most ~6
// connections per origin. A burst of slow API GETs can occupy every slot and
// starve the router's lazy view imports — sidebar clicks then appear dead
// until the API answers or times out. Aborting stale in-flight GETs when a
// navigation starts frees those sockets so route changes always go through.
// Requests that must survive navigation opt out with { cancelOnNavigate: false }.
const navCancellable = new Set()

export const abortPendingNavigationRequests = () => {
  navCancellable.forEach((controller) => controller.abort())
  navCancellable.clear()
}

const releaseNavController = (config) => {
  if (config?._navAbortController) {
    navCancellable.delete(config._navAbortController)
    delete config._navAbortController
  }
}

/*
// Request interceptor
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  if (token && typeof token === 'string' && token.trim()) {
    config.headers.Authorization = `Bearer ${token.trim()}`
  }
  // Only reads are cancellable — a mutation must never be killed mid-flight.
  // A caller-supplied signal is left alone.
  if ((config.method || 'get').toLowerCase() === 'get' && config.cancelOnNavigate !== false && !config.signal) {
    const controller = new AbortController()
    config.signal = controller.signal
    config._navAbortController = controller
    navCancellable.add(controller)
  }
  return config
}, (error) => {
  return Promise.reject(error)
})
*/
/*
// Gene - Sept 30, 2026: Transparently map /Payments routes to singular /Payment to match the live ASP.NET backend controller
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  if (token && typeof token === 'string' && token.trim()) {
    config.headers.Authorization = `Bearer ${token.trim()}`
  }
  // Gene - Nov 5, 2026: Backend migrated Payments controller to plural /Payments (singular /Payment returns 404). Preserved plural /Payments endpoint.
  // if (config.url && typeof config.url === 'string') {
  //   config.url = config.url.replace(/^(\/)?Payments([/?#]|$)/i, '$1Payment$2')
  // }
  // Only reads are cancellable — a mutation must never be killed mid-flight.
  // A caller-supplied signal is left alone.
  if ((config.method || 'get').toLowerCase() === 'get' && config.cancelOnNavigate !== false && !config.signal) {
    const controller = new AbortController()
    config.signal = controller.signal
    config._navAbortController = controller
    navCancellable.add(controller)
  }
  return config
}, (error) => {
  return Promise.reject(error)
})
*/
/*
// Gene - Oct 11, 2026: Automatically strip default application/json header when data is FormData so browser/axios sets multipart/form-data with proper boundary
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token') || sessionStorage.getItem('token')
  if (token && typeof token === 'string' && token.trim()) {
    config.headers.Authorization = `Bearer ${token.trim()}`
  }
  // Gene - Nov 5, 2026: Backend migrated Payments controller to plural /Payments (singular /Payment returns 404). Preserved plural /Payments endpoint.
  // if (config.url && typeof config.url === 'string') {
  //   config.url = config.url.replace(/^(\/)?Payments([/?#]|$)/i, '$1Payment$2')
  // }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (config.headers) {
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Content-Type')
      } else {
        delete config.headers['Content-Type']
        delete config.headers['content-type']
      }
    }
  }
  // Only reads are cancellable — a mutation must never be killed mid-flight.
  // A caller-supplied signal is left alone.
  if ((config.method || 'get').toLowerCase() === 'get' && config.cancelOnNavigate !== false && !config.signal) {
    const controller = new AbortController()
    config.signal = controller.signal
    config._navAbortController = controller
    navCancellable.add(controller)
  }
  return config
}, (error) => {
  return Promise.reject(error)
})
*/
/*
// Gene - Nov 5, 2026: Set multipart/form-data on FormData payloads to prevent Axios 1.x from falling back to application/x-www-form-urlencoded (415 error) or serializing to JSON
apiClient.interceptors.request.use((config) => {
  const token = (typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null) ||
    (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('token') : null)
  if (token && typeof token === 'string' && token.trim()) {
    config.headers.Authorization = `Bearer ${token.trim()}`
  }
  // Gene - Nov 5, 2026: Backend migrated Payments controller to plural /Payments (singular /Payment returns 404). Preserved plural /Payments endpoint.
  // if (config.url && typeof config.url === 'string') {
  //   config.url = config.url.replace(/^(\/)?Payments([/?#]|$)/i, '$1Payment$2')
  // }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (config.headers) {
      if (typeof config.headers.set === 'function') {
        config.headers.set('Content-Type', 'multipart/form-data')
      } else {
        config.headers['Content-Type'] = 'multipart/form-data'
      }
    }
  }
  // Only reads are cancellable — a mutation must never be killed mid-flight.
  // A caller-supplied signal is left alone.
  if ((config.method || 'get').toLowerCase() === 'get' && config.cancelOnNavigate !== false && !config.signal) {
    const controller = new AbortController()
    config.signal = controller.signal
    config._navAbortController = controller
    navCancellable.add(controller)
  }
  return config
}, (error) => {
  return Promise.reject(error)
})
*/
// Gene - Dec, 13, 2026: attach X-App-Source and X-Actor-Email on /api/v2 writes so audit logs record admin identity
export const readStoredActorEmail = () => {
  try {
    const raw =
      (typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null) ||
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('user') : null)
    if (!raw || raw === 'null' || raw === 'undefined') return ''
    const user = JSON.parse(raw)
    if (!user || typeof user !== 'object') return ''
    const email = user.email || user.userEmail || (String(user.username || '').includes('@') ? user.username : '')
    return String(email || '').trim()
  } catch {
    return ''
  }
}

export const buildV2AuditHeaders = (actorEmailOverride = '') => {
  const email = String(actorEmailOverride || readStoredActorEmail() || '').trim()
  return {
    'X-App-Source': 'ADMIN_PORTAL',
    ...(email ? { 'X-Actor-Email': email } : {})
  }
}

export const isV2WriteRequest = (config = {}) => {
  const method = String(config?.method || 'get').trim().toLowerCase()
  if (!['post', 'put', 'patch', 'delete'].includes(method)) return false
  const url = String(config?.url || '').trim()
  return /^\/?(?:api\/)?v2(\/|$)/i.test(url)
}

const setHeaderIfMissing = (headers, key, value) => {
  if (!headers || !value) return
  if (typeof headers.has === 'function' && typeof headers.set === 'function') {
    if (!headers.has(key)) headers.set(key, value)
    return
  }
  const lowerKey = key.toLowerCase()
  const exists = Object.keys(headers).some(k => k.toLowerCase() === lowerKey && String(headers[k] ?? '').trim() !== '')
  if (!exists) headers[key] = value
}

// // Gene - Nov 6, 2026: Delete Content-Type header on FormData payloads so browser XHR / fetch automatically sets multipart/form-data with the dynamic boundary delimiter (preventing 400 Missing content-type boundary error)
// apiClient.interceptors.request.use((config) => {
//   const token = (typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null) ||
//     (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('token') : null)
//   if (token && typeof token === 'string' && token.trim()) {
//     config.headers.Authorization = `Bearer ${token.trim()}`
//   }
//   if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
//     if (config.headers) {
//       if (typeof config.headers.delete === 'function') {
//         config.headers.delete('Content-Type')
//         config.headers.delete('content-type')
//       } else {
//         delete config.headers['Content-Type']
//         delete config.headers['content-type']
//       }
//     }
//   }
//   // Only reads are cancellable — a mutation must never be killed mid-flight.
//   // A caller-supplied signal is left alone.
//   if ((config.method || 'get').toLowerCase() === 'get' && config.cancelOnNavigate !== false && !config.signal) {
//     const controller = new AbortController()
//     config.signal = controller.signal
//     config._navAbortController = controller
//     navCancellable.add(controller)
//   }
//   return config
// }, (error) => {
//   return Promise.reject(error)
// })
// Gene - Dec, 13, 2026: inject v2 audit headers on /v2/ write calls alongside token, FormData, and nav-abort rules
apiClient.interceptors.request.use((config) => {
  const token = (typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null) ||
    (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('token') : null)
  if (token && typeof token === 'string' && token.trim()) {
    config.headers.Authorization = `Bearer ${token.trim()}`
  }
  if (isV2WriteRequest(config)) {
    if (!config.headers) config.headers = {}
    const auditHeaders = buildV2AuditHeaders()
    Object.entries(auditHeaders).forEach(([key, val]) => setHeaderIfMissing(config.headers, key, val))
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (config.headers) {
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Content-Type')
        config.headers.delete('content-type')
      } else {
        delete config.headers['Content-Type']
        delete config.headers['content-type']
      }
    }
  }
  // Only reads are cancellable — a mutation must never be killed mid-flight.
  // A caller-supplied signal is left alone.
  if ((config.method || 'get').toLowerCase() === 'get' && config.cancelOnNavigate !== false && !config.signal) {
    const controller = new AbortController()
    config.signal = controller.signal
    config._navAbortController = controller
    navCancellable.add(controller)
  }
  return config
}, (error) => {
  return Promise.reject(error)
})


// ASP.NET keys deserializer failures by JSON path (`$.accountNo`) rather than by
// property name. Strip the path syntax so the user sees the field, not the shape
// of the request body.
const cleanFieldName = (field) => String(field).replace(/^\$\./, '').trim() || String(field)

// A .NET deserializer failure arrives as one long sentence naming the request
// class, the JSON path, the line number and the byte offset. None of that helps
// the person filling in the form; it only buries the one fact that does.
const JSON_CONVERT_FAILURE = /The JSON value could not be converted to [^.]+\./i

const simplifyServerFieldError = (message) => {
  const text = String(message)
  if (!JSON_CONVERT_FAILURE.test(text)) return text
  return 'the value entered is not in the format the server expects.'
}

// Response interceptor
/*
apiClient.interceptors.response.use((response) => {
  releaseNavController(response.config)
  let data = response.data
  if (typeof data === 'string') {
    const trimmed = data.trim()
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        data = JSON.parse(trimmed)
      } catch (e) {
        // If parsing fails, retain original raw string
      }
    }
  }
  return data
}, (error) => {
*/
// Gene - Dec, 11, 2026: record safe server/DB diagnostic headers on responses
apiClient.interceptors.response.use((response) => {
  releaseNavController(response.config)
  try {
    recordObservedApiHeaders(response?.headers, response?.config)
  } catch {
    // Ignore diagnostic header parsing errors
  }
  let data = response.data
  if (typeof data === 'string') {
    const trimmed = data.trim()
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        data = JSON.parse(trimmed)
      } catch (e) {
        // If parsing fails, retain original raw string
      }
    }
  }
  return data
}, (error) => {
  releaseNavController(error.config)

  // A request aborted because the user navigated away is not a failure —
  // callers check `isCanceled` to skip error states and health reports.
  if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
    const canceledError = new Error('Request canceled by navigation.')
    canceledError.isCanceled = true
    return Promise.reject(canceledError)
  }

  console.error('API Error:', error.response?.status, error.message)

  if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
    const timeoutError = new Error('Network request timed out. Please check your internet connection or server status.')
    timeoutError.status = 408
    return Promise.reject(timeoutError)
  }
  
  if (error.response?.status === 401 && !error.config?.skipAuthRedirect) {
    console.warn('Unauthorized access - cleaning session and redirecting')
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    sessionStorage.removeItem('token')
    sessionStorage.removeItem('user')
    if (window.location.pathname !== '/login') {
      window.location.href = '/login'
    }
  }

  if (error.response?.status >= 500) {
    console.error('Telecom Server Error (5xx):', error.response?.status)
  }

  // Standardize error message payload
  // let errorMessage = error.response?.data?.message
  // Gene - Dec, 13, 2026: include RFC 7807 ProblemDetails detail when message is absent
  let errorMessage = error.response?.data?.message || error.response?.data?.detail
  // Kept alongside the flattened sentence so a form can mark and scroll to the
  // fields the server named, instead of only showing a banner the user has to
  // match against an 80-field dialog by hand.
  const fieldErrors = {}
  if (error.response?.data?.errors && typeof error.response.data.errors === 'object') {
    const fieldErrList = []
    Object.entries(error.response.data.errors).forEach(([field, msgs]) => {
      const msgStr = Array.isArray(msgs) ? msgs.join(', ') : String(msgs)
      const name = cleanFieldName(field)
      const simplified = simplifyServerFieldError(msgStr)
      fieldErrors[name] = simplified
      fieldErrList.push(`${name}: ${simplified}`)
    })
    if (fieldErrList.length > 0) {
      const detailed = fieldErrList.join(' | ')
      errorMessage = errorMessage ? `${errorMessage} - ${detailed}` : detailed
    }
  }
  if (!errorMessage) {
    // Several endpoints answer with a bare text body ("An error occurred while
    // creating the access level menu") or HTML error pages from IIS/ASP.NET.
    // Extract concise titles so the user sees the real cause instead of a generic axios message.
    const raw = error.response?.data
    if (typeof raw === 'string' && raw.trim()) {
      if (raw.trim().length <= 300 && !/<html/i.test(raw)) {
        errorMessage = raw.trim()
      } else if (/<html/i.test(raw) || /<title>/i.test(raw)) {
        const titleMatch = raw.match(/<title>\s*([\s\S]*?)\s*<\/title>/i)
        if (titleMatch && titleMatch[1]) {
          errorMessage = titleMatch[1].replace(/\s+/g, ' ').trim()
        }
      }
    }
  }
  /*
  if (!errorMessage) {
    if (!error.response && error.request) {
      errorMessage = 'Unable to connect to the API server. The backend may be offline or unreachable.'
    } else {
      errorMessage = error.response?.data?.title || error.message || 'An unexpected server error occurred.'
    }
  }
  */
  // Gene - Nov 6, 2026: Provide actionable guidance for Payments 400 Bad Request (unregistered subscriber account or invalid payload)
  if (!errorMessage) {
    if (!error.response && error.request) {
      errorMessage = 'Unable to connect to the API server. The backend may be offline or unreachable.'
    } else {
      errorMessage = error.response?.data?.title || error.message || 'An unexpected server error occurred.'
    }
  }
  if (error.response?.status === 400 && String(error.config?.url || '').includes('Payment')) {
    if (!errorMessage || errorMessage === 'Bad Request' || errorMessage === 'One or more validation errors occurred.') {
      errorMessage = 'Bad Request: The Account # must match an active subscriber account from Billing Details, and all required payment fields must be valid.'
    }
  }

  const customError = new Error(errorMessage)
  customError.status = error.response?.status || (error.code === 'ECONNABORTED' ? 408 : 0)
  customError.url = error.config?.url
  customError.baseURL = error.config?.baseURL
  customError.isNetworkError = !error.response
  if (Object.keys(fieldErrors).length > 0) customError.fieldErrors = fieldErrors
  // Gene - Dec, 13, 2026: keep raw ProblemDetails (title/detail/errors) so v2 forms can show 409 detail text
  const rawProblem = error.response?.data
  if (rawProblem && typeof rawProblem === 'object' && !Array.isArray(rawProblem)) {
    customError.problem = rawProblem
  }

  return Promise.reject(customError)
})

export default apiClient
