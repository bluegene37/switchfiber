<!-- Gene - Dec, 5, 2026: warning banner shown above the table when user records share an email -->
<template>
  <div
    v-if="groups.length > 0 && !dismissed"
    class="alert alert-warning d-flex flex-column gap-2 py-2 px-3 mb-2 small rounded-3 sfa-tracker-duplicate-email-notice"
    role="status"
  >
    <div class="d-flex align-items-start gap-2 flex-wrap flex-sm-nowrap">
      <i class="pi pi-exclamation-triangle mt-1 flex-shrink-0" aria-hidden="true"></i>

      <div class="flex-grow-1">
        <span v-if="isUsersTable">
          <strong>{{ summary.groupCount === 1 ? 'Duplicate email detected:' : `${summary.groupCount} duplicate emails detected:` }}</strong>
          {{ summary.affectedUserCount }} user accounts share an email address. Only the first user per email appears in Assigned Email dropdowns.
        </span>
        <span v-else>
          <strong>{{ summary.groupCount === 1 ? 'Duplicate user email detected:' : `${summary.groupCount} duplicate user emails detected:` }}</strong>
          {{ summary.affectedUserCount }} users share the same email address, so
          {{ summary.hiddenUserCount }} {{ summary.hiddenUserCount === 1 ? 'user' : 'users' }} will not appear in the Assigned Email dropdown.
        </span>

        <div class="d-inline-flex flex-wrap align-items-center gap-1.5 ms-sm-1 mt-1 mt-sm-0">
          <template v-for="group in inlineGroups" :key="group.key">
            <button
              v-if="isUsersTable || canManageUsers"
              type="button"
              class="btn btn-sm py-0 px-2 rounded-pill border border-warning border-opacity-50 bg-body text-body fw-medium"
              style="font-size: 0.75rem; line-height: 1.4;"
              :title="isUsersTable ? `Filter table by ${group.email}` : `Open Users filtered by ${group.email}`"
              @click="onSelectEmail(group.email)"
            >
              {{ group.email }} ({{ group.count }})
            </button>
            <span
              v-else
              class="badge rounded-pill border border-warning border-opacity-25 bg-warning bg-opacity-15 text-warning-emphasis fw-medium"
            >
              {{ group.email }} ({{ group.count }})
            </span>
          </template>
          <span v-if="extraGroupCount > 0" class="fw-semibold text-warning-emphasis">
            +{{ extraGroupCount }} more
          </span>
        </div>
      </div>

      <div class="d-flex align-items-center gap-2 flex-shrink-0 ms-auto">
        <button
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset"
          @click="showDetails = !showDetails"
        >
          {{ showDetails ? 'Hide details' : 'Show details' }}
        </button>
        <button
          v-if="!isUsersTable && canManageUsers"
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset"
          @click="emit('open-users', groups.length === 1 ? groups[0].email : '')"
        >
          Review in Users
        </button>
        <button
          type="button"
          class="btn-close btn-sm"
          aria-label="Dismiss duplicate email warning"
          @click="dismissed = true"
        ></button>
      </div>
    </div>

    <div
      v-if="showDetails"
      class="border-top border-warning-subtle pt-2 d-flex flex-column gap-1.5"
    >
      <div
        v-for="group in groups"
        :key="`detail-${group.key}`"
        class="d-flex flex-column gap-0.5"
      >
        <div class="d-flex flex-wrap align-items-center gap-2">
          <button
            v-if="isUsersTable || canManageUsers"
            type="button"
            class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset font-monospace"
            @click="onSelectEmail(group.email)"
          >
            {{ group.email }}
          </button>
          <code v-else class="text-reset fw-semibold">{{ group.email }}</code>
          <span class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25 fw-semibold">
            {{ group.count }} users
          </span>
        </div>
        <div class="text-warning-emphasis">
          Shown in dropdown: <strong>{{ group.primaryUser?.name }}</strong>.
          Hidden ({{ group.hiddenUsers.length }}): {{ group.hiddenUsers.map(u => u.name).join(', ') }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { summarizeDuplicateUserEmails } from '../utils/userEmailDuplicates'

const props = defineProps({
  groups: {
    type: Array,
    default: () => []
  },
  isUsersTable: {
    type: Boolean,
    default: false
  },
  canManageUsers: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['filter-email', 'open-users'])

const dismissed = ref(false)
const showDetails = ref(false)

const groupsSignature = computed(() => (
  (Array.isArray(props.groups) ? props.groups : [])
    .map(g => `${g?.key || ''}:${g?.count || 0}`)
    .join('|')
))

watch(groupsSignature, () => {
  dismissed.value = false
})

const summary = computed(() => summarizeDuplicateUserEmails(props.groups))
const inlineGroups = computed(() => (Array.isArray(props.groups) ? props.groups.slice(0, 3) : []))
const extraGroupCount = computed(() => Math.max(0, (Array.isArray(props.groups) ? props.groups.length : 0) - 3))

const onSelectEmail = (email) => {
  if (props.isUsersTable) {
    emit('filter-email', email)
    return
  }
  if (props.canManageUsers) {
    emit('open-users', email)
  }
}
</script>
