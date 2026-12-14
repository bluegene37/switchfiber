<template>
  <Dialog
    :visible="visible"
    modal
    :header="isEditing ? `Edit Team: ${team?.name || ''}` : 'Create Team'"
    :style="{ width: '94vw', maxWidth: '760px' }"
    :closable="!saving"
    @update:visible="onVisibleChange"
  >
    <div v-if="loadingDetails" class="py-4 text-center small text-secondary">
      <i class="pi pi-spin pi-spinner me-2"></i>Loading team details...
    </div>

    <form v-else class="d-flex flex-column gap-3" novalidate @submit.prevent="submitForm">
      <div v-if="formError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
        {{ formError }}
      </div>

      <div class="row g-3">
        <div class="col-12 col-md-6">
          <label for="team-form-name" class="form-label small fw-semibold">Team Name <span class="text-danger">*</span></label>
          <InputText
            id="team-form-name"
            v-model="form.name"
            maxlength="120"
            placeholder="e.g. Install Team North"
            class="w-100 p-inputtext-sm"
            :invalid="Boolean(fieldErrors.name)"
          />
          <small v-if="fieldErrors.name" class="text-danger">{{ fieldErrors.name }}</small>
        </div>

        <div class="col-12 col-md-6">
          <label for="team-form-type" class="form-label small fw-semibold">Department / Type <span class="text-danger">*</span></label>
          <Select
            v-model="form.teamType"
            input-id="team-form-type"
            :options="teamTypeOptions"
            option-label="label"
            option-value="value"
            editable
            filter
            placeholder="e.g. FIELD_TECH"
            class="w-100 p-inputtext-sm"
            :invalid="Boolean(fieldErrors.teamType)"
          />
          <small v-if="fieldErrors.teamType" class="text-danger">{{ fieldErrors.teamType }}</small>
        </div>

        <div class="col-12 col-md-6">
          <label for="team-form-code" class="form-label small fw-semibold">Code</label>
          <InputText
            id="team-form-code"
            v-model="form.code"
            maxlength="50"
            placeholder="Auto-generated if blank (e.g. TEAM_NORTH)"
            class="w-100 p-inputtext-sm font-monospace"
            :invalid="Boolean(fieldErrors.code)"
          />
          <small v-if="fieldErrors.code" class="text-danger">{{ fieldErrors.code }}</small>
        </div>

        <div class="col-12 col-md-6">
          <label for="team-form-email" class="form-label small fw-semibold">Routing Email (Optional)</label>
          <InputText
            id="team-form-email"
            v-model="form.email"
            maxlength="150"
            placeholder="e.g. tech1@switchfiber.ph"
            class="w-100 p-inputtext-sm"
            :invalid="Boolean(fieldErrors.email)"
          />
          <small v-if="fieldErrors.email" class="text-danger">{{ fieldErrors.email }}</small>
        </div>

        <div class="col-12 col-md-6">
          <label for="team-form-leader" class="form-label small fw-semibold">Team Leader</label>
          <Select
            v-model="form.leaderUserId"
            input-id="team-form-leader"
            :options="userOptions"
            option-label="label"
            option-value="value"
            :filter-fields="['label', 'email', 'accessLevel']"
            filter
            show-clear
            placeholder="Select leader (optional)"
            class="w-100 p-inputtext-sm"
            @update:model-value="onLeaderChange"
          />
        </div>

        <div class="col-12 col-md-6">
          <label for="team-form-description" class="form-label small fw-semibold">Description</label>
          <InputText
            id="team-form-description"
            v-model="form.description"
            maxlength="255"
            placeholder="Area coverage or team responsibility"
            class="w-100 p-inputtext-sm"
          />
        </div>

        <div class="col-12">
          <label for="team-form-color" class="form-label small fw-semibold">Team Color</label>
          <StatusColorField
            v-model="form.color"
            :show-typography="false"
            input-id="team-form-color"
            :preview-label="form.name || 'Team Badge'"
            :error="fieldErrors.color || ''"
          />
        </div>

        <!-- Team Members Roster Editor -->
        <div class="col-12">
          <div class="p-3 rounded-3 border bg-body-tertiary d-flex flex-column gap-2">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <div class="small fw-semibold text-body">Team Members ({{ membersList.length }})</div>
                <div class="text-secondary" style="font-size: 0.74rem;">
                  Add members and set each member's role ({{ TEAM_ROLES.join(', ') }}).
                </div>
              </div>
              <Select
                v-model="pendingUserToAdd"
                :options="availableUsersToAdd"
                option-label="label"
                option-value="value"
                :filter-fields="['label', 'email', 'accessLevel']"
                filter
                placeholder="+ Add user to team..."
                class="p-inputtext-sm"
                style="width: 260px;"
                @update:model-value="addSelectedUser"
              />
            </div>

            <div v-if="membersList.length === 0" class="small text-secondary fst-italic py-2">
              No members on this team yet. Pick a user above to add them.
            </div>

            <div v-else class="d-flex flex-column gap-1.5" style="max-height: 220px; overflow-y: auto;">
              <div
                v-for="m in membersList"
                :key="m.userId"
                class="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 rounded-3 border bg-body"
              >
                <div class="min-w-0 flex-grow-1">
                  <div class="d-flex align-items-center gap-1.5">
                    <span class="fw-semibold small text-body text-truncate">{{ m.fullName }}</span>
                    <span v-if="form.leaderUserId === m.userId" class="badge bg-warning bg-opacity-15 text-warning-emphasis" style="font-size: 0.65rem;">
                      Team Leader
                    </span>
                    <span v-if="m.accessLevelName" class="badge bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.65rem;">
                      {{ m.accessLevelName }}
                    </span>
                  </div>
                  <div v-if="m.email" class="small text-secondary font-monospace text-truncate" style="font-size: 0.72rem;">
                    {{ m.email }}
                  </div>
                </div>

                <div class="d-flex align-items-center gap-1.5 flex-shrink-0">
                  <Select
                    v-model="m.roleInTeam"
                    :options="roleSelectOptions"
                    option-label="label"
                    option-value="value"
                    class="p-inputtext-sm"
                    style="width: 118px;"
                    :aria-label="`Role for ${m.fullName}`"
                  />
                  <Button
                    type="button"
                    icon="pi pi-trash"
                    severity="danger"
                    text
                    rounded
                    size="small"
                    :aria-label="`Remove ${m.fullName}`"
                    @click="removeMemberRow(m.userId)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 d-flex align-items-center gap-2">
          <ToggleSwitch v-model="form.isActive" input-id="team-form-active" />
          <label for="team-form-active" class="small mb-0">
            {{ activeStatusLabel }}
          </label>
        </div>
      </div>

      <div class="d-flex justify-content-end gap-2 pt-2 border-top">
        <Button type="button" label="Cancel" severity="secondary" text :disabled="saving" @click="close" />
        <Button type="submit" :label="isEditing ? 'Save Team & Roster' : 'Create Team'" :loading="saving" />
      </div>
    </form>
  </Dialog>
</template>

<script setup>
// Gene - Dec, 13, 2026: create/edit Team dialog with color picker, leader selector, and member roster editor
import { computed, reactive, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import StatusColorField from './StatusColorField.vue'
import { useTeamsStore } from '../stores/teams'
import {
  TEAM_ROLES,
  TEAM_TYPE_PRESETS,
  TeamsV2Service,
  normalizeTeamDto,
  normalizeTeamType,
  parseTeamsApiError,
  validateTeamCode
} from '../services/teams'
import { validateStatusColor } from '../utils/statusColor'

const props = defineProps({
  visible: { type: Boolean, default: false },
  team: { type: Object, default: null },
  defaultType: { type: String, default: 'FIELD_TECH' }
})

const emit = defineEmits(['update:visible', 'saved'])

const toast = useToast()
const teamsStore = useTeamsStore()

const isEditing = computed(() => Boolean(props.team && (props.team.id || props.team.code)))
const loadingDetails = ref(false)
const saving = ref(false)
const formError = ref('')
const fieldErrors = reactive({})
const membersList = ref([])
const pendingUserToAdd = ref(null)

const emptyForm = () => ({
  name: '',
  teamType: props.defaultType || 'FIELD_TECH',
  code: '',
  description: '',
  email: '',
  leaderUserId: null,
  color: '#3B82F6',
  isActive: true
})

const form = reactive(emptyForm())

const roleSelectOptions = TEAM_ROLES.map(r => ({
  value: r,
  label: r.charAt(0) + r.slice(1).toLowerCase()
}))

const activeStatusLabel = computed(() =>
  form.isActive
    ? 'Active (available in JO/SO assignment pickers)'
    : 'Inactive (hidden from assignment pickers)'
)

const teamTypeOptions = computed(() => {
  const seen = new Set()
  const out = []
  const add = (val, label) => {
    const code = normalizeTeamType(val)
    if (!code || seen.has(code)) return
    seen.add(code)
    out.push({ value: code, label: label ? `${code} - ${label}` : code })
  }
  TEAM_TYPE_PRESETS.forEach(t => add(t.value, t.label))
  teamsStore.typeGroups.forEach(g => add(g.key))
  return out
})

const userOptions = computed(() =>
  teamsStore.assignmentUsers.map(u => ({
    value: u.id,
    label: u.email ? `${u.fullName} (${u.email})` : u.fullName,
    email: u.email || '',
    accessLevel: u.accessLevelName || ''
  }))
)

const availableUsersToAdd = computed(() => {
  const existing = new Set(membersList.value.map(m => Number(m.userId)))
  return userOptions.value.filter(u => !existing.has(Number(u.value)))
})

const clearErrors = () => {
  formError.value = ''
  Object.keys(fieldErrors).forEach(k => delete fieldErrors[k])
}

// Gene - Dec, 14, 2026: reset team form fields and member list after save or close
const resetFormState = () => {
  Object.assign(form, emptyForm())
  membersList.value = []
  pendingUserToAdd.value = null
  clearErrors()
}

const applyTeamToForm = (source) => {
  const t = source || {}
  Object.assign(form, {
    name: t.name || '',
    teamType: t.teamType || props.defaultType || 'FIELD_TECH',
    code: t.code || '',
    description: t.description || '',
    email: t.email || '',
    leaderUserId: t.leaderUserId || null,
    color: t.color || '',
    isActive: t.isActive !== false
  })
  membersList.value = Array.isArray(t.members)
    ? t.members.map(m => ({
        userId: Number(m.userId),
        fullName: m.fullName || m.email || `User #${m.userId}`,
        email: m.email || '',
        accessLevelName: m.accessLevelName || '',
        roleInTeam: m.roleInTeam || 'MEMBER'
      }))
    : []
}

const hydrateDialog = async () => {
  clearErrors()
  pendingUserToAdd.value = null
  if (!teamsStore.isLoadedOptions && !teamsStore.isLoadingOptions) {
    await teamsStore.loadAssignmentOptions()
  }
  if (!isEditing.value) {
    Object.assign(form, emptyForm())
    membersList.value = []
    return
  }

  applyTeamToForm(props.team)
  loadingDetails.value = true
  try {
    const fresh = await TeamsV2Service.getTeamByIdOrCode(props.team.id ?? props.team.code)
    applyTeamToForm(normalizeTeamDto(fresh))
  } catch {
    // keep table row snapshot if single GET fails
  } finally {
    loadingDetails.value = false
  }
}

// watch(
//   () => [props.visible, props.team],
//   ([vis]) => {
//     if (vis) hydrateDialog()
//   },
//   { immediate: true }
// )
// Gene - Dec, 14, 2026: clear team form state when dialog closes
watch(
  () => [props.visible, props.team],
  ([vis]) => {
    if (vis) hydrateDialog()
    else resetFormState()
  },
  { immediate: true }
)

const addSelectedUser = (userId) => {
  const id = Number(userId)
  pendingUserToAdd.value = null
  if (!id || membersList.value.some(m => Number(m.userId) === id)) return
  const user = teamsStore.usersById.get(id)
  membersList.value.push({
    userId: id,
    fullName: user?.fullName || user?.email || `User #${id}`,
    email: user?.email || '',
    accessLevelName: user?.accessLevelName || '',
    roleInTeam: form.leaderUserId === id ? 'LEAD' : 'MEMBER'
  })
}

const onLeaderChange = (leaderId) => {
  const id = Number(leaderId)
  if (!id) return
  const existing = membersList.value.find(m => Number(m.userId) === id)
  if (existing) {
    existing.roleInTeam = 'LEAD'
  } else {
    addSelectedUser(id)
  }
}

const removeMemberRow = (userId) => {
  const id = Number(userId)
  membersList.value = membersList.value.filter(m => Number(m.userId) !== id)
  if (Number(form.leaderUserId) === id) {
    form.leaderUserId = null
  }
}

const validateForm = () => {
  clearErrors()
  if (!String(form.name || '').trim()) fieldErrors.name = 'Team name is required.'
  if (!normalizeTeamType(form.teamType)) fieldErrors.teamType = 'Department / team type is required.'
  const codeErr = validateTeamCode(form.code)
  if (codeErr) fieldErrors.code = codeErr
  const colorErr = validateStatusColor(form.color)
  if (colorErr) fieldErrors.color = colorErr
  return Object.keys(fieldErrors).length === 0
}

const onVisibleChange = (val) => {
  if (!val && saving.value) return
  emit('update:visible', val)
}

const close = () => {
  if (saving.value) return
  emit('update:visible', false)
}

const submitForm = async () => {
  if (saving.value || !validateForm()) return
  saving.value = true
  try {
    // if (isEditing.value) {
    //   await teamsStore.updateTeam(props.team, { ...form }, membersList.value)
    //   toast.add({ severity: 'success', summary: 'Team updated', detail: form.name, life: 2500 })
    // } else {
    //   await teamsStore.createTeam({ ...form, members: membersList.value })
    //   toast.add({ severity: 'success', summary: 'Team created', detail: form.name, life: 2500 })
    // }
    // emit('saved')
    // emit('update:visible', false)
    // Gene - Dec, 14, 2026: reset team form and members right after save
    const savedName = form.name
    if (isEditing.value) {
      await teamsStore.updateTeam(props.team, { ...form }, membersList.value)
      toast.add({ severity: 'success', summary: 'Team updated', detail: savedName, life: 2500 })
    } else {
      await teamsStore.createTeam({ ...form, members: membersList.value })
      toast.add({ severity: 'success', summary: 'Team created', detail: savedName, life: 2500 })
    }
    resetFormState()
    emit('saved')
    emit('update:visible', false)
  } catch (err) {
    const parsed = parseTeamsApiError(err)
    formError.value = parsed.message
    Object.assign(fieldErrors, parsed.fieldErrors)
  } finally {
    saving.value = false
  }
}
</script>
