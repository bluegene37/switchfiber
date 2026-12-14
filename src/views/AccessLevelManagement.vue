<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-access-level">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-access-level-header">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Access Level & Menu Management</h1>
        <p class="small text-secondary mt-1 mb-0">Select an Access Level on the left to toggle live menu permissions on the right.</p>
      </div>
    </div>

    <!-- Gene - Dec, 5, 2026: surface unmatched or unresolved menu diagnostics from usePermissions -->
    <div
      v-if="hasMenuDiagnostics"
      class="alert alert-warning d-flex flex-column gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-access-level-diagnostics"
      role="status"
    >
      <div class="d-flex align-items-start gap-2 flex-wrap flex-sm-nowrap">
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <div class="flex-grow-1">
          <strong>Menu permission diagnostics:</strong>
          <span v-if="unmatchedServerMenus.length > 0">
            {{ unmatchedServerMenus.length }} server menu(s) did not match any app screen
          </span>
          <span v-if="unmatchedServerMenus.length > 0 && unresolvedMenuCodes.length > 0"> and </span>
          <span v-if="unresolvedMenuCodes.length > 0">
            {{ unresolvedMenuCodes.length }} screen(s) are not yet seeded in <code>/api/Menus</code>
          </span>.
        </div>
        <div class="d-flex align-items-center gap-2 flex-shrink-0 ms-auto">
          <button
            type="button"
            class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset"
            @click="showDiagnosticsDetails = !showDiagnosticsDetails"
          >
            {{ showDiagnosticsDetails ? 'Hide details' : 'Show details' }}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset"
            :disabled="isSyncingMenuCodes"
            @click="syncMenuCodes"
          >
            Sync Codes
          </button>
          <!-- Gene - Dec, 12, 2026: allow seeding missing leaf menus straight from the diagnostics banner -->
          <button
            v-if="unresolvedMenuCodes.length > 0"
            type="button"
            class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset sfa-tracker-seed-missing-menus-btn"
            :disabled="isSeedingMenus"
            @click="handleSeedMissingMenus"
          >
            {{ isSeedingMenus ? 'Seeding…' : 'Seed Missing Menus' }}
          </button>
        </div>
      </div>

      <div
        v-if="showDiagnosticsDetails"
        class="border-top border-warning-subtle pt-2 d-flex flex-column gap-1"
      >
        <div v-if="unmatchedServerMenus.length > 0">
          <strong>Unmatched /api/Menus names:</strong>
          {{ unmatchedServerMenus.join(', ') }}
        </div>
        <div v-if="unresolvedMenuCodes.length > 0">
          <strong>Unresolved app screens:</strong>
          {{ unresolvedMenuCodes.join(', ') }}
        </div>
      </div>
    </div>

    <!-- 2 Column Screen: Left = Access Level API, Right = Menu API -->
    <div class="row g-4">
      <!-- Left Column: Access Level Table -->
      <div class="col-12 col-xl-6 sfa-tracker-access-level-roles-card">
        <div class="card shadow-sm border-0 rounded-4 overflow-hidden h-100 bg-body">
          <div class="card-header bg-body border-bottom p-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div class="d-flex align-items-center gap-2">
              <i class="pi pi-shield text-primary fs-5"></i>
              <h5 class="fw-bold text-body mb-0">Access Level</h5>
            </div>
            <!-- Gene - Oct 13, 2026: Added Sync Codes button for Access Levels -->
            <div class="d-flex align-items-center gap-2">
              <Button 
                label="Sync Codes" 
                icon="pi pi-sync" 
                class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-3 shadow-xs" 
                :loading="isSyncingAccessLevelCodes" 
                @click="syncAccessLevelCodes" 
                v-tooltip.top="'Sync access level names with codes via backend API'" 
              />
              <Button 
                v-if="canAddAccessLevel"
                label="Create Access Level" 
                icon="pi pi-plus" 
                class="p-button-primary p-button-sm rounded-3 px-3.5 shadow-xs" 
                @click="openCreateAccessLevel" 
              />
            </div>
          </div>
          <div class="card-body p-3">
            <DynamicApiTable 
              ref="accessLevelTableRef"
              endpoint="AccessLevel"
              :show-top-bar="false"
              hide-create-button
              auto-select-first-row
              @row-select="handleAccessLevelSelect"
              @row-unselect="handleAccessLevelUnselect"
            />
          </div>
        </div>
      </div>

      <!-- Right Column: Menu List Table -->
      <div class="col-12 col-xl-6 sfa-tracker-access-level-menus-card">
        <div class="card shadow-sm border-0 rounded-4 overflow-hidden h-100 bg-body">
          <div class="card-header bg-body border-bottom p-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div class="d-flex align-items-center gap-2">
              <i class="pi pi-list text-primary fs-5"></i>
              <h5 class="fw-bold text-body mb-0 me-1">Menu List</h5>
            </div>
            <!-- Gene - Oct 13, 2026: Added Sync Codes button for Menu List -->
            <div class="d-flex align-items-center gap-2">
              <Button 
                label="Sync Codes" 
                icon="pi pi-sync" 
                class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-3 shadow-xs" 
                :loading="isSyncingMenuCodes" 
                @click="syncMenuCodes" 
                v-tooltip.top="'Sync menu names with first-letter codes via backend API'" 
              />
              <Button 
                v-if="canAddMenu"
                label="Create Menu" 
                icon="pi pi-plus" 
                class="p-button-primary p-button-sm rounded-3 px-3.5 shadow-xs" 
                @click="openCreateMenu" 
              />
            </div>
          </div>
          <div class="card-body p-3">
            <DynamicApiTable 
              ref="menuTableRef"
              endpoint="Menus" 
              :show-top-bar="false"
              hide-create-button
              :selected-access-level="selectedAccessLevel"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
/*
import { ref } from 'vue'
import Button from 'primevue/button'
import DynamicApiTable from '../components/DynamicApiTable.vue'
*/
// Gene - Dec, 5, 2026: pull unmatched/unresolved menu diagnostics from usePermissions
// import { ref, computed } from 'vue'
// import Button from 'primevue/button'
// import DynamicApiTable from '../components/DynamicApiTable.vue'
// import { usePermissions } from '../composables/usePermissions'
//
// const { unmatchedServerMenus, unresolvedMenuCodes } = usePermissions()
// Gene - Dec, 12, 2026: wire seedMissingMenus action and toast feedback into diagnostics banner
import { ref, computed } from 'vue'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import DynamicApiTable from '../components/DynamicApiTable.vue'
import { usePermissions } from '../composables/usePermissions'
import { useAuthStore } from '../stores/auth'
import { useMenuTableSettingsStore } from '../stores/menuTableSettings'
import { CrudService } from '../services/crud'
import { seedMissingMenus } from '../utils/menuSeeder'

const toast = useToast()
const authStore = useAuthStore()
const menuTableSettingsStore = useMenuTableSettingsStore()
const canAddAccessLevel = computed(() =>
  menuTableSettingsStore.getCrudPermissions({ endpoint: 'AccessLevel', routePath: '/access_level' }).canAdd
)
const canAddMenu = computed(() =>
  menuTableSettingsStore.getCrudPermissions({ endpoint: 'Menus', routePath: '/menu' }).canAdd
)
const { unmatchedServerMenus, unresolvedMenuCodes, fetchPermissions } = usePermissions()
const showDiagnosticsDetails = ref(false)
const hasMenuDiagnostics = computed(() => (
  unmatchedServerMenus.value.length > 0 || unresolvedMenuCodes.value.length > 0
))

const selectedAccessLevel = ref(null)
const accessLevelTableRef = ref(null)
const menuTableRef = ref(null)

const handleAccessLevelSelect = (row) => {
  if (!row) {
    selectedAccessLevel.value = null
    return
  }
  selectedAccessLevel.value = { ...row }
  console.log('[AccessLevelManagement] Selected Access Level:', selectedAccessLevel.value)
}

const handleAccessLevelUnselect = () => {
  // Deliberately keep the last selection. The DataTable treats a click as a
  // selection toggle and can fire row-unselect in the same tick as row-select,
  // which blanked the menu panel and made the level look unassigned. A blank
  // panel has no use here — the selection only ever moves to another level.
}

const openCreateAccessLevel = () => {
  if (accessLevelTableRef.value) {
    accessLevelTableRef.value.openCreateDialog()
  }
}

const openCreateMenu = () => {
  if (menuTableRef.value) {
    menuTableRef.value.openCreateDialog()
  }
}

// Gene - Oct 13, 2026: Provide sync handlers for Access Level codes and Menu codes
const isSyncingAccessLevelCodes = ref(false)
const isSyncingMenuCodes = ref(false)

const syncAccessLevelCodes = async () => {
  if (accessLevelTableRef.value?.syncAccessLevelCodesViaApi) {
    isSyncingAccessLevelCodes.value = true
    try {
      await accessLevelTableRef.value.syncAccessLevelCodesViaApi()
    } finally {
      isSyncingAccessLevelCodes.value = false
    }
  }
}

const syncMenuCodes = async () => {
  if (menuTableRef.value?.syncMenuCodesViaApi) {
    isSyncingMenuCodes.value = true
    try {
      await menuTableRef.value.syncMenuCodesViaApi()
    } finally {
      isSyncingMenuCodes.value = false
    }
  }
}

// Gene - Dec, 12, 2026: seed missing leaf catalog menus into /api/Menus and reload permissions
const isSeedingMenus = ref(false)

const handleSeedMissingMenus = async () => {
  if (isSeedingMenus.value) return
  isSeedingMenus.value = true
  try {
    // const result = await seedMissingMenus({
    //   listMenus: () => CrudService.list('Menus'),
    //   createMenu: (payload) => CrudService.create('Menus', payload),
    //   loggedInUserId: authStore.user?.id || 1
    // })
    // Gene - Dec, 12, 2026: also grant newly seeded menus to the active user's access level
    const currentLevelId = Number(authStore.user?.accesslevel_id || authStore.user?.accessLevelId || 0)
    const result = await seedMissingMenus({
      listMenus: () => CrudService.list('Menus'),
      createMenu: (payload) => CrudService.create('Menus', payload),
      loggedInUserId: authStore.user?.id || 1,
      grantAccessLevelIds: currentLevelId > 0 ? [currentLevelId] : [],
      listAccessLevelMenus: () => CrudService.list('AccesslevelMenu'),
      createAccessLevelMenu: (payload) => CrudService.create('AccesslevelMenu', payload)
    })
    if (menuTableRef.value?.fetchData) {
      await menuTableRef.value.fetchData()
    }
    await fetchPermissions()
    const createdCount = result.created.length
    const failedCount = result.failed.length
    if (failedCount > 0) {
      toast.add({
        severity: 'warn',
        summary: 'Menu Seed Partial',
        detail: `Added ${createdCount} menu(s); ${failedCount} failed.`,
        life: 5000
      })
    } else {
      toast.add({
        severity: 'success',
        summary: 'Menus Seeded',
        detail: createdCount > 0
          ? `Added ${createdCount} missing menu(s) to /api/Menus.`
          : 'All leaf screens are already seeded in /api/Menus.',
        life: 4000
      })
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Menu Seed Failed',
      detail: err?.message || 'Could not seed missing menus.',
      life: 5000
    })
  } finally {
    isSeedingMenus.value = false
  }
}
</script>
