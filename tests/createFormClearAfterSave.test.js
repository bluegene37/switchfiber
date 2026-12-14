// Gene - Dec, 14, 2026: Regression tests for clearing Create forms and blocking autofill after save
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

function readSfcParts(relPath) {
  const raw = fs.readFileSync(path.join(repoRoot, relPath), 'utf8')
  const tplStart = raw.indexOf('<template>')
  const scriptStart = raw.indexOf('<script setup>')
  const scriptEnd = raw.indexOf('</script>', scriptStart)
  assert.notEqual(tplStart, -1, `${relPath} must have <template>`)
  assert.notEqual(scriptStart, -1, `${relPath} must have <script setup>`)
  assert.notEqual(scriptEnd, -1, `${relPath} must close </script>`)

  const activeTemplate = raw
    .slice(tplStart, scriptStart)
    .replace(/<!--[\s\S]*?-->/g, '')
  const activeScript = raw
    .slice(scriptStart, scriptEnd)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')

  return { activeTemplate, activeScript }
}

test('DynamicApiTable defines clearCreateFormState and resets Create state after save and dialog close', () => {
  const { activeTemplate, activeScript } = readSfcParts('src/components/DynamicApiTable.vue')

  assert.ok(activeScript.includes('const createFormSessionKey = ref(0)'), 'must declare createFormSessionKey')
  assert.ok(activeTemplate.includes(':key="createFormSessionKey"'), 'Create dialog body must key on createFormSessionKey')
  assert.ok(activeTemplate.includes('class="pe-2 mt-2 sfa-tracker-dialog-create-body" :key="createFormSessionKey"'), 'Create body container must use createFormSessionKey')

  const helperStart = activeScript.indexOf('const clearCreateFormState = () => {')
  assert.notEqual(helperStart, -1, 'must declare clearCreateFormState helper')
  const helperEnd = activeScript.indexOf('\n}', helperStart)
  const helperBody = activeScript.slice(helperStart, helperEnd)

  assert.ok(helperBody.includes('formData.value = {}'))
  assert.ok(helperBody.includes('createDialogDefaults.value = {}'))
  assert.ok(helperBody.includes('saveError.value = null'))
  assert.ok(helperBody.includes('fieldErrors.value.create = {}'))
  assert.ok(helperBody.includes('photoExifByCol.value.create = {}'))
  assert.ok(helperBody.includes('selectedFilesByCol.value.create = {}'))
  assert.ok(helperBody.includes('removedImagesByCol.value.create = {}'))
  assert.ok(helperBody.includes('showPasswordState.value = {}'))
  assert.ok(helperBody.includes("promoLocalImagePreview.value.create = null"))
  assert.ok(helperBody.includes("inventoryLocalImagePreview.value.create = null"))
  assert.ok(helperBody.includes("resetArchivedSectionState('create')"))
  assert.ok(helperBody.includes("resetTouchedAddressBlockers('create')"))
  assert.ok(helperBody.includes("clearFieldSearch('create')"))
  assert.ok(helperBody.includes("resetAddressPin('create')"))
  assert.ok(helperBody.includes('createFormSessionKey.value += 1'))

  // saveData calls clearCreateFormState() right after displayCreateDialog.value = false
  assert.ok(
    /displayCreateDialog\.value = false\s+clearCreateFormState\(\)/.test(activeScript),
    'saveData must call clearCreateFormState() immediately after closing displayCreateDialog'
  )

  // watch(displayCreateDialog) clears state when closing
  const watchStart = activeScript.indexOf('watch(displayCreateDialog,')
  assert.notEqual(watchStart, -1, 'watch(displayCreateDialog) must exist')
  const watchSnippet = activeScript.slice(watchStart, watchStart + 180)
  assert.ok(watchSnippet.includes('clearCreateFormState()'), 'watch(displayCreateDialog) must call clearCreateFormState()')
})

test('DynamicApiTable Create dialog prevents browser autofill on password, email, phone, and text inputs', () => {
  const { activeTemplate } = readSfcParts('src/components/DynamicApiTable.vue')

  // Restrict to the Create dialog section (before the View dialog)
  const createIdx = activeTemplate.indexOf('class="sfa-tracker-dialog-create"')
  const viewIdx = activeTemplate.indexOf('class="sfa-tracker-dialog-view"')
  assert.notEqual(createIdx, -1)
  assert.notEqual(viewIdx, -1)
  const createTemplate = activeTemplate.slice(createIdx, viewIdx)

  const extractTagAfter = (marker, tagName) => {
    const markerIdx = createTemplate.indexOf(marker)
    assert.notEqual(markerIdx, -1, `missing marker ${marker}`)
    const tagStart = createTemplate.indexOf(`<${tagName}`, markerIdx)
    assert.notEqual(tagStart, -1, `missing <${tagName} after ${marker}`)
    const tagEnd = createTemplate.indexOf('/>', tagStart)
    assert.notEqual(tagEnd, -1, `unclosed <${tagName} after ${marker}`)
    return createTemplate.slice(tagStart, tagEnd + 2)
  }

  const confirmTag = extractTagAfter("getFieldType(col) === 'confirm_password'", 'input')
  assert.ok(confirmTag.includes('autocomplete="new-password"'), 'confirm_password must set autocomplete="new-password"')
  assert.ok(confirmTag.includes(':name="`create-${col}-${createFormSessionKey}`"'), 'confirm_password must use session name')

  const pwdTag = extractTagAfter("getFieldType(col) === 'password'", 'input')
  assert.ok(pwdTag.includes('autocomplete="new-password"'), 'password must set autocomplete="new-password"')
  assert.ok(pwdTag.includes(':name="`create-${col}-${createFormSessionKey}`"'), 'password must use session name')

  const emailTag = extractTagAfter("getFieldType(col) === 'email'", 'InputText')
  assert.ok(emailTag.includes('autocomplete="off"'), 'email input must set autocomplete="off"')
  assert.ok(emailTag.includes(':name="`create-${col}-${createFormSessionKey}`"'), 'email input must use session name')

  const phoneTag = extractTagAfter("getFieldType(col) === 'phone'", 'InputText')
  assert.ok(phoneTag.includes('autocomplete="off"'), 'phone input must set autocomplete="off"')
  assert.ok(phoneTag.includes(':name="`create-${col}-${createFormSessionKey}`"'), 'phone input must use session name')

  const userEmailTag = extractTagAfter('<label :for="`create-useremail`"', 'InputText')
  assert.ok(userEmailTag.includes('autocomplete="off"'), 'create-useremail input must set autocomplete="off"')
  assert.ok(userEmailTag.includes(':name="`create-useremail-${createFormSessionKey}`"'), 'create-useremail input must use session name')

  const defaultInputTag = extractTagAfter("getFieldType(col) === 'textarea'", 'InputText')
  assert.ok(defaultInputTag.includes('autocomplete="off"'), 'default InputText must set autocomplete="off"')
  assert.ok(defaultInputTag.includes(':name="`create-${col}-${createFormSessionKey}`"'), 'default InputText must use session name')
})

test('DynamicApiTable clears Create JO from Application dialog fields after save', () => {
  const { activeScript } = readSfcParts('src/components/DynamicApiTable.vue')

  const fnStart = activeScript.indexOf('const clearCreateJoFromAppState = () => {')
  assert.notEqual(fnStart, -1, 'clearCreateJoFromAppState must exist')
  const fnEnd = activeScript.indexOf('\n}', fnStart)
  const fnBody = activeScript.slice(fnStart, fnEnd)

  assert.ok(fnBody.includes('appRecordForJobOrderCreate.value = null'))
  assert.ok(fnBody.includes("createJoAssignedEmail.value = ''"))
  assert.ok(fnBody.includes('createJoDateInstalled.value = null'))
  assert.ok(fnBody.includes('createJoKycAcknowledged.value = false'))
  assert.ok(fnBody.includes('createJoFromAppError.value = null'))

  assert.ok(
    /displayCreateJoFromAppDialog\.value = false\s+clearCreateJoFromAppState\(\)/.test(activeScript),
    'confirmCreateJobOrderFromApp must call clearCreateJoFromAppState() after saving'
  )
})

test('StatusManager clears form state after submitForm succeeds', () => {
  const { activeScript } = readSfcParts('src/components/StatusManager.vue')
  const submitStart = activeScript.indexOf('const submitForm = async () => {')
  assert.notEqual(submitStart, -1)
  const submitBody = activeScript.slice(submitStart, activeScript.indexOf('\n}', submitStart))
  assert.ok(
    /dialogVisible\.value = false\s+resetForm\(\)/.test(submitBody),
    'StatusManager submitForm must call resetForm() right after closing dialog'
  )
})

test('TeamEditorDialog clears form and member list after save and when dialog closes', () => {
  const { activeScript } = readSfcParts('src/components/TeamEditorDialog.vue')

  const resetStart = activeScript.indexOf('const resetFormState = () => {')
  assert.notEqual(resetStart, -1, 'TeamEditorDialog must declare resetFormState')
  const resetBody = activeScript.slice(resetStart, activeScript.indexOf('\n}', resetStart))
  assert.ok(resetBody.includes('Object.assign(form, emptyForm())'))
  assert.ok(resetBody.includes('membersList.value = []'))
  assert.ok(resetBody.includes('pendingUserToAdd.value = null'))
  assert.ok(resetBody.includes('clearErrors()'))

  const submitStart = activeScript.indexOf('const submitForm = async () => {')
  assert.notEqual(submitStart, -1)
  const submitBody = activeScript.slice(submitStart, activeScript.indexOf('\n}', submitStart))
  assert.ok(submitBody.includes('resetFormState()'), 'TeamEditorDialog submitForm must call resetFormState()')

  const watchIdx = activeScript.indexOf('watch(')
  assert.notEqual(watchIdx, -1)
  const watchBody = activeScript.slice(watchIdx, watchIdx + 220)
  assert.ok(watchBody.includes('else resetFormState()'), 'TeamEditorDialog watch must call resetFormState() when closed')
})

test('Settings clears application configuration form after submitConfigForm succeeds', () => {
  const { activeScript } = readSfcParts('src/views/Settings.vue')

  const resetStart = activeScript.indexOf('const resetConfigForm = () => {')
  assert.notEqual(resetStart, -1, 'Settings.vue must declare resetConfigForm')
  const resetBody = activeScript.slice(resetStart, activeScript.indexOf('\n}', resetStart))
  assert.ok(resetBody.includes('isEditingConfig.value = false'))
  assert.ok(resetBody.includes("editingConfigMeta.value = { id: null, code: '' }"))
  assert.ok(resetBody.includes('selectedPresetOption.value = null'))
  assert.ok(resetBody.includes('forceColorPicker.value = false'))
  assert.ok(resetBody.includes('configForm.value = {'))

  const submitStart = activeScript.indexOf('const submitConfigForm = async () => {')
  assert.notEqual(submitStart, -1)
  const submitBody = activeScript.slice(submitStart, activeScript.indexOf('\n}', submitStart))
  assert.ok(
    /showConfigDialog\.value = false\s+resetConfigForm\(\)/.test(submitBody),
    'submitConfigForm must call resetConfigForm() right after closing config dialog'
  )
})
