// Gene - Dec, 13, 2026: tests for app-wide v2 Status color design and active/inactive visibility rules
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// import {
//   buildStatusTabStyle,
//   getFallbackStatusBadgeClass,
//   getStatusTabCountClass,
//   isLightStatusColor
// } from '../src/utils/statusColor.js'
// Gene - Dec, 13, 2026: also test fontColor, isBold, chunk packing, and store hydration
import { createPinia, setActivePinia } from 'pinia'
import {
  buildStatusBadgeStyle,
  buildStatusTabStyle,
  getFallbackStatusBadgeClass,
  getStatusTabCountClass,
  hasCustomStatusBackground,
  isLightStatusColor,
  normalizeIsBold,
  packStatusTextStyleChunks,
  parseStatusTextStyles
} from '../src/utils/statusColor.js'
import apiClient from '../src/services/api.js'
import { useAppConfigStore } from '../src/stores/appConfig.js'
import { useStatusStore } from '../src/stores/statuses.js'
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

test('buildStatusBadgeStyle and buildStatusTabStyle apply fontColor and isBold with and without background color', () => {
  assert.equal(buildStatusBadgeStyle(null, { fontColor: '', isBold: null }), null)
  assert.equal(hasCustomStatusBackground(null), false)
  assert.equal(hasCustomStatusBackground('#1E3A8A'), true)

  const customFull = buildStatusBadgeStyle('#1E3A8A', { fontColor: '#FEF08A', isBold: true })
  assert.match(customFull.backgroundColor, /#1E3A8A/)
  assert.match(customFull.color, /#FEF08A/)
  assert.equal(customFull.fontWeight, '700 !important')

  const normalWeightBg = buildStatusBadgeStyle('#1E3A8A', { isBold: false })
  assert.match(normalWeightBg.color, /#FFFFFF/)
  assert.equal(normalWeightBg.fontWeight, '400 !important')

  // Font-only / bold-only without background color must keep background/border unset
  const fontOnly = buildStatusBadgeStyle(null, { fontColor: '#DC2626', isBold: true })
  assert.equal(fontOnly.backgroundColor, undefined)
  assert.equal(fontOnly.borderColor, undefined)
  assert.match(fontOnly.color, /#DC2626/)
  assert.equal(fontOnly.fontWeight, '700 !important')

  // Inactive tabs never apply custom fontColor (avoid light text on neutral tab), but honor bold weight
  assert.equal(buildStatusTabStyle('#1E3A8A', false, { fontColor: '#FFFFFF', isBold: null }), null)
  const inactiveBoldTab = buildStatusTabStyle('#1E3A8A', false, { fontColor: '#FFFFFF', isBold: true })
  assert.deepEqual(inactiveBoldTab, { fontWeight: '700 !important' })
  const activeCustomTab = buildStatusTabStyle('#1E3A8A', true, { fontColor: '#FEF08A', isBold: true })
  assert.match(activeCustomTab.backgroundColor, /#1E3A8A/)
  assert.match(activeCustomTab.color, /#FEF08A/)
  assert.equal(activeCustomTab.fontWeight, '700 !important')

  assert.equal(normalizeIsBold('bold'), true)
  assert.equal(normalizeIsBold('0'), false)
  assert.equal(normalizeIsBold('other'), null)
})

test('packStatusTextStyleChunks and parseStatusTextStyles round-trip multi-chunk configs cleanly', () => {
  assert.deepEqual(packStatusTextStyleChunks({}), [{ name: 'STATUS_STYLE1', value: '{}' }])

  const input = {
    APP_APPR: { fontColor: '#FFFFFF', isBold: true },
    APP_WAIT: { fontColor: '#B45309', isBold: false },
    JO_SCHED: { fontColor: '#FEF08A', isBold: true },
    SO_DONE: { fontColor: '#15803D', isBold: null }
  }
  const smallChunks = packStatusTextStyleChunks(input, 90)
  assert.ok(smallChunks.length >= 2)
  assert.equal(smallChunks[0].name, 'STATUS_STYLE1')
  assert.equal(smallChunks[1].name, 'STATUS_STYLE2')

  const parsed = parseStatusTextStyles([
    { name: 'TITLE1', value: 'SwitchFiber', isEnable: true },
    ...smallChunks.map(c => ({ ...c, isEnable: true })),
    { name: 'STATUS_STYLE99', value: '{"IGNORED":{"c":"#000000","b":1}}', isEnable: false }
  ])
  assert.deepEqual(parsed, {
    APP_APPR: { fontColor: '#FFFFFF', isBold: true },
    APP_WAIT: { fontColor: '#B45309', isBold: false },
    JO_SCHED: { fontColor: '#FEF08A', isBold: true },
    SO_DONE: { fontColor: '#15803D', isBold: null }
  })
})

test('useStatusStore hydrates fontColor/isBold from appConfigStore, updates optimistically, and rolls back on failure', async () => {
  setActivePinia(createPinia())
  const appConfigStore = useAppConfigStore()
  const statusStore = useStatusStore()

  const originalGet = apiClient.get
  apiClient.get = async (url) => {
    if (String(url).includes('/v2/Status')) {
      return {
        groupBy: 'type',
        groups: [
          {
            key: 'APPLICATION',
            items: [
              { id: 3, code: 'APP_APPR', type: 'APPLICATION', name: 'Approved', description: 'Approved', isEnabled: true, color: '#1E3A8A' },
              { id: 4, code: 'APP_WAIT', type: 'APPLICATION', name: 'Waiting', description: 'Waiting', isEnabled: true, color: null }
            ]
          }
        ]
      }
    }
    return []
  }

  try {
    appConfigStore.configs = [
      {
        id: 50,
        name: 'STATUS_STYLE1',
        value: JSON.stringify({ APP_APPR: { c: '#FEF08A', b: 1 }, APP_WAIT: { c: '#DC2626', b: 0 } }),
        isEnable: true
      }
    ]
    appConfigStore.isLoaded = true
    await statusStore.loadStatuses({ force: true })

    assert.equal(statusStore.getStatusFontColor('APPLICATION', 'Approved'), '#FEF08A')
    assert.equal(statusStore.isStatusBold('APPLICATION', 'Approved'), true)
    assert.equal(statusStore.hasCustomBackgroundColor('APPLICATION', 'Approved'), true)
    assert.equal(statusStore.hasCustomBackgroundColor('APPLICATION', 'Waiting'), false)

    const waitBadge = statusStore.getBadgeStyle('APPLICATION', 'Waiting')
    assert.equal(waitBadge.backgroundColor, undefined)
    assert.match(waitBadge.color, /#DC2626/)
    assert.equal(waitBadge.fontWeight, '400 !important')

    const opts = statusStore.getOptions('APPLICATION')
    assert.equal(opts.find(o => o.value === 'Approved')?.fontColor, '#FEF08A')
    assert.equal(opts.find(o => o.value === 'Approved')?.isBold, true)

    // Rollback check when upsertSetting throws
    const origUpsert = appConfigStore.upsertSetting
    appConfigStore.upsertSetting = async () => { throw new Error('Simulated failure') }
    await assert.rejects(
      () => statusStore.setStatusTextStyle({ code: 'APP_APPR' }, { fontColor: '#000000', isBold: false }),
      /Simulated failure/
    )
    assert.equal(statusStore.getStatusFontColor('APPLICATION', 'Approved'), '#FEF08A')
    assert.equal(statusStore.isStatusBold('APPLICATION', 'Approved'), true)
    appConfigStore.upsertSetting = origUpsert
  } finally {
    apiClient.get = originalGet
  }
})

test('Font color and bold controls are wired across picker, manager, badge, table, and views', () => {
  const pickerSrc = readRepo('src/components/StatusColorField.vue')
  assert.ok(pickerSrc.includes('update:fontColor'))
  assert.ok(pickerSrc.includes('update:isBold'))
  assert.ok(pickerSrc.includes('STATUS_FONT_COLOR_PRESETS'))

  const managerSrc = readRepo('src/components/StatusManager.vue')
  assert.ok(managerSrc.includes('Color & Font'))
  assert.ok(managerSrc.includes('v-model:font-color'))
  assert.ok(managerSrc.includes('v-model:is-bold'))

  const badgeSrc = readRepo('src/components/StatusBadge.vue')
  assert.ok(badgeSrc.includes('hasCustomStatusBackground'))
  assert.ok(badgeSrc.includes('getStatusTextStyle'))

  const tableSrc = readRepo('src/components/DynamicApiTable.vue')
  assert.ok(tableSrc.includes('hasCustomBackgroundColor'))

  for (const rel of [
    'src/views/ApplicationList.vue',
    'src/views/JobOrderList.vue',
    'src/views/ServiceOrderList.vue',
    'src/views/AccountingDashboard.vue'
  ]) {
    const src = readRepo(rel)
    assert.ok(src.includes('fontColor:') && src.includes('isBold:'), `${rel} must pass fontColor and isBold into buildStatusTabStyle`)
  }
})
