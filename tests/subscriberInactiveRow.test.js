import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isRadiusUserInactive, normalizeRadiusUserRow } from '../src/utils/radiusUserNormalizer.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const readRepo = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), 'utf8')

describe('isRadiusUserInactive detection', () => {
  test('returns false for active and VIP subscribers (including merely offline ones)', () => {
    assert.equal(
      isRadiusUserInactive({
        id: 1,
        disabled: false,
        group: 'SwitchLite',
        status: 'Online',
        billingStatus: 'Active'
      }),
      false
    )
    assert.equal(
      isRadiusUserInactive({
        id: 2,
        disabled: false,
        group: 'SwitchUltra',
        status: 'Offline',
        billingStatus: 'Active'
      }),
      false
    )
    assert.equal(
      isRadiusUserInactive({
        id: 3,
        disabled: false,
        group: 'SwitchNet',
        status: 'Offline',
        billingStatus: 'VIP'
      }),
      false
    )
  })

  test('returns true for Inactive, Pullout, disabled, or Disconnected subscribers', () => {
    assert.equal(
      isRadiusUserInactive({ id: 4, disabled: false, group: 'SwitchLite', billingStatus: 'Inactive' }),
      true
    )
    assert.equal(
      isRadiusUserInactive({ id: 5, disabled: false, group: 'SwitchLite', billingStatus: 'Pullout' }),
      true
    )
    assert.equal(
      isRadiusUserInactive({ id: 6, disabled: true, group: 'SwitchLite', billingStatus: 'Active' }),
      true
    )
    assert.equal(
      isRadiusUserInactive({ id: 7, disabled: false, group: 'Disconnected', billingStatus: 'Active' }),
      true
    )
    assert.equal(
      isRadiusUserInactive({ id: 8, disabled: false, group: 'SwitchLite-Disconnected', billingStatus: 'Active' }),
      true
    )
  })

  test('handles nested { radiusUser, billingDetails } objects, missing radiusUser, and empty/null inputs', () => {
    const activeNested = {
      radiusUser: { id: 10, name: 'u10', group: 'SwitchConnect', disabled: false },
      billingDetails: { id: 10, accountNo: '202310010', billingStatus: 'Active', status: 'Online' }
    }
    assert.equal(isRadiusUserInactive(activeNested), false)
    assert.equal(isRadiusUserInactive(normalizeRadiusUserRow(activeNested)), false)

    const pulloutNested = {
      radiusUser: { id: 11, name: 'u11', group: 'Disconnected', disabled: true },
      billingDetails: { id: 11, accountNo: '202310011', billingStatus: 'Pullout', status: 'Inactive' }
    }
    assert.equal(isRadiusUserInactive(pulloutNested), true)
    assert.equal(isRadiusUserInactive(normalizeRadiusUserRow(pulloutNested)), true)

    const missingRadiusInactive = {
      radiusUser: null,
      billingDetails: { id: 12, accountNo: '202310012', billingStatus: 'Inactive' }
    }
    assert.equal(isRadiusUserInactive(missingRadiusInactive), true)
    assert.equal(isRadiusUserInactive(normalizeRadiusUserRow(missingRadiusInactive)), true)

    assert.equal(isRadiusUserInactive(null), false)
    assert.equal(isRadiusUserInactive(undefined), false)
    assert.equal(isRadiusUserInactive({}), false)
  })
})

describe('DynamicApiTable inactive subscriber row wiring', () => {
  test('binds :row-class="getTableRowClass", imports isRadiusUserInactive, and styles .sfa-subscriber-row-inactive', () => {
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')
    assert.ok(tableSrc.includes(':row-class="getTableRowClass"'))
    assert.ok(tableSrc.includes('isRadiusUserInactive'))
    assert.ok(tableSrc.includes('sfa-subscriber-row-inactive'))
  })
})
