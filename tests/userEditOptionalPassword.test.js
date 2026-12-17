import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const vueSource = fs.readFileSync(
  path.join(rootDir, 'src', 'components', 'DynamicApiTable.vue'),
  'utf8'
)

const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')
const activeScriptFromVue = (src) => {
  const start = src.indexOf('<script setup>')
  const end = src.indexOf('</script>', start)
  const block = start !== -1 && end !== -1 ? src.slice(start, end) : src
  return stripBlockComments(block)
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n')
}

const templateSection = (() => {
  const start = vueSource.indexOf('<template>')
  const scriptStart = vueSource.indexOf('<script setup>', start)
  const end = vueSource.lastIndexOf('</template>', scriptStart !== -1 ? scriptStart : vueSource.length)
  return start !== -1 && end !== -1 ? vueSource.slice(start, end) : vueSource
})()

const activeScript = activeScriptFromVue(vueSource)

describe('Users edit form optional password behavior', () => {
  it('isFieldRequired treats password and confirm_password as optional in edit scope', () => {
    const fnStart = activeScript.indexOf('const isFieldRequired =')
    const fnEnd = activeScript.indexOf('const eitherOrGroups =', fnStart)
    assert.ok(fnStart !== -1 && fnEnd !== -1, 'isFieldRequired block must exist')
    const fnBody = activeScript.slice(fnStart, fnEnd)

    assert.match(
      fnBody,
      /if\s*\(\s*scope\s*===\s*'edit'\s*&&\s*\['password',\s*'confirm_password'\]\.includes\(getFieldType\(col\)\)\s*\)\s*return\s+false/
    )
  })

  it('edit password and confirm_password inputs prevent autofill and show optional helper text', () => {
    const editFormAnchor = templateSection.indexOf('editFormData[col]')
    assert.notEqual(editFormAnchor, -1, 'Edit dialog template must exist')

    const confirmStart = templateSection.indexOf('<!-- Confirm Password Field -->', editFormAnchor)
    const passwordStart = templateSection.indexOf('<!-- Password Field -->', confirmStart)
    const passwordEnd = templateSection.indexOf('<!-- Coordinate Picker -->', passwordStart)

    assert.ok(
      confirmStart !== -1 && passwordStart !== -1 && passwordEnd !== -1,
      'Edit confirm_password and password blocks must exist'
    )

    const editConfirmBlock = templateSection.slice(confirmStart, passwordStart)
    const editPasswordBlock = templateSection.slice(passwordStart, passwordEnd)

    assert.match(editConfirmBlock, /:id="`edit-\$\{col\}`"/)
    assert.match(editConfirmBlock, /autocomplete="new-password"/)

    assert.match(editPasswordBlock, /:id="`edit-\$\{col\}`"/)
    assert.match(editPasswordBlock, /autocomplete="new-password"/)
    assert.match(
      editPasswordBlock,
      /:aria-describedby="[^"]*`edit-\$\{col\}-help`[^"]*"/
    )
    assert.match(editPasswordBlock, /:id="`edit-\$\{col\}-help`"/)
    assert.ok(
      editPasswordBlock.includes('Leave blank to keep the current password.'),
      'Edit password block should render persistent optional helper text'
    )
  })

  it('validateRequired skips edit password requirements and saveEdit deletes blank password', () => {
    const validateStart = activeScript.indexOf('const validateRequired =')
    const validateEnd = activeScript.indexOf('const fieldErrorsClear =', validateStart)
    const validateBody =
      validateEnd !== -1
        ? activeScript.slice(validateStart, validateEnd)
        : activeScript.slice(validateStart, validateStart + 4000)

    assert.match(
      validateBody,
      /if\s*\(\s*scope\s*===\s*'edit'\s*&&\s*\['password',\s*'confirm_password'\]\.includes\(type\)\s*\)\s*return/
    )

    const saveEditStart = activeScript.indexOf('const saveEdit = async () =>')
    assert.notEqual(saveEditStart, -1, 'saveEdit must exist')
    const saveEditBody = activeScript.slice(saveEditStart, saveEditStart + 35000)
    const userBranchStart = saveEditBody.indexOf('if (isUserEndpoint.value) {')
    const userBranchEnd = saveEditBody.indexOf('if (isStatusEndpoint.value)', userBranchStart)
    assert.ok(userBranchStart !== -1 && userBranchEnd !== -1, 'saveEdit must contain isUserEndpoint.value branch')
    const userBranch = saveEditBody.slice(userBranchStart, userBranchEnd)
    assert.match(userBranch, /delete\s+finalPayload\.password/)
  })
})
