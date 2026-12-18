// Gene - Dec, 18, 2026: unit and wiring tests for clocked-in JO/SO status lock and force-override flow
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  ORDER_WORK_STATUS_FIELDS,
  PRIMARY_ORDER_WORK_STATUS_FIELD,
  DEFAULT_FORCE_STOP_CLOCK_NOTE,
  normalizeOrderFieldKey,
  resolveWorkClockOrderId,
  isOrderWorkStatusColumn,
  isPrimaryOrderWorkStatusColumn,
  getOrderWorkStatusColumns,
  shouldTreatClockFetchAsUnavailable,
  extractRunningSessionsForOrder,
  indexActiveWorkClocksByOrder,
  formatActiveClockSummary,
  formatClockedInUsersVerb,
  hasWorkStatusChanged,
  formatToolbarActiveClockTooltip
} from '../src/utils/workClockStatusGuard.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const readRepo = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')

describe('workClockStatusGuard - column matching & availability helpers', () => {
  test('identifies guarded JO/SO work status columns and leaves billing/non-order columns unlocked', () => {
    assert.deepEqual(ORDER_WORK_STATUS_FIELDS.JOB_ORDER, ['status', 'onsitestatus'])
    assert.deepEqual(ORDER_WORK_STATUS_FIELDS.SERVICE_ORDER, ['visitstatus', 'supportstatus'])
    assert.equal(PRIMARY_ORDER_WORK_STATUS_FIELD.JOB_ORDER, 'status')
    assert.equal(PRIMARY_ORDER_WORK_STATUS_FIELD.SERVICE_ORDER, 'visitstatus')
    assert.equal(normalizeOrderFieldKey('Onsite_Status'), 'onsitestatus')
    assert.equal(resolveWorkClockOrderId({ Id: 412 }), '412')
    assert.equal(resolveWorkClockOrderId(99), '99')
    assert.equal(resolveWorkClockOrderId(null), '')

    assert.equal(isOrderWorkStatusColumn('JobOrders', 'status'), true)
    assert.equal(isOrderWorkStatusColumn('JobOrders', 'onsiteStatus'), true)
    assert.equal(isOrderWorkStatusColumn('JobOrders', 'billingStatus'), false)
    assert.equal(isOrderWorkStatusColumn('JobOrders', 'remarks'), false)

    assert.equal(isOrderWorkStatusColumn('ServiceOrders', 'visitStatus'), true)
    assert.equal(isOrderWorkStatusColumn('ServiceOrders', 'support_status'), true)
    assert.equal(isOrderWorkStatusColumn('ServiceOrders', 'concern'), false)

    assert.equal(isOrderWorkStatusColumn('Applications', 'status'), false)
    assert.equal(isOrderWorkStatusColumn('Payments', 'status'), false)

    assert.equal(isPrimaryOrderWorkStatusColumn('JobOrders', 'status'), true)
    assert.equal(isPrimaryOrderWorkStatusColumn('JobOrders', 'onsiteStatus'), false)
    assert.equal(isPrimaryOrderWorkStatusColumn('ServiceOrders', 'visitStatus'), true)
    assert.equal(isPrimaryOrderWorkStatusColumn('ServiceOrders', 'supportStatus'), false)

    assert.deepEqual(
      getOrderWorkStatusColumns('JobOrders', ['id', 'status', 'onsiteStatus', 'billingStatus']),
      ['status', 'onsiteStatus']
    )
    assert.deepEqual(
      getOrderWorkStatusColumns('ServiceOrders', ['id', 'visitStatus', 'supportStatus', 'concern']),
      ['visitStatus', 'supportStatus']
    )
  })

  test('detects unavailable WorkClocks endpoints (404/405/501) on both err.status and err.response.status', () => {
    assert.equal(shouldTreatClockFetchAsUnavailable({ status: 404 }), true)
    assert.equal(shouldTreatClockFetchAsUnavailable({ status: 405 }), true)
    assert.equal(shouldTreatClockFetchAsUnavailable({ status: 501 }), true)
    assert.equal(shouldTreatClockFetchAsUnavailable({ response: { status: 404 } }), true)
    assert.equal(shouldTreatClockFetchAsUnavailable({ response: { status: 501 } }), true)

    assert.equal(shouldTreatClockFetchAsUnavailable({ status: 500 }), false)
    assert.equal(shouldTreatClockFetchAsUnavailable({ status: 0 }), false)
    assert.equal(shouldTreatClockFetchAsUnavailable(new Error('Network Error')), false)
  })
})

describe('workClockStatusGuard - session filtering, indexing & summaries', () => {
  test('extractRunningSessionsForOrder filters RUNNING only, deduplicates, and indexes by order', () => {
    const sessions = [
      {
        id: 11,
        sessionUid: 'uid-11',
        entityType: 'JOB_ORDER',
        entityId: 412,
        userId: 5,
        userFullName: 'Juan Cruz',
        status: 'RUNNING',
        startedAtUtc: '2026-12-18T10:00:00.000Z'
      },
      {
        id: 11,
        sessionUid: 'uid-11',
        entityType: 'JOB_ORDER',
        entityId: 412,
        userId: 5,
        userFullName: 'Juan Cruz',
        status: 'RUNNING',
        startedAtUtc: '2026-12-18T10:00:00.000Z'
      },
      {
        id: 12,
        sessionUid: 'uid-12',
        entityType: 'JOB_ORDER',
        entityId: 412,
        userId: 6,
        userFullName: 'Maria Santos',
        status: 'COMPLETED',
        startedAtUtc: '2026-12-18T09:00:00.000Z',
        stoppedAtUtc: '2026-12-18T09:30:00.000Z',
        durationSeconds: 1800
      },
      {
        id: 13,
        sessionUid: 'uid-13',
        entityType: 'JOB_ORDER',
        entityId: 413,
        userId: 7,
        userFullName: 'Pedro Reyes',
        status: 'CANCELLED',
        startedAtUtc: '2026-12-18T08:00:00.000Z'
      },
      {
        id: 14,
        sessionUid: 'uid-14',
        entityType: 'SERVICE_ORDER',
        entityId: 412,
        userId: 8,
        userFullName: 'Other SO Tech',
        status: 'RUNNING',
        startedAtUtc: '2026-12-18T10:05:00.000Z'
      }
    ]

    const jo412 = extractRunningSessionsForOrder(sessions, { entityType: 'JOB_ORDER', entityId: 412 })
    assert.equal(jo412.length, 1)
    assert.equal(jo412[0].userFullName, 'Juan Cruz')

    const indexed = indexActiveWorkClocksByOrder(sessions, 'JOB_ORDER', {
      nowMs: Date.parse('2026-12-18T10:15:00.000Z')
    })
    assert.deepEqual(Object.keys(indexed), ['412'])
    assert.equal(indexed['412'].runningCount, 1)
    assert.deepEqual(indexed['412'].activeUsers, ['Juan Cruz'])
  })

  test('formatActiveClockSummary formats 0, 1, 2, 4 users, hasActiveClock fallback, elapsed time, and tooltips', () => {
    const empty = formatActiveClockSummary(null)
    assert.equal(empty.isClockedIn, false)
    assert.equal(empty.runningCount, 0)
    assert.equal(empty.elapsedLabel, '00:00:00')
    assert.equal(empty.chipLabel, '')

    const nowMs = Date.parse('2026-12-18T10:30:45.000Z')

    const oneTech = formatActiveClockSummary(
      [
        {
          id: 1,
          entityType: 'JOB_ORDER',
          entityId: 10,
          userFullName: 'Juan Cruz',
          status: 'RUNNING',
          startedAtUtc: '2026-12-18T10:00:00.000Z'
        }
      ],
      { entityType: 'JOB_ORDER', nowMs }
    )
    assert.equal(oneTech.isClockedIn, true)
    assert.equal(oneTech.usersSummary, 'Juan Cruz')
    assert.equal(formatClockedInUsersVerb(oneTech), 'is')
    assert.equal(oneTech.elapsedSeconds, 1845)
    assert.equal(oneTech.elapsedLabel, '00:30:45')
    assert.equal(oneTech.chipLabel, 'Clocked in')
    assert.ok(oneTech.startedAtLabel.length > 0)
    assert.ok(oneTech.tooltip.includes('Juan Cruz'))
    assert.equal(oneTech.tooltip.includes('00:30:45 elapsed'), false)

    const withElapsedTip = formatActiveClockSummary(
      [
        {
          id: 1,
          entityType: 'JOB_ORDER',
          entityId: 10,
          userFullName: 'Juan Cruz',
          status: 'RUNNING',
          startedAtUtc: '2026-12-18T10:00:00.000Z'
        }
      ],
      { entityType: 'JOB_ORDER', nowMs, includeElapsedInTooltip: true }
    )
    assert.equal(withElapsedTip.tooltip.includes('00:30:45 elapsed'), true)

    const twoTechs = formatActiveClockSummary(
      [
        { id: 1, userFullName: 'Juan Cruz', status: 'RUNNING', startedAtUtc: '2026-12-18T10:00:00.000Z' },
        { id: 2, userFullName: 'Maria Santos', status: 'RUNNING', startedAtUtc: '2026-12-18T10:10:00.000Z' }
      ],
      { nowMs }
    )
    assert.equal(twoTechs.usersSummary, 'Maria Santos and Juan Cruz')
    assert.equal(twoTechs.chipLabel, '2 clocked in')
    assert.equal(formatClockedInUsersVerb(twoTechs), 'are')
    assert.equal(twoTechs.elapsedLabel, '00:30:45')

    const fourTechs = formatActiveClockSummary(
      [
        { id: 1, userFullName: 'Tech One', status: 'RUNNING', startedAtUtc: '2026-12-18T10:00:00.000Z' },
        { id: 2, userFullName: 'Tech Two', status: 'RUNNING', startedAtUtc: '2026-12-18T10:01:00.000Z' },
        { id: 3, userFullName: 'Tech Three', status: 'RUNNING', startedAtUtc: '2026-12-18T10:02:00.000Z' },
        { id: 4, userFullName: 'Tech Four', status: 'RUNNING', startedAtUtc: '2026-12-18T10:03:00.000Z' }
      ],
      { nowMs, maxNames: 2 }
    )
    assert.equal(fourTechs.usersSummary, 'Tech Four, Tech Three, +2 more')
    assert.equal(fourTechs.chipLabel, '4 clocked in')

    const flaggedFallback = formatActiveClockSummary({ hasActiveClock: true, activeSessions: [], sessions: [] })
    assert.equal(flaggedFallback.isClockedIn, true)
    assert.equal(flaggedFallback.runningCount, 1)
    assert.equal(flaggedFallback.usersSummary, 'A technician')
    assert.equal(flaggedFallback.chipLabel, 'Clocked in')
  })

  test('hasWorkStatusChanged detects transitions while ignoring casing/spacing equivalents', () => {
    const noChange = hasWorkStatusChanged({
      endpoint: 'JobOrders',
      before: { status: 'Inprogress', onsiteStatus: 'In Progress', billingStatus: 'Pending' },
      after: { status: 'In Progress', onsiteStatus: 'inprogress', billingStatus: 'Paid' },
      columns: ['status', 'onsiteStatus', 'billingStatus']
    })
    assert.equal(noChange.changed, false)
    assert.equal(noChange.fields.length, 0)

    const joChanged = hasWorkStatusChanged({
      endpoint: 'JobOrders',
      before: { status: 'Inprogress', onsiteStatus: 'In Progress' },
      after: { status: 'Completed', onsiteStatus: 'In Progress' },
      columns: ['status', 'onsiteStatus']
    })
    assert.equal(joChanged.changed, true)
    assert.equal(joChanged.fields.length, 1)
    assert.equal(joChanged.fields[0].from, 'Inprogress')
    assert.equal(joChanged.fields[0].to, 'Completed')

    const soChanged = hasWorkStatusChanged({
      endpoint: 'ServiceOrders',
      before: { VisitStatus: 'Scheduled', supportStatus: 'For Visit' },
      after: { VisitStatus: 'Done', supportStatus: 'For Visit' },
      columns: ['visitStatus', 'supportStatus']
    })
    assert.equal(soChanged.changed, true)
    assert.equal(soChanged.fields[0].col, 'VisitStatus')
    assert.equal(soChanged.fields[0].to, 'Done')
  })

  test('formatToolbarActiveClockTooltip summarizes clocked-in orders and truncates past maxItems', () => {
    const map = {
      10: { runningCount: 1, activeUsers: ['Juan Cruz'], sessions: [] },
      20: { runningCount: 1, activeUsers: ['Maria Santos'], sessions: [] },
      30: { runningCount: 1, activeUsers: ['Ana Lim'], sessions: [] }
    }
    const tip = formatToolbarActiveClockTooltip(map, 'JOB_ORDER', 2)
    assert.equal(tip, 'Active clocks: JO #10 (Juan Cruz), JO #20 (Maria Santos), +1 more. Click to open Stop Clock.')
    assert.ok(DEFAULT_FORCE_STOP_CLOCK_NOTE.length > 0)
  })
})

describe('DynamicApiTable & WorkClockForceStatusDialog wiring', () => {
  test('wires work clock lock indicators, force-unlock modal, and keeps list StopClock panels hidden', () => {
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')
    const forceDialogSrc = readRepo('src/components/WorkClockForceStatusDialog.vue')
    const joViewSrc = stripHtmlComments(readRepo('src/views/JobOrderList.vue'))
    const soViewSrc = stripHtmlComments(readRepo('src/views/ServiceOrderList.vue'))

    assert.ok(tableSrc.includes('useActiveWorkClocks'))
    assert.ok(tableSrc.includes('<WorkClockForceStatusDialog'))
    assert.ok(tableSrc.includes('sfa-work-clock-row-active'))
    assert.ok(tableSrc.includes('sfa-work-clock-chip'))
    assert.ok(tableSrc.includes('sfa-work-clock-toolbar-pill'))
    assert.ok(tableSrc.includes('sfa-tracker-edit-work-clock-banner'))
    assert.ok(tableSrc.includes('sfa-tracker-quick-status-clock-lock'))
    assert.ok(tableSrc.includes('sfa-tracker-row-stop-clock-active'))
    assert.ok(tableSrc.includes('isFieldClockLockedInEdit'))
    assert.ok(tableSrc.includes('fetchOrderClockSummary'))
    assert.ok(tableSrc.includes('syncOrderClockSummary'))

    assert.ok(forceDialogSrc.includes('work-clock-force-ack-checkbox'))
    assert.ok(forceDialogSrc.includes('work-clock-force-stop-checkbox'))
    assert.ok(forceDialogSrc.includes('sfa-tracker-dialog-work-clock-force-status'))

    assert.ok(!joViewSrc.includes('<WorkClockGroupPanel'))
    assert.ok(!soViewSrc.includes('<WorkClockGroupPanel'))
  })
})
