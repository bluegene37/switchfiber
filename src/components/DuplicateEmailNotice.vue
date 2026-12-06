<!-- Gene - Dec, 5, 2026: warning banner shown above the table when user records share an email -->
<!--
<template>
  <div
    v-if="groups.length > 0 && !dismissed"
    class="alert alert-warning d-flex flex-column gap-2 py-2 px-3 mb-2 small rounded-3 sfa-tracker-duplicate-email-notice"
    role="status"
  >
-->
<!-- Gene - Dec, 5, 2026: wrap duplicate email and missing email notices together above the table -->
<template>
  <div
    v-if="(groups.length > 0 && !dismissed) || (isUsersTable && missingEmailUsers.length > 0 && !missingDismissed)"
    class="d-flex flex-column gap-2 mb-2 sfa-tracker-user-notices"
  >
  <div
    v-if="groups.length > 0 && !dismissed"
    class="alert alert-warning d-flex flex-column gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-duplicate-email-notice"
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
            <!--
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
            -->
            <!-- Gene - Dec, 6, 2026: keep old :title comment outside button tag so it doesn't break attributes -->
            <button
              v-if="isUsersTable || canManageUsers"
              type="button"
              class="btn btn-sm py-0 px-2 rounded-pill border border-warning border-opacity-50 bg-body text-body fw-medium"
              style="font-size: 0.75rem; line-height: 1.4;"
              :title="(isUsersTable && !isCrossScopeGroup(group)) ? `Filter table by ${group.email}` : `Open Users filtered by ${group.email}`"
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

  <!-- Gene - Dec, 5, 2026: warn above Users/Tech when active accounts have no email address -->
  <div
    v-if="isUsersTable && missingEmailUsers.length > 0 && !missingDismissed"
    class="alert alert-warning d-flex flex-column gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-missing-email-notice"
    role="status"
  >
    <div class="d-flex align-items-start gap-2 flex-wrap flex-sm-nowrap">
      <i class="pi pi-envelope mt-1 flex-shrink-0" aria-hidden="true"></i>
      <div class="flex-grow-1">
        <strong>{{ missingEmailUsers.length }} active {{ missingEmailUsers.length === 1 ? 'user has' : 'users have' }} no email:</strong>
        These accounts will not appear in Assigned Email dropdowns for Job Orders or Service Orders.
        <div class="d-inline-flex flex-wrap align-items-center gap-1.5 ms-sm-1 mt-1 mt-sm-0">
          <button
            v-for="u in inlineMissingUsers"
            :key="`missing-${u.id || u.username || u.name}`"
            type="button"
            class="btn btn-sm py-0 px-2 rounded-pill border border-warning border-opacity-50 bg-body text-body fw-medium"
            style="font-size: 0.75rem; line-height: 1.4;"
            :title="`Filter table by ${u.username || u.name}`"
            @click="emit('filter-email', u.username || u.name)"
          >
            {{ u.name }}
          </button>
          <span v-if="extraMissingCount > 0" class="fw-semibold text-warning-emphasis">
            +{{ extraMissingCount }} more
          </span>
        </div>
      </div>

      <div class="d-flex align-items-center gap-2 flex-shrink-0 ms-auto">
        <button
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset"
          @click="showMissingDetails = !showMissingDetails"
        >
          {{ showMissingDetails ? 'Hide details' : 'Show details' }}
        </button>
        <button
          type="button"
          class="btn-close btn-sm"
          aria-label="Dismiss missing email warning"
          @click="missingDismissed = true"
        ></button>
      </div>
    </div>

    <div
      v-if="showMissingDetails"
      class="border-top border-warning-subtle pt-2 d-flex flex-wrap gap-1.5"
    >
      <button
        v-for="u in missingEmailUsers"
        :key="`missing-detail-${u.id || u.username || u.name}`"
        type="button"
        class="btn btn-sm py-0 px-2 rounded-pill border border-warning border-opacity-25 bg-body text-body fw-medium"
        style="font-size: 0.75rem;"
        @click="emit('filter-email', u.username || u.name)"
      >
        {{ u.name }}<span v-if="u.username && u.username !== u.name" class="text-secondary ms-1">({{ u.username }})</span>
      </button>
    </div>
  </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
// import { summarizeDuplicateUserEmails } from '../utils/userEmailDuplicates'
// Gene - Dec, 5, 2026: check cross-scope duplicate groups when /tech filters Users
import { findDuplicateEmailGroup, summarizeDuplicateUserEmails } from '../utils/userEmailDuplicates'
import { shouldRouteDuplicateEmailToAllUsers } from '../utils/userAssignmentGuards'

/*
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
*/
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
  },
  scopedUsers: {
    type: Array,
    default: null
  },
  missingEmailUsers: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['filter-email', 'open-users'])

const dismissed = ref(false)
const showDetails = ref(false)
const missingDismissed = ref(false)
const showMissingDetails = ref(false)

const groupsSignature = computed(() => (
  (Array.isArray(props.groups) ? props.groups : [])
    .map(g => `${g?.key || ''}:${g?.count || 0}`)
    .join('|')
))

watch(groupsSignature, () => {
  dismissed.value = false
})

const missingSignature = computed(() => (
  (Array.isArray(props.missingEmailUsers) ? props.missingEmailUsers : [])
    .map(u => `${u?.id ?? ''}:${u?.name ?? ''}`)
    .join('|')
))

watch(missingSignature, () => {
  missingDismissed.value = false
})

const summary = computed(() => summarizeDuplicateUserEmails(props.groups))
const inlineGroups = computed(() => (Array.isArray(props.groups) ? props.groups.slice(0, 3) : []))
const extraGroupCount = computed(() => Math.max(0, (Array.isArray(props.groups) ? props.groups.length : 0) - 3))
const inlineMissingUsers = computed(() => (Array.isArray(props.missingEmailUsers) ? props.missingEmailUsers.slice(0, 3) : []))
const extraMissingCount = computed(() => Math.max(0, (Array.isArray(props.missingEmailUsers) ? props.missingEmailUsers.length : 0) - 3))

const isCrossScopeGroup = (group) => (
  props.isUsersTable &&
  Array.isArray(props.scopedUsers) &&
  shouldRouteDuplicateEmailToAllUsers({ group, scopedUsers: props.scopedUsers })
)

/*
const onSelectEmail = (email) => {
  if (props.isUsersTable) {
    emit('filter-email', email)
    return
  }
  if (props.canManageUsers) {
    emit('open-users', email)
  }
}
*/
const onSelectEmail = (email) => {
  if (props.isUsersTable) {
    if (Array.isArray(props.scopedUsers)) {
      const group = findDuplicateEmailGroup(props.groups, email)
      if (shouldRouteDuplicateEmailToAllUsers({ group, scopedUsers: props.scopedUsers }) && props.canManageUsers) {
        emit('open-users', email)
        return
      }
    }
    emit('filter-email', email)
    return
  }
  if (props.canManageUsers) {
    emit('open-users', email)
  }
}
</script>
