// Gene - Dec, 13, 2026: tests for app-wide v2 Status color design and active/inactive visibility rules
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  buildStatusTabStyle,
  getFallbackStatusBadgeClass,
  getStatusTabCountClass,
  isLightStatusColor
} from '../src/utils/statusColor.js'
import {
  buildStatusFilterTabs,
  mergeStatusOptionsWithData
} from '../src/utils/tableQuickStatus.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepo = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

test('getFallbackStatusBadgeClass maps semantic families and handles blanks', () => {
  assert.match(getFallbackStatusBadgeClass(''), /text-secondary/)
  assert.match(getFallbackStatusBadgeClass('Rescheduled'), /sfa-status-rescheduled/)
  assert.match(getFallbackStatusBadgeClass('Approved'), /text-success/)
  assert.match(getFallbackStatusBadgeClass('Inprogress'), /text-warning-emphasis/)
  assert.match(getFallbackStatusBadgeClass('Overdue'), /text-danger/)
  assert.match(getFallbackStatusBadgeClass('Cancelled'), /text-danger/)
  assert.match(getFallbackStatusBadgeClass('Scheduled'), /text-info/)
})

test('isLightStatusColor, buildStatusTabStyle, and getStatusTabCountClass compute contrast-safe tab styling', () => {
  assert.equal(isLightStatusColor('#FDE047'), true)
  assert.equal(isLightStatusColor('#1E3A8A'), false)
  assert.equal(isLightStatusColor(null), false)

  assert.equal(buildStatusTabStyle('#1E3A8A', false), null)
  const activeNavy = buildStatusTabStyle('#1E3A8A', true)
  assert.match(activeNavy.backgroundColor, /#1E3A8A/)
  assert.match(activeNavy.color, /#FFFFFF/)

  assert.match(getStatusTabCountClass('#1E3A8A', false), /text-secondary/)
  assert.match(getStatusTabCountClass('#FDE047', true), /text-dark/)
  assert.match(getStatusTabCountClass('#1E3A8A', true), /text-white/)
})

test('mergeStatusOptionsWithData excludes inactive tokens and skips JSON fallback when live type is empty', () => {
  const excluded = new Set(['qacolortest', 'legacy'])
  const merged = mergeStatusOptionsWithData(
    [{ label: 'Approved', value: 'Approved', color: '#F97316', hex: '#F97316' }],
    ['Approved', 'QA Color Test', 'Custom Active'],
    'APPLICATION',
    { skipFallback: true, excludedTokens: excluded }
  )
  assert.deepEqual(merged, [
    { label: 'Approved', value: 'Approved', color: '#F97316', hex: '#F97316' },
    { label: 'Custom Active', value: 'Custom Active' }
  ])

  const allDisabledLiveType = mergeStatusOptionsWithData([], [], 'APPLICATION', { skipFallback: true })
  assert.deepEqual(allDisabledLiveType, [])
})

test('buildStatusFilterTabs hides inactive vocabulary tokens and preserves color + swatch', () => {
  const excluded = new Set(['retiredstatus'])
  const tabs = buildStatusFilterTabs({
    allLabel: 'All Application',
    apiOptions: [
      { label: 'Approved', value: 'Approved', color: '#F97316', hex: '#F97316' },
      { label: 'Retired Status', value: 'Retired Status' }
    ],
    vocabulary: [
      { label: 'Retired Status', value: 'Retired Status' },
      { label: 'Submitted', value: 'Submitted' }
    ],
    excludedTokens: excluded
  })

  assert.deepEqual(tabs, [
    { id: 'all', label: 'All Application', value: '', icon: 'pi-list' },
    { id: 'approved', label: 'Approved', value: 'Approved', icon: '', swatch: '#F97316', color: '#F97316' },
    { id: 'submitted', label: 'Submitted', value: 'Submitted', icon: '' }
  ])
})

test('App-wide components and views wire StatusBadge, active/inactive guards, and custom row CSS', () => {
  const storeSrc = readRepo('src/stores/statuses.js')
  assert.ok(storeSrc.includes('getDisabledTokens'))
  assert.ok(storeSrc.includes('isStatusDisabled'))

  const tableSrc = readRepo('src/components/DynamicApiTable.vue')
  assert.ok(tableSrc.includes('<StatusBadge'))
  assert.ok(tableSrc.includes('getStatusBadgeClass'))
  assert.ok(tableSrc.includes('sfa-status-badge-custom'))
  assert.ok(tableSrc.includes(':show-inactive-tag="true"'))

  for (const rel of [
    'src/views/Dashboard.vue',
    'src/views/AccountingDashboard.vue',
    'src/components/ApplicationKycCard.vue'
  ]) {
    assert.ok(readRepo(rel).includes('<StatusBadge'), `${rel} must render StatusBadge`)
  }

  for (const rel of [
    'src/views/ApplicationList.vue',
    'src/views/JobOrderList.vue',
    'src/views/ServiceOrderList.vue'
  ]) {
    const src = readRepo(rel)
    assert.ok(src.includes('excludedTokens: statusStore.getDisabledTokens('), `${rel} must pass excludedTokens`)
    assert.ok(src.includes('buildStatusTabStyle('), `${rel} must apply buildStatusTabStyle`)
  }

  assert.ok(readRepo('src/components/StatusManager.vue').includes('getFallbackStatusBadgeClass'))
  assert.ok(readRepo('src/components/StatusColorField.vue').includes('getFallbackStatusBadgeClass'))
})
