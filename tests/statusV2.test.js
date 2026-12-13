// Gene - Dec, 13, 2026: tests for v2 Status helpers (color, normalize, grouped flatten, lookup, payloads, errors)
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildStatusColorPatch,
  buildStatusCreatePayload,
  buildStatusLookupIndex,
  buildStatusQueryParams,
  buildStatusUpdatePayload,
  flattenStatusResponse,
  groupStatusesByType,
  lookupStatusInIndex,
  normalizeStatusDto,
  parseStatusApiError,
  summarizeStatusTypes,
  validateStatusCode
} from '../src/services/status.js'
import {
  buildStatusBadgeStyle,
  getReadableTextColor,
  resolveStatusColor,
  toPickerHex,
  validateStatusColor
} from '../src/utils/statusColor.js'

const grouped = {
  groupBy: 'type',
  totalCount: 3,
  groupCount: 2,
  groups: [
    {
      key: 'APPLICATION', count: 2, enabledCount: 1, disabledCount: 1,
      items: [
        { id: 1, code: 'APP_INPROG', type: 'APPLICATION', name: 'inprogress', description: 'In Progress', isEnabled: true, color: '#3B82F6', createdBy: '1', createdDate: null },
        { id: 2, code: 'APP_OLD', type: 'APPLICATION', name: 'Legacy', description: 'Legacy Step', isEnabled: false, color: null, createdBy: '1', createdDate: null }
      ]
    },
    {
      key: 'BILLING', count: 1, enabledCount: 1, disabledCount: 0,
      items: [{ id: 3, code: 'BILL_PAID', type: 'BILLING', name: 'Paid', description: 'Paid', isEnabled: true, color: 'emerald', createdBy: '1', createdDate: null }]
    }
  ]
}

test('flattenStatusResponse reads grouped, paged and array shapes', () => {
  assert.equal(flattenStatusResponse(grouped).length, 3)
  assert.equal(flattenStatusResponse({ items: [{ id: 9, name: 'x' }], totalCount: 1 }).length, 1)
  assert.equal(flattenStatusResponse([{ id: 1 }]).length, 1)
  assert.deepEqual(flattenStatusResponse({ groups: [{ key: 'A', count: 1 }] }), [])
})

test('normalizeStatusDto defaults isEnabled to true and maps legacy flags', () => {
  assert.equal(normalizeStatusDto({ id: '4', name: 'A' }).isEnabled, true)
  assert.equal(normalizeStatusDto({ id: 4, isEnable: false }).isEnabled, false)
  assert.equal(normalizeStatusDto({ id: 4, color: '  ' }).color, null)
  assert.equal(normalizeStatusDto({ id: '4' }).id, 4)
})

test('groupStatusesByType hides disabled statuses and carries color', () => {
  const rows = flattenStatusResponse(grouped)
  const g = groupStatusesByType(rows)
  assert.deepEqual(g.APPLICATION.map(o => o.value), ['inprogress'])
  assert.equal(g.APPLICATION[0].color, '#3B82F6')
  assert.equal(g.APPLICATION[0].hex, '#3B82F6')
})

test('lookup index finds by type + name, code or label and falls back across types', () => {
  const rows = flattenStatusResponse(grouped)
  const idx = buildStatusLookupIndex(rows)
  assert.equal(lookupStatusInIndex(idx, 'APPLICATION', 'In Progress').id, 1)
  assert.equal(lookupStatusInIndex(idx, 'APPLICATION', 'APP_OLD').id, 2)
  assert.equal(lookupStatusInIndex(idx, 'application', 'legacy').isEnabled, false)
  assert.equal(lookupStatusInIndex(idx, '', 'paid').id, 3)
  assert.equal(lookupStatusInIndex(idx, 'BILLING', 'nope'), null)
})

test('summarizeStatusTypes counts enabled and disabled per type', () => {
  const s = summarizeStatusTypes(flattenStatusResponse(grouped))
  assert.deepEqual(s[0], { key: 'APPLICATION', count: 2, enabledCount: 1, disabledCount: 1 })
})

test('buildStatusQueryParams joins types and drops blanks', () => {
  assert.deepEqual(
    buildStatusQueryParams({ groupBy: 'type', types: ['application', 'job order'], isEnabled: true, search: '' }),
    { groupBy: 'type', types: 'APPLICATION,JOB_ORDER', isEnabled: 'true' }
  )
})

test('create/update/patch payloads follow the v2 contract', () => {
  const create = buildStatusCreatePayload({ type: 'application', name: 'For Review', color: '', code: '' }, '7')
  assert.deepEqual(create, { type: 'APPLICATION', name: 'For Review', description: 'For Review', isEnabled: true, createdBy: '7' })
  const update = buildStatusUpdatePayload({ type: 'APPLICATION', name: 'X', color: '' })
  assert.equal(update.color, null)
  assert.deepEqual(buildStatusColorPatch(null), { color: '' })
  assert.deepEqual(buildStatusColorPatch(' #22C55E '), { color: '#22C55E' })
})

test('validateStatusCode mirrors server rules', () => {
  assert.equal(validateStatusCode(''), '')
  assert.equal(validateStatusCode('APP_OK.1-a'), '')
  assert.notEqual(validateStatusCode('123'), '')
  assert.notEqual(validateStatusCode('paged'), '')
  assert.notEqual(validateStatusCode('bad code'), '')
  assert.notEqual(validateStatusCode('x'.repeat(51)), '')
})

test('parseStatusApiError handles 400 errors map and 409 duplicate code', () => {
  const e400 = Object.assign(new Error('x'), { status: 400, problem: { title: 'One or more validation errors occurred.', errors: { Name: ['Name is required.'] } } })
  const p400 = parseStatusApiError(e400)
  assert.equal(p400.fieldErrors.name, 'Name is required.')
  const e409 = Object.assign(new Error('Conflict'), { status: 409, problem: { title: 'Conflict', detail: "Status code 'APP_X' already exists." } })
  const p409 = parseStatusApiError(e409)
  assert.equal(p409.isConflict, true)
  assert.match(p409.fieldErrors.code, /already exists/)
})

test('resolveStatusColor accepts hex, rgb, hsl and Tailwind tokens', () => {
  assert.deepEqual(resolveStatusColor('#22C55E').rgb, { r: 34, g: 197, b: 94, a: 1 })
  assert.equal(resolveStatusColor('#abc').rgb.r, 170)
  assert.ok(resolveStatusColor('rgba(10, 20, 30, 0.5)'))
  assert.ok(resolveStatusColor('hsl(142, 71%, 45%)'))
  assert.equal(resolveStatusColor('emerald').css, '#10B981')
  assert.ok(resolveStatusColor('red-700').rgb)
  assert.equal(resolveStatusColor(''), null)
  assert.equal(resolveStatusColor(null), null)
})

test('badge style picks readable text and is null without a color', () => {
  assert.equal(buildStatusBadgeStyle(null), null)
  assert.equal(buildStatusBadgeStyle(''), null)
  assert.match(buildStatusBadgeStyle('#FDE047').color, /#111827/)
  assert.match(buildStatusBadgeStyle('#1E3A8A').color, /#FFFFFF/)
  assert.equal(getReadableTextColor({ r: 255, g: 255, b: 255 }), '#111827')
  assert.equal(toPickerHex('emerald'), '#10B981')
  assert.equal(toPickerHex('???'), '#64748B')
})

test('validateStatusColor allows blank and rejects junk', () => {
  assert.equal(validateStatusColor(''), '')
  assert.equal(validateStatusColor('#22C55E'), '')
  assert.equal(validateStatusColor('red-500'), '')
  assert.notEqual(validateStatusColor('#22C55'), '')
  assert.notEqual(validateStatusColor('not a color!'), '')
})
