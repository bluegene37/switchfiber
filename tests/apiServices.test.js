import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SERVICE_CATEGORY_OPTIONS,
  formatConfigJsonPretty,
  getRuntimeKindLabel,
  getServiceHealthMeta,
  getServiceLiveStatusMeta,
  validateSafeConfigJsonText
} from '../src/utils/serviceMonitorHelpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const readRepo = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), 'utf8')

describe('serviceMonitorHelpers status badges & safe JSON validation', () => {
  test('status, health, and runtime helpers map known and fallback states', () => {
    assert.ok(SERVICE_CATEGORY_OPTIONS.some(o => o.value === 'IN_PROCESS_WORKER'))
    assert.equal(getServiceLiveStatusMeta('RUNNING').label, 'Running')
    assert.equal(getServiceLiveStatusMeta('PAUSED').label, 'Paused')
    assert.equal(getServiceLiveStatusMeta('NOT_INSTALLED').label, 'Not Installed')
    assert.equal(getServiceHealthMeta('HEALTHY').label, 'Healthy')
    assert.equal(getServiceHealthMeta('WARNING').label, 'Warning')
    assert.equal(getRuntimeKindLabel('IN_PROCESS'), 'In-Process Worker')
    assert.equal(getRuntimeKindLabel('WINDOWS_SERVICE'), 'Windows Service')
  })

  test('formatConfigJsonPretty formats objects/strings safely', () => {
    assert.equal(formatConfigJsonPretty({ a: 1 }), '{\n  "a": 1\n}')
    assert.equal(formatConfigJsonPretty('{"batchSize":200}'), '{\n  "batchSize": 200\n}')
    assert.equal(formatConfigJsonPretty(''), '')
  })

  test('validateSafeConfigJsonText accepts clean objects and blocks invalid JSON or secret keys', () => {
    const valid = validateSafeConfigJsonText('{"batchSize": 200, "dayExecution": 16}')
    assert.equal(valid.valid, true)
    assert.ok(valid.normalized.includes('"batchSize": 200'))

    assert.equal(validateSafeConfigJsonText('not-json').valid, false)
    assert.equal(validateSafeConfigJsonText('[1, 2, 3]').valid, false)

    for (const secretPayload of [
      '{"password": "123"}',
      '{"smtpPassword": "abc"}',
      '{"resendApiKey": "re_123"}',
      '{"DefaultConnection": "Server=..."}',
      '{"nested": {"clientSecret": "xyz"}}'
    ]) {
      const res = validateSafeConfigJsonText(secretPayload)
      assert.equal(res.valid, false, `Should reject secret payload: ${secretPayload}`)
    }
  })
})

describe('ManagedServicesService & ApiServices view wiring', () => {
  test('ManagedServicesService targets /v2/services endpoints with X-Settings-Token', () => {
    const svcSrc = readRepo('src/services/services.js')
    assert.ok(svcSrc.includes("'/v2/services'"))
    assert.ok(svcSrc.includes('/toggle'))
    assert.ok(svcSrc.includes('/action'))
    assert.ok(svcSrc.includes('/config'))
    assert.ok(svcSrc.includes('X-Settings-Token'))
  })

  test('ApiServices.vue wires live overview, sudo unlock, toggle, action, and config controls', () => {
    const viewSrc = readRepo('src/views/ApiServices.vue')
    assert.ok(viewSrc.includes('ManagedServicesService'))
    assert.ok(viewSrc.includes('SettingsService.unlock'))
    assert.ok(viewSrc.includes('ManagedServicesService.toggleService'))
    assert.ok(viewSrc.includes('ManagedServicesService.runAction'))
    assert.ok(viewSrc.includes('ManagedServicesService.updateConfig'))
    assert.ok(!viewSrc.includes('Under Provisioning'))
  })
})
