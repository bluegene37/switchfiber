import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import apiClient from '../src/services/api.js'
import { WorkClockService } from '../src/services/workClocks.js'
import {
  computeLiveElapsedSeconds,
  // formatClockDuration,
  // Gene - Dec, 15, 2026: verify HH:MM:SS formatting via formatClockTimer after v2 merge
  formatClockTimer,
  formatClockTimestamp,
  groupWorkClocksByUser,
  indexWorkClocksByOrder,
  mergeWorkClockSessions,
  normalizeWorkClockEntityType
} from '../src/utils/workClocks.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')

describe('workClocks utility — formatting, elapsed calculation, and grouping by user', () => {
  it('normalizes entity types consistently', () => {
    assert.equal(normalizeWorkClockEntityType('JO'), 'JOB_ORDER')
    assert.equal(normalizeWorkClockEntityType('JobOrders'), 'JOB_ORDER')
    assert.equal(normalizeWorkClockEntityType('job-order'), 'JOB_ORDER')
    assert.equal(normalizeWorkClockEntityType('SO'), 'SERVICE_ORDER')
    assert.equal(normalizeWorkClockEntityType('ServiceOrders'), 'SERVICE_ORDER')
    assert.equal(normalizeWorkClockEntityType('service_order'), 'SERVICE_ORDER')
  })

  it('computes live elapsed seconds for RUNNING vs COMPLETED vs CANCELLED sessions and formats HH:MM:SS', () => {
    const nowMs = Date.parse('2026-12-14T10:30:45.000Z')
    assert.equal(
      computeLiveElapsedSeconds(
        { status: 'RUNNING', startedAtUtc: '2026-12-14T10:00:00.000Z', elapsedSeconds: 5 },
        nowMs
      ),
      1845
    )
    assert.equal(
      computeLiveElapsedSeconds({ status: 'COMPLETED', durationSeconds: 429 }, nowMs),
      429
    )
    assert.equal(
      computeLiveElapsedSeconds({ status: 'CANCELLED', durationSeconds: 0, elapsedSeconds: 99 }, nowMs),
      0
    )

    // assert.equal(formatClockDuration(0), '00:00:00')
    // assert.equal(formatClockDuration(5049), '01:24:09')
    // assert.equal(formatClockDuration(367384), '102:03:04')
    // Gene - Dec, 15, 2026: use formatClockTimer for HH:MM:SS assertions
    assert.equal(formatClockTimer(0), '00:00:00')
    assert.equal(formatClockTimer(5049), '01:24:09')
    assert.equal(formatClockTimer(367384), '102:03:04')
    assert.equal(formatClockTimestamp(null), '—')
    assert.notEqual(formatClockTimestamp('2026-12-14T10:00:00.000Z'), '—')
  })

  it('deduplicates active and history sessions via mergeWorkClockSessions preferring active items', () => {
    const merged = mergeWorkClockSessions(
      [
        { id: 27, sessionUid: 'uid-27', status: 'RUNNING', elapsedSeconds: 120 },
        { id: 28, sessionUid: 'uid-28', status: 'RUNNING', elapsedSeconds: 30 }
      ],
      [
        { id: 27, sessionUid: 'uid-27', status: 'RUNNING', elapsedSeconds: 100 },
        { id: 25, sessionUid: 'uid-25', status: 'COMPLETED', durationSeconds: 600 }
      ]
    )
    assert.equal(merged.length, 3)
    const s27 = merged.find((s) => s.sessionUid === 'uid-27')
    assert.equal(s27.elapsedSeconds, 120)
  })

  it('groups sessions by user, sorts RUNNING users first, aggregates duration, and supports status/search filters', () => {
    const nowMs = Date.parse('2026-12-14T10:10:00.000Z')
    const sessions = [
      {
        id: 1,
        sessionUid: 'u1-a',
        entityType: 'SERVICE_ORDER',
        entityId: 101,
        orderReference: 'ACC-101',
        customerName: 'Maria Cruz',
        userId: 10,
        userFullName: 'Carlos Tech',
        userEmail: 'carlos@switchfiber.ph',
        status: 'COMPLETED',
        startedAtUtc: '2026-12-14T08:00:00.000Z',
        stoppedAtUtc: '2026-12-14T08:15:00.000Z',
        durationSeconds: 900
      },
      {
        id: 2,
        sessionUid: 'u2-a',
        entityType: 'SERVICE_ORDER',
        entityId: 102,
        orderReference: 'ACC-102',
        customerName: 'Juan Santos',
        userId: 20,
        userFullName: 'Ana Installer',
        userEmail: 'ana@switchfiber.ph',
        status: 'RUNNING',
        startedAtUtc: '2026-12-14T10:00:00.000Z',
        stopNotes: ''
      },
      {
        id: 3,
        sessionUid: 'u2-b',
        entityType: 'SERVICE_ORDER',
        entityId: 103,
        orderReference: 'ACC-103',
        customerName: 'Pedro Reyes',
        userId: 20,
        userFullName: 'Ana Installer',
        userEmail: 'ana@switchfiber.ph',
        status: 'COMPLETED',
        startedAtUtc: '2026-12-14T09:00:00.000Z',
        stoppedAtUtc: '2026-12-14T09:05:00.000Z',
        durationSeconds: 300,
        stopNotes: 'Modem replaced'
      },
      {
        id: 4,
        sessionUid: 'u1-cancelled',
        entityType: 'SERVICE_ORDER',
        entityId: 104,
        userId: 10,
        userFullName: 'Carlos Tech',
        userEmail: 'carlos@switchfiber.ph',
        status: 'CANCELLED',
        startedAtUtc: '2026-12-14T07:00:00.000Z',
        durationSeconds: 0
      }
    ]

    const allGroups = groupWorkClocksByUser(sessions, { nowMs })
    assert.equal(allGroups.length, 2)
    // Ana has 1 running session -> sorts first
    assert.equal(allGroups[0].userFullName, 'Ana Installer')
    assert.equal(allGroups[0].runningCount, 1)
    assert.equal(allGroups[0].completedCount, 1)
    assert.equal(allGroups[0].totalSeconds, 900) // 600s running + 300s completed
    assert.equal(allGroups[0].sessions[0].status, 'RUNNING')

    assert.equal(allGroups[1].userFullName, 'Carlos Tech')
    assert.equal(allGroups[1].runningCount, 0)
    assert.equal(allGroups[1].completedCount, 1)
    assert.equal(allGroups[1].cancelledCount, 1)
    assert.equal(allGroups[1].totalSeconds, 900)

    const runningOnly = groupWorkClocksByUser(sessions, { nowMs, statusFilter: 'RUNNING' })
    assert.equal(runningOnly.length, 1)
    assert.equal(runningOnly[0].userId, 20)

    const stoppedAlias = groupWorkClocksByUser(sessions, { nowMs, statusFilter: 'STOPPED' })
    assert.equal(stoppedAlias.length, 2)
    assert.equal(stoppedAlias.reduce((sum, g) => sum + g.completedCount, 0), 2)

    const searchFiltered = groupWorkClocksByUser(sessions, { nowMs, search: 'Modem replaced' })
    assert.equal(searchFiltered.length, 1)
    assert.equal(searchFiltered[0].sessions[0].entityId, 103)

    const byOrder = indexWorkClocksByOrder(sessions, { nowMs })
    assert.equal(byOrder['102'].runningCount, 1)
    assert.deepEqual(byOrder['102'].activeUsers, ['Ana Installer'])
    assert.equal(byOrder['101'].completedCount, 1)
    assert.equal(byOrder['101'].totalSeconds, 900)
  })
})

describe('WorkClockService v2 API routes and view wiring', () => {
  const original = {}
  const calls = []

  beforeEach(() => {
    calls.length = 0
    original.get = apiClient.get
    original.post = apiClient.post
    apiClient.get = async (...args) => {
      calls.push(['get', ...args])
      return { ok: true }
    }
    apiClient.post = async (...args) => {
      calls.push(['post', ...args])
      return { ok: true }
    }
  })

  afterEach(() => {
    apiClient.get = original.get
    apiClient.post = original.post
  })

  it('calls exact /v2/WorkClocks, /v2/JobOrders/{id}/clocks, and /v2/ServiceOrders/{id}/clocks paths', async () => {
    await WorkClockService.getActive({ entityType: 'SO' })
    assert.equal(calls[0][1], '/v2/WorkClocks/active')
    assert.deepEqual(calls[0][2].params, { entityType: 'SERVICE_ORDER' })

    await WorkClockService.getHistory({ entityType: 'JO', fresh: true })
    assert.equal(calls[1][1], '/v2/WorkClocks/history')
    assert.equal(calls[1][2].params.entityType, 'JOB_ORDER')
    assert.equal(calls[1][2].params.fresh, true)

    await WorkClockService.getOrderClocks('JOB_ORDER', 42, { userId: 7 })
    assert.equal(calls[2][1], '/v2/JobOrders/42/clocks')

    await WorkClockService.startOrderClock('SERVICE_ORDER', 99, { startNotes: 'Go' })
    assert.equal(calls[3][1], '/v2/ServiceOrders/99/clocks/start')

    await WorkClockService.stopClockById(555, { stopNotes: 'Done' })
    assert.equal(calls[4][1], '/v2/WorkClocks/555/stop')

    const serviceSrc = read('src/services/workClocks.js')
    assert.doesNotMatch(serviceSrc, /\/work-clocks/i)
  })

  // Gene - Dec, 15, 2026: verify top WorkClockGroupPanel stays hidden in JO/SO list templates while View modal clock card remains active
  it('hides WorkClockGroupPanel in JobOrderList and ServiceOrderList while keeping View modal clock card active', () => {
    const joView = stripHtmlComments(read('src/views/JobOrderList.vue'))
    const soView = stripHtmlComments(read('src/views/ServiceOrderList.vue'))
    const panelSrc = read('src/components/WorkClockGroupPanel.vue')
    const tableSrc = read('src/components/DynamicApiTable.vue')

    // assert.ok(joView.includes('<WorkClockGroupPanel'))
    // assert.ok(joView.includes('entity-type="JOB_ORDER"'))
    // assert.ok(soView.includes('<WorkClockGroupPanel'))
    // assert.ok(soView.includes('entity-type="SERVICE_ORDER"'))
    assert.ok(!joView.includes('<WorkClockGroupPanel'))
    assert.ok(!soView.includes('<WorkClockGroupPanel'))
    assert.ok(panelSrc.includes('Stop Clock'))
    assert.ok(panelSrc.includes('groupWorkClocksByUser'))
    assert.ok(tableSrc.includes('sfa-tracker-view-work-clock-card'))
    assert.ok(tableSrc.includes('WorkClockService.getOrderClocks'))
  })
})
