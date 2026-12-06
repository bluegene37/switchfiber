import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
// Gene - Dec, 6, 2026: parse Vue template AST to catch broken tag comments
import { parse as parseSfc, compileTemplate } from '@vue/compiler-sfc'
import {
  resolveUserDisplayName,
  findDuplicateUserEmails,
  summarizeDuplicateUserEmails,
  findDuplicateEmailGroup
} from '../src/utils/userEmailDuplicates.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

test('findDuplicateUserEmails returns empty array for invalid, blank, or unique inputs', () => {
  assert.deepEqual(findDuplicateUserEmails(null), [])
  assert.deepEqual(findDuplicateUserEmails(undefined), [])
  assert.deepEqual(findDuplicateUserEmails([]), [])

  assert.deepEqual(
    findDuplicateUserEmails([
      { id: 1, fname: 'No', lname: 'Email', email: '' },
      { id: 2, fname: 'Whitespace', lname: 'Email', email: '   ' },
      { id: 3, fname: 'Alice', lname: 'One', email: 'alice@example.com' },
      { id: 4, fname: 'Bob', lname: 'Two', email: 'bob@example.com' }
    ]),
    []
  )
})

test('findDuplicateUserEmails groups case-insensitively, trims whitespace, and preserves primaryUser/hiddenUsers order', () => {
  const users = [
    { id: 5, fname: 'Admin', mname: 'Trial', lname: 'Reyes', username: 'AdminTrial', email: 'harmonyITCo@gmail.com' },
    { id: 6, fname: 'Technician', lname: 'Cruz', username: 'TechTrial', email: ' harmonyitco@gmail.com ' },
    { id: 24, fname: 'Guest', lname: 'Apple', username: 'guest', email: 'HARMONYITCO@gmail.com' },
    { id: 25, fname: 'Unique', lname: 'User', username: 'unique', email: 'unique@example.com' }
  ]

  const groups = findDuplicateUserEmails(users)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].email, 'harmonyITCo@gmail.com')
  assert.equal(groups[0].key, 'harmonyitco@gmail.com')
  assert.equal(groups[0].count, 3)
  assert.equal(groups[0].primaryUser.id, 5)
  assert.equal(groups[0].primaryUser.name, 'Admin Trial Reyes')
  assert.deepEqual(
    groups[0].hiddenUsers.map(u => u.id),
    [6, 24]
  )
  assert.deepEqual(
    groups[0].hiddenUsers.map(u => u.name),
    ['Technician Cruz', 'Guest Apple']
  )
})

test('findDuplicateUserEmails deduplicates identical user records by id so a user is not flagged against itself', () => {
  const sameUser = { id: 10, fname: 'Gene', lname: 'Medel', username: 'gene', email: 'gene@example.com' }
  assert.deepEqual(findDuplicateUserEmails([sameUser, { ...sameUser }]), [])

  const anonUser = { username: 'guest', email: 'guest@example.com' }
  assert.deepEqual(findDuplicateUserEmails([anonUser, { ...anonUser }]), [])
})

test('resolveUserDisplayName follows full name -> name -> fullName -> description -> username -> email fallback', () => {
  assert.equal(resolveUserDisplayName({ fname: 'Gene', mname: 'Ray', lname: 'Medel', name: 'Other' }), 'Gene Ray Medel')
  assert.equal(resolveUserDisplayName({ firstName: 'Jane', last_name: 'Doe' }), 'Jane Doe')
  assert.equal(resolveUserDisplayName({ name: 'Field Team', username: 'ft1', email: 'ft1@example.com' }), 'Field Team')
  assert.equal(resolveUserDisplayName({ fullName: 'Support Desk', username: 'sd1' }), 'Support Desk')
  assert.equal(resolveUserDisplayName({ description: 'Dispatch Account', username: 'disp' }), 'Dispatch Account')
  assert.equal(resolveUserDisplayName({ username: 'tech1', email: 'tech1@example.com' }), 'tech1')
  assert.equal(resolveUserDisplayName({ email: 'only@example.com' }), 'only@example.com')
  assert.equal(resolveUserDisplayName({ id: 99 }), 'User #99')
  assert.equal(resolveUserDisplayName(null), 'Unknown User')
})

test('findDuplicateUserEmails sorts groups by count descending then email ascending', () => {
  const groups = findDuplicateUserEmails([
    { id: 1, username: 'u1', email: 'z-team@example.com' },
    { id: 2, username: 'u2', email: 'z-team@example.com' },
    { id: 3, username: 'u3', email: 'a-team@example.com' },
    { id: 4, username: 'u4', email: 'a-team@example.com' },
    { id: 5, username: 'u5', email: 'b-team@example.com' },
    { id: 6, username: 'u6', email: 'b-team@example.com' },
    { id: 7, username: 'u7', email: 'b-team@example.com' }
  ])

  assert.deepEqual(
    groups.map(g => ({ email: g.email, count: g.count })),
    [
      { email: 'b-team@example.com', count: 3 },
      { email: 'a-team@example.com', count: 2 },
      { email: 'z-team@example.com', count: 2 }
    ]
  )
})

test('summarizeDuplicateUserEmails returns aggregate counts including empty list', () => {
  assert.deepEqual(summarizeDuplicateUserEmails([]), {
    groupCount: 0,
    affectedUserCount: 0,
    hiddenUserCount: 0
  })

  const groups = findDuplicateUserEmails([
    { id: 1, username: 'u1', email: 'dup1@example.com' },
    { id: 2, username: 'u2', email: 'dup1@example.com' },
    { id: 3, username: 'u3', email: 'dup1@example.com' },
    { id: 4, username: 'u4', email: 'dup2@example.com' },
    { id: 5, username: 'u5', email: 'dup2@example.com' }
  ])

  assert.deepEqual(summarizeDuplicateUserEmails(groups), {
    groupCount: 2,
    affectedUserCount: 5,
    hiddenUserCount: 3
  })
})

test('DynamicApiTable wires DuplicateEmailNotice above DataTable and DuplicateEmailNotice emits expected events', () => {
  const tableSrc = readFileSync(join(__dirname, '../src/components/DynamicApiTable.vue'), 'utf8')
  const bannerSrc = readFileSync(join(__dirname, '../src/components/DuplicateEmailNotice.vue'), 'utf8')

  assert.match(tableSrc, /import DuplicateEmailNotice from '\.\/DuplicateEmailNotice\.vue'/)
  assert.match(tableSrc, /import AssignedEmailFieldHint from '\.\/AssignedEmailFieldHint\.vue'/)
  assert.match(tableSrc, /import \{ findDuplicateUserEmails, findDuplicateEmailGroup \} from '\.\.\/utils\/userEmailDuplicates'/)

  const activeTableSrc = tableSrc.replace(/<!--[\s\S]*?-->/g, '')
  const bannerIdx = activeTableSrc.indexOf('<DuplicateEmailNotice')
  const dataTableIdx = activeTableSrc.indexOf('<DataTable')
  assert.notEqual(bannerIdx, -1, 'DynamicApiTable must render DuplicateEmailNotice')
  assert.notEqual(dataTableIdx, -1, 'DynamicApiTable must render DataTable')
  assert.ok(bannerIdx < dataTableIdx, 'DuplicateEmailNotice must appear above DataTable')

  assert.match(bannerSrc, /defineEmits\(\['filter-email',\s*'open-users'\]\)/)
})

test('findDuplicateEmailGroup matches case-insensitively with whitespace trimmed and returns null otherwise', () => {
  const groups = findDuplicateUserEmails([
    { id: 1, fname: 'Admin', lname: 'One', email: 'shared@example.com' },
    { id: 2, fname: 'Tech', lname: 'Two', email: 'shared@example.com' }
  ])

  const found = findDuplicateEmailGroup(groups, ' SHARED@example.com ')
  assert.ok(found, 'Expected duplicate group match regardless of case or whitespace')
  assert.equal(found.count, 2)

  assert.equal(findDuplicateEmailGroup(groups, 'unique@example.com'), null)
  assert.equal(findDuplicateEmailGroup(groups, ''), null)
  assert.equal(findDuplicateEmailGroup(groups, null), null)
  assert.equal(findDuplicateEmailGroup(null, 'shared@example.com'), null)
})

test('AssignedEmailFieldHint explains unique-email app sync rule, warns on duplicate selection, and emits open-users', () => {
  const hintSrc = readFileSync(join(__dirname, '../src/components/AssignedEmailFieldHint.vue'), 'utf8')
  assert.match(hintSrc, /import \{ findDuplicateEmailGroup, summarizeDuplicateUserEmails \} from '\.\.\/utils\/userEmailDuplicates'/)
  assert.match(hintSrc, /defineEmits\(\['open-users'\]\)/)
  assert.match(hintSrc, /Only 1 entry per unique email is shown so assignments sync to the right user's app\./)
  assert.match(hintSrc, /Only 1 entry per email is shown because assignments sync to the app by email\./)
  assert.match(hintSrc, /Assigning a shared email may sync to the wrong user's app\./)
})

test('DynamicApiTable renders AssignedEmailFieldHint in Create, Edit, and Create JO modals with Duplicate email badge and /Users lookup', () => {
  const tableSrc = readFileSync(join(__dirname, '../src/components/DynamicApiTable.vue'), 'utf8')
  const activeTpl = tableSrc.slice(0, tableSrc.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
  const activeScript = tableSrc.slice(tableSrc.indexOf('<script')).replace(/\/\*[\s\S]*?\*\//g, '')

  assert.match(activeTpl, /<AssignedEmailFieldHint[\s\S]*?:selected-email="String\(formData\[col\] \|\| ''\)"/)
  assert.match(activeTpl, /<AssignedEmailFieldHint[\s\S]*?:selected-email="String\(editFormData\[col\] \|\| ''\)"/)
  assert.match(activeTpl, /<AssignedEmailFieldHint[\s\S]*?:selected-email="String\(createJoAssignedEmail \|\| ''\)"/)

  const badgeMatches = activeTpl.match(/Duplicate email \(\{\{ getDuplicateEmailGroup\(slotProps\.option\.email\)\.count \}\}\)/g) || []
  assert.equal(badgeMatches.length, 3, 'Expected Duplicate email badge in Create, Edit, and Create JO assignee dropdowns')

  const openDialogFn = activeScript.slice(
    activeScript.indexOf('const openCreateJobOrderFromAppDialog'),
    activeScript.indexOf('const confirmCreateJobOrderFromApp')
  )
  assert.match(openDialogFn, /fetchUsersLookup\(\)/)
})

// Gene - Dec, 6, 2026: verify DuplicateEmailNotice compiles with no raw directive text or comment-broken attrs
test('DuplicateEmailNotice template parses cleanly without comment-broken button attributes', () => {
  const filename = join(__dirname, '../src/components/DuplicateEmailNotice.vue')
  const source = readFileSync(filename, 'utf8')
  const { descriptor, errors } = parseSfc(source, { filename })
  assert.deepEqual(errors, [])
  assert.ok(descriptor.template, 'Expected a <template> block')

  const compiled = compileTemplate({
    source: descriptor.template.content,
    filename,
    id: 'duplicate-email-notice-test'
  })
  assert.deepEqual(compiled.errors, [])

  const badAttrs = []
  const leakedDirectiveText = []
  let foundEmailPillButton = false

  const walk = (node) => {
    if (!node) return
    if (Array.isArray(node.props)) {
      for (const prop of node.props) {
        if (prop.name && (prop.name.includes('<!--') || prop.name.includes('--') || prop.name.includes('<'))) {
          badAttrs.push(prop.name)
        }
      }
      if (node.tag === 'button') {
        const hasTitleBind = node.props.some(p => p.type === 7 && p.name === 'bind' && p.arg?.content === 'title' && p.exp?.content?.includes('isCrossScopeGroup'))
        const hasClickOnSelect = node.props.some(p => p.type === 7 && p.name === 'on' && p.arg?.content === 'click' && p.exp?.content?.includes('onSelectEmail(group.email)'))
        if (hasTitleBind && hasClickOnSelect) {
          foundEmailPillButton = true
        }
      }
    }
    if (node.type === 2 && /[:@][a-zA-Z0-9_-]+=/.test(node.content || '')) {
      leakedDirectiveText.push(node.content.trim())
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child)
    }
  }

  walk(descriptor.template.ast)

  assert.deepEqual(badAttrs, [], `Unexpected malformed attributes: ${badAttrs.join(', ')}`)
  assert.deepEqual(leakedDirectiveText, [], `Raw Vue directive text leaked into template text: ${leakedDirectiveText.join(' | ')}`)
  assert.ok(foundEmailPillButton, 'Expected duplicate email pill button to bind both :title and @click')
})
