<template>
  <Dialog
    :visible="open"
    modal
    :header="dialogHeader"
    :style="{ width: '94vw', maxWidth: '720px' }"
    :closable="!saving"
    @update:visible="onVisibleChange"
  >
    <div class="d-flex flex-column gap-3">
      <div v-if="subtitle" class="small text-secondary">
        {{ subtitle }}
      </div>

      <div v-if="loading" class="py-4 text-center small text-secondary">
        <i class="pi pi-spin pi-spinner me-2"></i>Loading current assignments...
      </div>

      <template v-else>
        <div
          v-if="loadError"
          class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-center justify-content-between gap-2"
          role="alert"
        >
          <span>{{ loadError }}</span>
          <Button type="button" label="Retry" size="small" severity="danger" text @click="loadCurrent" />
        </div>

        <div
          v-if="legacyNotice"
          class="alert alert-info py-2 px-3 mb-0 small d-flex align-items-center gap-2"
          role="status"
        >
          <i class="pi pi-info-circle flex-shrink-0" aria-hidden="true"></i>
          <span>{{ legacyNotice }}</span>
        </div>

        <WorkAssigneePicker
          v-model="draftAssignees"
          :disabled="readOnly || saving"
        />

        <div v-if="saveError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ saveError }}
        </div>
      </template>
    </div>

    <template #footer>
      <div class="d-flex justify-content-end gap-2 w-100">
        <Button type="button" label="Cancel" severity="secondary" text :disabled="saving" @click="close" />
        <Button
          v-if="!readOnly"
          type="button"
          :label="saveButtonLabel"
          icon="pi pi-check"
          :loading="saving"
          :disabled="loading"
          @click="save"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup>
// Gene - Dec, 13, 2026: modal dialog for viewing and updating Job Order / Service Order assignees
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import { useToast } from 'primevue/usetoast'
import WorkAssigneePicker from './WorkAssigneePicker.vue'
import { useTeamsStore } from '../stores/teams'
import { buildEntityAssignmentsPayload, parseTeamsApiError } from '../services/teams'

const props = defineProps({
  open: { type: Boolean, default: false },
  entityType: { type: String, default: 'JOB_ORDER' },
  entityId: { type: [Number, String], default: '' },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  readOnly: { type: Boolean, default: false }
})

const emit = defineEmits(['update:open', 'saved'])

const toast = useToast()
const teamsStore = useTeamsStore()

const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const currentData = ref(null)
const draftAssignees = ref([])

const dialogHeader = computed(() => {
  if (props.title) return props.title
  const kind = props.entityType === 'SERVICE_ORDER' ? 'Service Order' : 'Job Order'
  return props.entityId ? `Assign ${kind} #${props.entityId}` : `Assign ${kind}`
})

const legacyNotice = computed(() => {
  if (!currentData.value) return ''
  if (currentData.value.assignees.length === 0 && currentData.value.assignedEmail) {
    return `Currently routed by legacy email (${currentData.value.assignedEmail}). Pick a team or user below to replace it.`
  }
  return ''
})

const saveButtonLabel = computed(() =>
  draftAssignees.value.length === 0 ? 'Save (Unassigned)' : `Save Assignment (${draftAssignees.value.length})`
)

const hydrateFromResponse = (res) => {
  currentData.value = res
  const list = (res?.assignees || []).map(a => ({
    type: a.assigneeType,
    id: a.assigneeType === 'TEAM' ? a.teamId : a.userId,
    isPrimary: Boolean(a.isPrimary)
  }))
  draftAssignees.value = buildEntityAssignmentsPayload(list).assignees
}

const loadCurrent = async () => {
  if (!props.entityId) return
  loading.value = true
  loadError.value = ''
  saveError.value = ''
  try {
    const [, res] = await Promise.all([
      teamsStore.loadAssignmentOptions(),
      teamsStore.fetchEntityAssignments(props.entityType, props.entityId)
    ])
    hydrateFromResponse(res)
  } catch (err) {
    loadError.value = parseTeamsApiError(err).message
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.open, props.entityType, props.entityId],
  ([isOpen]) => {
    if (isOpen && props.entityId) loadCurrent()
  },
  { immediate: true }
)

const onVisibleChange = (val) => {
  if (!val && saving.value) return
  emit('update:open', val)
}

const close = () => {
  if (saving.value) return
  emit('update:open', false)
}

const save = async () => {
  if (props.readOnly || saving.value || !props.entityId) return
  saving.value = true
  saveError.value = ''
  try {
    const res = await teamsStore.saveEntityAssignments(props.entityType, props.entityId, draftAssignees.value)
    toast.add({
      severity: 'success',
      summary: 'Assignments updated',
      detail: res.assignees.length
        ? `${res.assignees.length} assignee(s) saved`
        : 'All assignees cleared',
      life: 2500
    })
    emit('saved', res)
    emit('update:open', false)
  } catch (err) {
    saveError.value = parseTeamsApiError(err).message
  } finally {
    saving.value = false
  }
}
</script>
