// Gene - Nov, 21, 2026: Unit & integration tests for Azure App Service server.js

import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'

// import { createAppServer, isCloudflareChallenge } from '../server.js'
// Gene - Nov, 29, 2026: Also import resolveServerProxyConfig to test staging proxy isolation
// import { createAppServer, isCloudflareChallenge, resolveServerProxyConfig } from '../server.js'
// Gene - Dec, 7, 2026: also import DEFAULT_BACKEND_BASE_URL to check the default API host
import { createAppServer, isCloudflareChallenge, resolveServerProxyConfig, DEFAULT_BACKEND_BASE_URL } from '../server.js'

describe('Azure App Service Server (server.js)', () => {
  let appServer
  let primaryMock
  let fallbackMock
  let baseUrl
  let appPort
  let tempDistDir
  let primaryRequests = []
  let fallbackRequests = []
  let primaryHandler = null
  let fallbackHandler = null

  before(async () => {
    tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'switchfiber-admin-dist-'))
    fs.mkdirSync(path.join(tempDistDir, 'assets'), { recursive: true })
    fs.writeFileSync(
      path.join(tempDistDir, 'index.html'),
      '<!doctype html><html><body><div id="app">SwitchFiber Admin SPA</div></body></html>',
      'utf8'
    )
    fs.writeFileSync(
      path.join(tempDistDir, 'assets', 'app.js'),
      'console.log("switchfiber-admin");',
      'utf8'
    )
    fs.writeFileSync(
      path.join(tempDistDir, 'openapi.json'),
      JSON.stringify({ openapi: '3.1.0', info: { title: 'Bundled Spec' } }),
      'utf8'
    )
    fs.writeFileSync(
      path.join(tempDistDir, 'web.config'),
      '<configuration><rewrite /></configuration>',
      'utf8'
    )

    primaryMock = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const record = {
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: Buffer.concat(chunks)
        }
        primaryRequests.push(record)
        if (primaryHandler) {
          primaryHandler(record, req, res)
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ source: 'primary', method: record.method, url: record.url }))
      })
    })

    fallbackMock = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const record = {
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: Buffer.concat(chunks)
        }
        fallbackRequests.push(record)
        if (fallbackHandler) {
          fallbackHandler(record, req, res)
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ source: 'fallback', method: record.method, url: record.url }))
      })
    })

    await new Promise((resolve) => primaryMock.listen(0, '127.0.0.1', resolve))
    await new Promise((resolve) => fallbackMock.listen(0, '127.0.0.1', resolve))

    const primaryUrl = `http://127.0.0.1:${primaryMock.address().port}`
    const fallbackUrl = `http://127.0.0.1:${fallbackMock.address().port}`

    appServer = createAppServer({
      distDir: tempDistDir,
      backendBaseUrl: primaryUrl,
      fallbackBackendUrl: fallbackUrl,
      upstreamTimeoutMs: 5000,
      maxBodyBytes: 1024 * 64
    })

    await new Promise((resolve) => appServer.listen(0, '127.0.0.1', resolve))
    appPort = appServer.address().port
    baseUrl = `http://127.0.0.1:${appPort}`
  })

  beforeEach(() => {
    primaryRequests = []
    fallbackRequests = []
    primaryHandler = null
    fallbackHandler = null
  })

  after(async () => {
    if (appServer) await new Promise((resolve) => appServer.close(resolve))
    if (primaryMock) await new Promise((resolve) => primaryMock.close(resolve))
    if (fallbackMock) await new Promise((resolve) => fallbackMock.close(resolve))
    if (tempDistDir) fs.rmSync(tempDistDir, { recursive: true, force: true })
  })

  it('serves GET and HEAD /healthz with 200 and no-store caching', async () => {
    const getRes = await fetch(`${baseUrl}/healthz`)
    const body = await getRes.text()
    assert.equal(getRes.status, 200)
    assert.match(getRes.headers.get('cache-control') || '', /no-store/i)
    assert.equal(body.trim(), 'healthy')

    const headRes = await fetch(`${baseUrl}/healthz`, { method: 'HEAD' })
    const headBody = await headRes.text()
    assert.equal(headRes.status, 200)
    assert.match(headRes.headers.get('cache-control') || '', /no-store/i)
    assert.equal(headBody, '')
  })

  it('serves index.html on / with security headers and no-store caching', async () => {
    const res = await fetch(`${baseUrl}/`)
    const html = await res.text()

    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type') || '', /text\/html/i)
    assert.match(res.headers.get('cache-control') || '', /no-store/i)
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('x-frame-options'), 'DENY')
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
    assert.equal(res.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()')
    assert.match(html, /SwitchFiber Admin SPA/)
  })

  it('serves SPA fallback on deep routes and never proxies /api-management or /api-services', async () => {
    const routes = ['/dashboard/main', '/api-management', '/api-management/services', '/api-services']
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`)
      const html = await res.text()
      assert.equal(res.status, 200, `Expected 200 for ${route}`)
      assert.match(res.headers.get('content-type') || '', /text\/html/i)
      assert.match(html, /SwitchFiber Admin SPA/)
    }
    assert.equal(primaryRequests.length, 0, 'SPA routes starting with /api- must not be proxied')
  })

  it('serves static /openapi.json locally while proxying /openapi/v1.json upstream', async () => {
    const staticRes = await fetch(`${baseUrl}/openapi.json`)
    const staticJson = await staticRes.json()
    assert.equal(staticRes.status, 200)
    assert.equal(staticJson.info.title, 'Bundled Spec')
    assert.equal(primaryRequests.length, 0)

    const liveRes = await fetch(`${baseUrl}/openapi/v1.json`)
    const liveJson = await liveRes.json()
    assert.equal(liveRes.status, 200)
    assert.equal(liveJson.source, 'primary')
    assert.equal(liveJson.url, '/openapi/v1.json')
    assert.equal(primaryRequests.length, 1)
  })

  it('serves /assets/app.js with immutable cache and returns 404 for missing /assets files', async () => {
    const assetRes = await fetch(`${baseUrl}/assets/app.js`)
    const assetBody = await assetRes.text()
    assert.equal(assetRes.status, 200)
    assert.match(assetRes.headers.get('content-type') || '', /application\/javascript/i)
    assert.match(assetRes.headers.get('cache-control') || '', /immutable/i)
    assert.match(assetBody, /switchfiber-admin/)

    const missingRes = await fetch(`${baseUrl}/assets/missing.js`)
    await missingRes.text()
    assert.equal(missingRes.status, 404)
  })

  it('blocks dotfiles, path traversal, and web.config with 404', async () => {
    const dotfileRes = await fetch(`${baseUrl}/.env`)
    await dotfileRes.text()
    assert.equal(dotfileRes.status, 404)

    const webConfigRes = await fetch(`${baseUrl}/web.config`)
    await webConfigRes.text()
    assert.equal(webConfigRes.status, 404)

    const webConfigUpperRes = await fetch(`${baseUrl}/WEB.CONFIG`)
    await webConfigUpperRes.text()
    assert.equal(webConfigUpperRes.status, 404)

    // Use raw http.get so client does not normalize /%2e%2e/ before sending
    const traversalStatus = await new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port: appPort, path: '/%2e%2e/package.json' }, (res) => {
          res.resume()
          resolve(res.statusCode)
        })
        .on('error', reject)
    })
    assert.equal(traversalStatus, 404)
  })

  it('proxies GET, POST, PUT, DELETE with query strings, Authorization header, multipart binary body, and binary response', async () => {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      const res = await fetch(`${baseUrl}/api/Plans?active=true&page=2`, {
        method,
        headers: {
          Authorization: 'Bearer test-jwt-token',
          'Content-Type': 'application/json'
        },
        body: method === 'GET' ? undefined : JSON.stringify({ name: 'Fiber 1500' })
      })
      const data = await res.json()
      assert.equal(res.status, 200)
      assert.equal(data.method, method)
      assert.equal(data.url, '/api/Plans?active=true&page=2')
    }

    assert.equal(primaryRequests.length, 4)
    assert.equal(primaryRequests[0].headers.authorization, 'Bearer test-jwt-token')
    assert.equal(primaryRequests[1].body.toString('utf8'), JSON.stringify({ name: 'Fiber 1500' }))

    // Binary multipart upload & binary image download pass-through
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff])
    const boundary = '----SwitchFiberBoundary123'
    const multipartPayload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="id.png"\r\nContent-Type: image/png\r\n\r\n`),
      pngSignature,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ])

    primaryHandler = (record, _req, res) => {
      assert.equal(record.headers['content-type'], `multipart/form-data; boundary=${boundary}`)
      assert.ok(Buffer.compare(record.body, multipartPayload) === 0, 'Binary multipart payload must pass intact')
      res.statusCode = 200
      res.setHeader('Content-Type', 'image/png')
      res.setHeader('Content-Disposition', 'inline; filename="id.png"')
      res.end(pngSignature)
    }

    const binRes = await fetch(`${baseUrl}/api/JobOrders/42/image`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer upload-token',
        'Content-Type': `multipart/form-data; boundary=${boundary}`
      },
      body: multipartPayload
    })
    const receivedBytes = Buffer.from(await binRes.arrayBuffer())
    assert.equal(binRes.status, 200)
    assert.equal(binRes.headers.get('content-type'), 'image/png')
    assert.equal(binRes.headers.get('content-disposition'), 'inline; filename="id.png"')
    assert.equal(Buffer.compare(receivedBytes, pngSignature), 0)
  })

  it('handles OPTIONS preflight on /api/Plans with 204 and Allow header', async () => {
    const res = await fetch(`${baseUrl}/api/Plans`, { method: 'OPTIONS' })
    await res.text()

    assert.equal(res.status, 204)
    assert.match(res.headers.get('allow') || '', /GET/)
    assert.match(res.headers.get('allow') || '', /DELETE/)
    assert.equal(primaryRequests.length, 0)
  })

  it('fails over to fallbackBackendUrl when primary returns a Cloudflare 403 challenge', async () => {
    assert.equal(isCloudflareChallenge(403, '<html><title>Just a moment...</title></html>', 'text/html'), true)
    assert.equal(isCloudflareChallenge(401, '{"error":"Unauthorized"}', 'application/json'), false)

    primaryHandler = (_record, _req, res) => {
      res.statusCode = 403
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end('<html><head><title>Just a moment...</title></head><body>challenges.cloudflare.com</body></html>')
    }

    fallbackHandler = (record, _req, res) => {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ ok: true, via: 'fallback', auth: record.headers.authorization }))
    }

    const res = await fetch(`${baseUrl}/api/Menus`, {
      headers: { Authorization: 'Bearer cf-bypass-token' }
    })
    const data = await res.json()

    assert.equal(res.status, 200)
    assert.equal(data.via, 'fallback')
    assert.equal(data.auth, 'Bearer cf-bypass-token')
    assert.equal(primaryRequests.length, 1)
    assert.equal(fallbackRequests.length, 1)
  })

  it('rejects oversized proxy bodies exceeding maxBodyBytes with 413 Payload Too Large', async () => {
    const oversized = JSON.stringify({ data: 'x'.repeat(70 * 1024) })
    const res = await fetch(`${baseUrl}/api/JobOrders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversized
    })
    const data = await res.json()

    assert.equal(res.status, 413)
    assert.equal(data.error, 'Payload Too Large')
    assert.equal(primaryRequests.length, 0)
  })

  // Gene - Dec, 12, 2026: verify proxy requests identity upstream, fast-gzips JSON responses, and streams chunks without buffering
  it('gzips large JSON responses for gzip clients while requesting identity upstream and preserves raw identity responses', async () => {
    const bigPayload = JSON.stringify({
      items: Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: `Subscriber Record ${i + 1}` }))
    })
    assert.ok(Buffer.byteLength(bigPayload) > 2048)

    primaryHandler = (_record, _req, res) => {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Content-Length', Buffer.byteLength(bigPayload))
      res.end(bigPayload)
    }

    const rawGet = (urlPath, acceptEncoding) =>
      new Promise((resolve, reject) => {
        const req = http.request(
          { host: '127.0.0.1', port: appPort, path: urlPath, method: 'GET', agent: false, headers: { 'Accept-Encoding': acceptEncoding } },
          (res) => {
            const chunks = []
            res.on('data', (c) => chunks.push(c))
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
          }
        )
        req.on('error', reject)
        req.end()
      })

    const gzipRes = await rawGet('/api/Invoice', 'gzip, deflate')
    assert.equal(gzipRes.status, 200)
    assert.equal(gzipRes.headers['content-encoding'], 'gzip')
    assert.match(gzipRes.headers.vary || '', /Accept-Encoding/i)
    assert.equal(zlib.gunzipSync(gzipRes.body).toString('utf8'), bigPayload)
    assert.equal(primaryRequests[0].headers['accept-encoding'], 'identity')

    const idRes = await rawGet('/api/Invoice', 'identity')
    assert.equal(idRes.status, 200)
    assert.equal(idRes.headers['content-encoding'], undefined)
    assert.equal(idRes.body.toString('utf8'), bigPayload)
    assert.equal(primaryRequests[1].headers['accept-encoding'], 'identity')
  })

  it('streams upstream response chunks incrementally without full-body buffering', async () => {
    let releaseSecondChunk
    const secondChunkGate = new Promise((resolve) => {
      releaseSecondChunk = resolve
    })

    primaryHandler = async (_record, _req, res) => {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.write('{"part":1')
      await secondChunkGate
      res.end(',"part":2}')
    }

    const streamed = await new Promise((resolve, reject) => {
      const chunks = []
      let released = false
      const req = http.request(
        { host: '127.0.0.1', port: appPort, path: '/api/StreamCheck', method: 'GET', agent: false, headers: { 'Accept-Encoding': 'identity' } },
        (res) => {
          res.on('data', (chunk) => {
            chunks.push(chunk)
            if (!released && Buffer.concat(chunks).toString('utf8').includes('"part":1')) {
              released = true
              releaseSecondChunk()
            }
          })
          res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }))
        }
      )
      req.setTimeout(3000, () => req.destroy(new Error('Streaming test timed out (proxy buffered chunk)')))
      req.on('error', reject)
      req.end()
    })

    assert.equal(streamed.status, 200)
    assert.deepEqual(JSON.parse(streamed.body), { part: 1, part: 2 })
  })

  it('skips gzip on binary image responses and 204 No Content responses', async () => {
    const fakePng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(2048, 0xab)])

    primaryHandler = (_record, _req, res) => {
      res.statusCode = 200
      res.setHeader('Content-Type', 'image/png')
      res.setHeader('Content-Length', fakePng.length)
      res.end(fakePng)
    }

    const binRes = await new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port: appPort, path: '/api/LCPNapLocations/1/GetReadingImage', method: 'GET', agent: false, headers: { 'Accept-Encoding': 'gzip' } },
        (res) => {
          const chunks = []
          res.on('data', (c) => chunks.push(c))
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
        }
      )
      req.on('error', reject)
      req.end()
    })

    assert.equal(binRes.status, 200)
    assert.equal(binRes.headers['content-encoding'], undefined)
    assert.equal(Buffer.compare(binRes.body, fakePng), 0)

    primaryHandler = (_record, _req, res) => {
      res.statusCode = 204
      res.end()
    }

    const noContentRes = await new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port: appPort, path: '/api/Users/999999', method: 'GET', agent: false, headers: { 'Accept-Encoding': 'gzip' } },
        (res) => {
          const chunks = []
          res.on('data', (c) => chunks.push(c))
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
        }
      )
      req.on('error', reject)
      req.end()
    })

    assert.equal(noContentRes.status, 204)
    assert.equal(noContentRes.headers['content-encoding'], undefined)
    assert.equal(noContentRes.body.length, 0)
  })
})

// Gene - Nov, 29, 2026: Staging isolation, fail-closed proxy safety, and SEO crawl-blocking tests
describe('Azure App Service Server - Staging & Environment Isolation (server.js)', () => {
  let tempDistDir
  let primaryMock
  let fallbackMock
  let primaryUrl
  let fallbackUrl
  let primaryRequests = []
  let fallbackRequests = []
  let primaryHandler = null
  const activeServers = []

  const startTestServer = async (options) => {
    const srv = createAppServer({ distDir: tempDistDir, ...options })
    activeServers.push(srv)
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${srv.address().port}`
  }

  before(async () => {
    tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'switchfiber-staging-dist-'))
    fs.writeFileSync(
      path.join(tempDistDir, 'index.html'),
      '<!doctype html><html><body><div id="app">SwitchFiber Staging SPA</div></body></html>',
      'utf8'
    )
    fs.writeFileSync(
      path.join(tempDistDir, 'openapi.json'),
      JSON.stringify({ openapi: '3.1.0', info: { title: 'Staging Bundled Spec' } }),
      'utf8'
    )

    primaryMock = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        // const record = { method: req.method, url: req.url, body: Buffer.concat(chunks) }
        // Gene - Dec, 12, 2026: record incoming request headers for conditional ETag checks
        const record = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) }
        primaryRequests.push(record)
        if (primaryHandler) {
          primaryHandler(record, req, res)
          return
        }
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ source: 'staging-api', url: record.url }))
      })
    })

    fallbackMock = http.createServer((req, res) => {
      fallbackRequests.push({ method: req.method, url: req.url })
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ source: 'should-never-hit-fallback' }))
    })

    await new Promise((resolve) => primaryMock.listen(0, '127.0.0.1', resolve))
    await new Promise((resolve) => fallbackMock.listen(0, '127.0.0.1', resolve))
    primaryUrl = `http://127.0.0.1:${primaryMock.address().port}`
    fallbackUrl = `http://127.0.0.1:${fallbackMock.address().port}`
  })

  beforeEach(() => {
    primaryRequests = []
    fallbackRequests = []
    primaryHandler = null
  })

  after(async () => {
    while (activeServers.length > 0) {
      const srv = activeServers.pop()
      await new Promise((resolve) => srv.close(resolve))
    }
    if (primaryMock) await new Promise((resolve) => primaryMock.close(resolve))
    if (fallbackMock) await new Promise((resolve) => fallbackMock.close(resolve))
    if (tempDistDir) fs.rmSync(tempDistDir, { recursive: true, force: true })
  })

  it('resolveServerProxyConfig omits production defaults in staging and honors explicit staging URLs', () => {
    const emptyStaging = resolveServerProxyConfig({}, 'staging')
    assert.deepEqual(emptyStaging, {
      appEnv: 'staging',
      isNonProduction: true,
      backendBaseUrl: '',
      fallbackBackendUrl: ''
    })

    const configuredStaging = resolveServerProxyConfig({
      APP_ENV: 'Staging',
      BACKEND_API_URL: 'https://staging-api.switchfiber.ph'
    })
    assert.deepEqual(configuredStaging, {
      appEnv: 'staging',
      isNonProduction: true,
      backendBaseUrl: 'https://staging-api.switchfiber.ph',
      fallbackBackendUrl: ''
    })

    const prodDefault = resolveServerProxyConfig({})
    assert.equal(prodDefault.appEnv, 'production')
    assert.equal(prodDefault.isNonProduction, false)
    assert.ok(prodDefault.backendBaseUrl.length > 0)
    assert.ok(prodDefault.fallbackBackendUrl.length > 0)
    // Gene - Dec, 7, 2026: check default production proxy target points to api.switchfiber.ph
    assert.equal(prodDefault.backendBaseUrl, DEFAULT_BACKEND_BASE_URL)
    if (!process.env.BACKEND_API_URL) {
      assert.equal(DEFAULT_BACKEND_BASE_URL, 'https://api.switchfiber.ph')
    }
  })

  it('staging without BACKEND_API_URL sets noindex, serves Disallow-all robots.txt, and fails closed with 503', async () => {
    const stagingUrl = await startTestServer({ appEnv: 'staging', env: {} })

    const healthRes = await fetch(`${stagingUrl}/healthz`)
    const healthBody = await healthRes.text()
    assert.equal(healthRes.status, 200)
    assert.equal(healthBody.trim(), 'healthy')
    assert.equal(healthRes.headers.get('x-app-env'), 'staging')
    assert.equal(healthRes.headers.get('x-robots-tag'), 'noindex, nofollow')

    const indexRes = await fetch(`${stagingUrl}/`)
    await indexRes.text()
    assert.equal(indexRes.status, 200)
    assert.equal(indexRes.headers.get('x-robots-tag'), 'noindex, nofollow')

    const robotsRes = await fetch(`${stagingUrl}/robots.txt`)
    const robotsBody = await robotsRes.text()
    assert.equal(robotsRes.status, 200)
    assert.match(robotsRes.headers.get('content-type') || '', /text\/plain/i)
    assert.match(robotsRes.headers.get('cache-control') || '', /no-store/i)
    assert.match(robotsBody, /User-agent:\s*\*/)
    assert.match(robotsBody, /Disallow:\s*\//)

    const apiRes = await fetch(`${stagingUrl}/api/Plans`)
    const apiBody = await apiRes.json()
    assert.equal(apiRes.status, 503)
    assert.equal(apiBody.error, 'Backend Not Configured')
    assert.equal(apiRes.headers.get('x-robots-tag'), 'noindex, nofollow')

    const openApiLiveRes = await fetch(`${stagingUrl}/openapi/v1.json`)
    const openApiLiveBody = await openApiLiveRes.json()
    assert.equal(openApiLiveRes.status, 503)
    assert.equal(openApiLiveBody.error, 'Backend Not Configured')

    const openApiBundledRes = await fetch(`${stagingUrl}/openapi.json`)
    const openApiBundledBody = await openApiBundledRes.json()
    assert.equal(openApiBundledRes.status, 200)
    assert.equal(openApiBundledBody.info.title, 'Staging Bundled Spec')
    assert.equal(primaryRequests.length, 0)
    assert.equal(fallbackRequests.length, 0)
  })

  it('staging with explicit backendBaseUrl proxies to staging and never falls back to production on 502 or CF 403', async () => {
    const stagingUrl = await startTestServer({
      appEnv: 'staging',
      backendBaseUrl: primaryUrl,
      env: {}
    })

    const okRes = await fetch(`${stagingUrl}/api/Plans`)
    const okJson = await okRes.json()
    assert.equal(okRes.status, 200)
    assert.equal(okJson.source, 'staging-api')
    assert.equal(primaryRequests.length, 1)
    assert.equal(fallbackRequests.length, 0)

    primaryHandler = (_record, _req, res) => {
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'staging upstream down' }))
    }
    const err502Res = await fetch(`${stagingUrl}/api/Plans`)
    const err502Json = await err502Res.json()
    assert.equal(err502Res.status, 502)
    assert.equal(err502Json.error, 'staging upstream down')
    assert.equal(fallbackRequests.length, 0)

    primaryHandler = (_record, _req, res) => {
      res.statusCode = 403
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end('<html><head><title>Just a moment...</title></head><body>challenges.cloudflare.com</body></html>')
    }
    const cf403Res = await fetch(`${stagingUrl}/api/Menus`)
    await cf403Res.text()
    assert.equal(cf403Res.status, 403)
    assert.equal(fallbackRequests.length, 0)
  })

  it('production server sets x-app-env: production and omits X-Robots-Tag and /robots.txt override', async () => {
    const prodUrl = await startTestServer({
      appEnv: 'production',
      backendBaseUrl: primaryUrl,
      fallbackBackendUrl: fallbackUrl
    })

    const healthRes = await fetch(`${prodUrl}/healthz`)
    await healthRes.text()
    assert.equal(healthRes.status, 200)
    assert.equal(healthRes.headers.get('x-app-env'), 'production')
    assert.equal(healthRes.headers.get('x-robots-tag'), null)

    const robotsRes = await fetch(`${prodUrl}/robots.txt`)
    const robotsBody = await robotsRes.text()
    assert.equal(robotsRes.status, 200)
    assert.match(robotsBody, /SwitchFiber Staging SPA/)
  })

  // Gene - Dec, 12, 2026: verify /api/v2 proxy requests preserve X-ReadApi-Source, X-Api-Version, and X-Elapsed-Ms headers
  it('forwards X-ReadApi-Source, X-Api-Version, and X-Elapsed-Ms headers for /api/v2 reads', async () => {
    primaryHandler = (_record, _req, res) => {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('X-ReadApi-Source', 'SwitchReadApi')
      res.setHeader('X-Api-Version', 'v2')
      res.setHeader('X-Elapsed-Ms', '14')
      res.end(JSON.stringify({ items: [{ id: 1 }], totalCount: 1, pageNumber: 1, pageSize: 50, totalPages: 1 }))
    }

    const stagingUrl = await startTestServer({
      appEnv: 'staging',
      backendBaseUrl: primaryUrl,
      env: {}
    })

    const res = await fetch(`${stagingUrl}/api/v2/Payments?pageNumber=1&pageSize=50&fresh=true`)
    const body = await res.json()
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('x-readapi-source'), 'SwitchReadApi')
    assert.equal(res.headers.get('x-api-version'), 'v2')
    assert.equal(res.headers.get('x-elapsed-ms'), '14')
    assert.equal(body.totalCount, 1)
    assert.equal(primaryRequests[0].url, '/api/v2/Payments?pageNumber=1&pageSize=50&fresh=true')
  })

  // Gene - Dec, 12, 2026: verify ETag, X-Total-Count, X-Cache-Status, and 304 Not Modified forwarding
  it('forwards ETag, X-Total-Count, X-Cache-Status, and 304 revalidation without forcing no-store', async () => {
    primaryHandler = (record, _req, res) => {
      if (record.headers['if-none-match'] === '"so-v1-etag-1"') {
        res.statusCode = 304
        res.setHeader('ETag', '"so-v1-etag-1"')
        res.end()
        return
      }
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('ETag', '"so-v1-etag-1"')
      res.setHeader('X-Total-Count', '17309')
      res.setHeader('X-Cache-Status', 'HIT')
      res.end(JSON.stringify({ items: [{ id: 1 }], totalCount: 17309 }))
    }

    const prodUrl = await startTestServer({
      appEnv: 'production',
      backendBaseUrl: primaryUrl,
      fallbackBackendUrl: fallbackUrl
    })

    const firstRes = await fetch(`${prodUrl}/api/v2/ServiceOrders?pageNumber=1&pageSize=50`)
    // Gene - Dec, 12, 2026: drain response bodies so keep-alive sockets close after assertions
    await firstRes.text()
    assert.equal(firstRes.status, 200)
    assert.equal(firstRes.headers.get('etag'), '"so-v1-etag-1"')
    assert.equal(firstRes.headers.get('x-total-count'), '17309')
    assert.equal(firstRes.headers.get('x-cache-status'), 'HIT')
    assert.equal(firstRes.headers.get('cache-control'), 'private, no-cache')

    const revalRes = await fetch(`${prodUrl}/api/ServiceOrders`, {
      headers: { 'If-None-Match': '"so-v1-etag-1"' }
    })
    await revalRes.text()
    assert.equal(revalRes.status, 304)
    assert.equal(revalRes.headers.get('etag'), '"so-v1-etag-1"')
    assert.equal(primaryRequests[1].headers['if-none-match'], '"so-v1-etag-1"')
  })

  // Gene - Dec, 13, 2026: verify server.js forwards PATCH, multipart boundary, and v2 audit/notification headers
  it('proxy forwards PATCH, multipart FormData boundary, X-Actor-Email, X-App-Source, Location, and X-Email-Notification', async () => {
    const received = []
    const upstream = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        received.push({
          method: req.method,
          url: req.url,
          headers: req.headers,
          body: Buffer.concat(chunks).toString('utf8')
        })
        res.statusCode = req.method === 'POST' ? 201 : 200
        if (req.method === 'POST') res.setHeader('Location', '/api/v2/ServiceOrders/999')
        res.setHeader('X-Email-Notification', 'sent')
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ id: 999 }))
      })
    })
    await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve))
    activeServers.push(upstream)
    const { port } = upstream.address()

    const proxyUrl = await startTestServer({
      appEnv: 'staging',
      backendBaseUrl: `http://127.0.0.1:${port}`
    })

    const form = new FormData()
    form.append('repairCategory', 'Transfer LCP / NAP / PORT')
    form.append('image1', new Blob(['png-bytes'], { type: 'image/png' }), 'test.png')

    const postRes = await fetch(`${proxyUrl}/api/v2/ServiceOrders`, {
      method: 'POST',
      headers: {
        'X-Actor-Email': 'bluegene37@gmail.com',
        'X-App-Source': 'ADMIN_PORTAL'
      },
      body: form
    })
    await postRes.text()
    assert.equal(postRes.status, 201)
    assert.equal(postRes.headers.get('location'), '/api/v2/ServiceOrders/999')
    assert.equal(postRes.headers.get('x-email-notification'), 'sent')
    assert.equal(received[0].headers['x-actor-email'], 'bluegene37@gmail.com')
    assert.equal(received[0].headers['x-app-source'], 'ADMIN_PORTAL')
    assert.match(received[0].headers['content-type'] || '', /^multipart\/form-data; boundary=/)
    assert.ok(received[0].body.includes('Transfer LCP / NAP / PORT'))

    const patchRes = await fetch(`${proxyUrl}/api/v2/ServiceOrders/999`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Actor-Email': 'bluegene37@gmail.com',
        'X-App-Source': 'ADMIN_PORTAL'
      },
      body: JSON.stringify({ supportRemarks: 'Updated', deleteImage1: true })
    })
    await patchRes.text()
    assert.equal(patchRes.status, 200)
    assert.equal(received[1].method, 'PATCH')
    assert.equal(received[1].headers['x-actor-email'], 'bluegene37@gmail.com')
    assert.equal(received[1].headers['x-app-source'], 'ADMIN_PORTAL')
  })
})
