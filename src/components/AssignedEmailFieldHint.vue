<!-- Gene - Dec, 5, 2026: inline info and duplicate-email warning for Assigned Email pickers -->
<template>
  <div
    v-if="selectedDuplicateGroup"
    class="alert alert-warning py-1.5 px-2.5 mt-1.5 mb-0 small rounded-3 d-flex align-items-start gap-2 sfa-tracker-assigned-email-dup-warning"
    role="status"
  >
    <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
    <div>
      <strong>Duplicate email ({{ selectedDuplicateGroup.count }} users):</strong>
      {{ selectedDuplicateGroup.email }} is shared by
      <strong>{{ selectedDuplicateGroup.users.map(u => u.name).join(', ') }}</strong>.
      Only 1 entry per email is shown because assignments sync to the app by email.
      Assigning a shared email may sync to the wrong user's app. Give each user a unique email in Users.
      <button
        v-if="canManageUsers"
        type="button"
        class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset ms-1"
        @click="emit('open-users', selectedDuplicateGroup.email)"
      >
        Review in Users
      </button>
    </div>
  </div>

  <!--
  <div
    v-else
    class="mt-1 small text-secondary d-flex align-items-start gap-1.5 sfa-tracker-assigned-email-info"
  >
  -->
  <!-- Gene - Dec, 5, 2026: warn when assigned email matches only inactive users or no /Users account -->
  <div
    v-else-if="hasUsersLoaded && emailStatus.allInactive"
    class="alert alert-warning py-1.5 px-2.5 mt-1.5 mb-0 small rounded-3 d-flex align-items-start gap-2 sfa-tracker-assigned-email-inactive-warning"
    role="status"
  >
    <i class="pi pi-user-minus mt-0.5 flex-shrink-0" aria-hidden="true"></i>
    <div>
      <strong>Inactive user account:</strong>
      {{ selectedEmail }} belongs only to inactive user(s) ({{ emailStatus.inactiveUsers.map(u => u.name).join(', ') }}).
      This assignment may not sync to an active field app.
      <button
        v-if="canManageUsers"
        type="button"
        class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset ms-1"
        @click="emit('open-users', selectedEmail)"
      >
        Review in Users
      </button>
    </div>
  </div>

  <div
    v-else-if="hasUsersLoaded && !emailStatus.isEmpty && emailStatus.isUnmatched"
    class="alert alert-warning py-1.5 px-2.5 mt-1.5 mb-0 small rounded-3 d-flex align-items-start gap-2 sfa-tracker-assigned-email-unmatched-warning"
    role="status"
  >
    <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
    <div>
      <strong>No matching user account:</strong>
      {{ selectedEmail }} does not match any account in Users, so this ticket will not sync to any technician's app.
      <button
        v-if="canManageUsers"
        type="button"
        class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset ms-1"
        @click="emit('open-users', '')"
      >
        Review in Users
      </button>
    </div>
  </div>

  <div
    v-else
    class="mt-1 small text-secondary d-flex align-items-start gap-1.5 sfa-tracker-assigned-email-info"
  >
    <i class="pi pi-info-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
    <div>
      Only 1 entry per unique email is shown so assignments sync to the right user's app.
      <template v-if="groups.length > 0">
        <span class="text-warning-emphasis fw-medium">
          Duplicate emails detected ({{ summary.hiddenUserCount }} {{ summary.hiddenUserCount === 1 ? 'user' : 'users' }} hidden: {{ sampleDuplicateEmails }}<template v-if="extraDuplicateCount > 0"> +{{ extraDuplicateCount }} more</template>).
        </span>
        <button
          v-if="canManageUsers"
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset ms-1"
          @click="emit('open-users', groups.length === 1 ? groups[0].email : '')"
        >
          Review in Users
        </button>
      </template>
    </div>
  </div>

  <!-- Gene - Dec, 5, 2026: warn when an active/scheduled ticket has no technician assigned -->
  <div
    v-if="unassignedWarning.show"
    class="alert alert-warning py-1.5 px-2.5 mt-1.5 mb-0 small rounded-3 d-flex align-items-start gap-2 sfa-tracker-unassigned-dispatch-warning"
    role="status"
  >
    <i class="pi pi-user-plus mt-0.5 flex-shrink-0" aria-hidden="true"></i>
    <div>
      <strong>No technician assigned:</strong>
      {{ unassignedWarning.message }}
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { findDuplicateEmailGroup, summarizeDuplicateUserEmails } from '../utils/userEmailDuplicates'
// Gene - Dec, 5, 2026: check inactive/unmatched assignee emails and unassigned active dispatch status
import { resolveAssignedEmailStatus, getUnassignedDispatchWarning } from '../utils/userAssignmentGuards'

/*
const props = defineProps({
  selectedEmail: {
    type: String,
    default: ''
  },
  groups: {
    type: Array,
    default: () => []
  },
  canManageUsers: {
    type: Boolean,
    default: false
  }
})
*/
const props = defineProps({
  selectedEmail: {
    type: String,
    default: ''
  },
  groups: {
    type: Array,
    default: () => []
  },
  canManageUsers: {
    type: Boolean,
    default: false
  },
  users: {
    type: Array,
    default: () => []
  },
  dispatchStatus: {
    type: String,
    default: ''
  },
  endpoint: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['open-users'])

const selectedDuplicateGroup = computed(() => findDuplicateEmailGroup(props.groups, props.selectedEmail))
const hasUsersLoaded = computed(() => Array.isArray(props.users) && props.users.length > 0)
const emailStatus = computed(() => resolveAssignedEmailStatus({
  email: props.selectedEmail,
  users: props.users,
  duplicateGroups: props.groups
}))
const unassignedWarning = computed(() => getUnassignedDispatchWarning({
  endpoint: props.endpoint,
  status: props.dispatchStatus,
  visitStatus: props.dispatchStatus,
  assignedEmail: props.selectedEmail
}))
const summary = computed(() => summarizeDuplicateUserEmails(props.groups))
const sampleDuplicateEmails = computed(() => (
  (Array.isArray(props.groups) ? props.groups : []).slice(0, 2).map(g => g.email).join(', ')
))
const extraDuplicateCount = computed(() => (
  Math.max(0, (Array.isArray(props.groups) ? props.groups.length : 0) - 2)
))
</script>
