<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-menu-settings-panel">
    <!-- Section Header + Sub-tabs -->
    <div class="card shadow-sm border-0 rounded-4 p-4 bg-body">
      <div class="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 border-bottom">
        <div class="d-flex align-items-center gap-3">
          <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
            <i class="pi pi-table fs-4"></i>
          </div>
          <div>
            <h5 class="fw-bold text-body mb-1">Menu Table &amp; Field Settings</h5>
            <!--
            <p class="small text-secondary mb-0">
              Control Add/Edit/Delete per menu table by access level, and hide or show fields globally or per user.
            </p>
            -->
            <!-- Gene - Dec, 15, 2026: label Edit permission as Update in menu settings description -->
            <!--
            <p class="small text-secondary mb-0">
              Control Add/Update/Delete per menu table by access level, and hide or show fields globally or per user.
            </p>
            -->
            <!-- Gene - Dec, 15, 2026: update subtitle to cover table columns and form field archiving/visibility -->
            <p class="small text-secondary mb-0">
              Control Add/Update/Delete per menu table, choose table columns, and show, archive, or hide form fields.
            </p>
          </div>
        </div>

        <div class="d-flex align-items-center gap-2 flex-wrap">
          <!--
          <button
            v-if="canManageGlobalMenuSettings"
            type="button"
            class="btn btn-sm rounded-3 px-3 fw-semibold"
            :class="activeTab === 'permissions' ? 'btn-primary text-white shadow-xs' : 'btn-light border text-secondary'"
            @click="activeTab = 'permissions'"
          >
            <i class="pi pi-shield me-1.5"></i>Table Permissions (A/E/D)
          </button>
          -->
          <!-- Gene - Dec, 15, 2026: rename Table Permissions tab from A/E/D to A/U/D -->
          <!-- <button
            v-if="canManageGlobalMenuSettings"
            type="button"
            class="btn btn-sm rounded-3 px-3 fw-semibold"
            :class="activeTab === 'permissions' ? 'btn-primary text-white shadow-xs' : 'btn-light border text-secondary'"
            @click="activeTab = 'permissions'"
          >
            <i class="pi pi-shield me-1.5"></i>Table Permissions (A/U/D)
          </button> -->
          <!-- Gene - Dec, 15, 2026: add bg-body-tertiary to inactive tab buttons for dark mode contrast -->
          <button
            v-if="canManageGlobalMenuSettings"
            type="button"
            class="btn btn-sm rounded-3 px-3 fw-semibold"
            :class="activeTab === 'permissions' ? 'btn-primary text-white shadow-xs' : 'btn-light bg-body-tertiary border text-secondary'"
            @click="activeTab = 'permissions'"
          >
            <i class="pi pi-shield me-1.5"></i>Table Permissions (A/U/D)
          </button>
          <!--
          <button
            type="button"
            class="btn btn-sm rounded-3 px-3 fw-semibold"
            :class="activeTab === 'fields' ? 'btn-primary text-white shadow-xs' : 'btn-light border text-secondary'"
            @click="activeTab = 'fields'"
          >
            <i class="pi pi-eye me-1.5"></i>Field Visibility (Hide / Show)
          </button>
          -->
          <!-- Gene - Dec, 15, 2026: distinguish Table Columns visibility from the new Form Fields customization tab -->
          <button
            type="button"
            class="btn btn-sm rounded-3 px-3 fw-semibold"
            :class="activeTab === 'fields' ? 'btn-primary text-white shadow-xs' : 'btn-light bg-body-tertiary border text-secondary'"
            @click="activeTab = 'fields'"
          >
            <i class="pi pi-eye me-1.5"></i>Table Columns (Hide / Show)
          </button>
          <button
            type="button"
            class="btn btn-sm rounded-3 px-3 fw-semibold sfa-tracker-menu-settings-form-fields-tab"
            :class="activeTab === 'form-fields' ? 'btn-primary text-white shadow-xs' : 'btn-light bg-body-tertiary border text-secondary'"
            @click="activeTab = 'form-fields'"
          >
            <i class="pi pi-sliders-h me-1.5"></i>Form Fields (Active / Archive / Hide)
          </button>
        </div>
      </div>

      <!-- TAB 1: Per-Menu Table Add / Edit / Delete by Access Level -->
      <div v-if="activeTab === 'permissions' && canManageGlobalMenuSettings" class="pt-3 d-flex flex-column gap-3">
        <div class="row g-3 align-items-end">
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-secondary mb-1">Access Level</label>
            <Select
              v-model="selectedAccessLevelId"
              :options="accessLevelOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Select Access Level..."
              :loading="loadingAccessLevels"
              class="w-100"
            />
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-secondary mb-1">Filter Menu Tables</label>
            <InputText
              v-model="tableSearch"
              placeholder="Search table or endpoint..."
              class="w-100 p-inputtext-sm"
            />
          </div>
        </div>

        <div
          v-if="isSelectedLevelSuperAdmin"
          class="alert alert-info d-flex align-items-center gap-2 py-2 px-3 mb-0 small rounded-3"
          role="status"
        >
          <i class="pi pi-lock flex-shrink-0"></i>
          <!-- <span><strong>Super Admin</strong> always has full Add, Edit, and Delete access across all menu tables.</span> -->
          <!-- Gene - Dec, 15, 2026: use Update wording in Super Admin notice -->
          <span><strong>Super Admin</strong> always has full Add, Update, and Delete access across all menu tables.</span>
        </div>

        <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
          <span class="small text-secondary">
            Showing {{ filteredTableRows.length }} of {{ MENU_TABLE_CATALOG.length }} menu tables
          </span>
          <div class="d-flex align-items-center gap-2">
            <Button
              label="Allow All"
              icon="pi pi-check"
              size="small"
              outlined
              severity="success"
              :disabled="!selectedAccessLevelId || isSelectedLevelSuperAdmin || isSaving"
              @click="applyCrudPresetToFiltered({ add: true, edit: true, delete: true })"
            />
            <Button
              label="View Only"
              icon="pi pi-eye"
              size="small"
              outlined
              severity="secondary"
              :disabled="!selectedAccessLevelId || isSelectedLevelSuperAdmin || isSaving"
              @click="applyCrudPresetToFiltered({ add: false, edit: false, delete: false })"
            />
            <Button
              label="Save Permissions"
              icon="pi pi-save"
              size="small"
              :loading="isSaving"
              :disabled="!selectedAccessLevelId || isSelectedLevelSuperAdmin || isApiDown"
              @click="saveCrudPermissions"
            />
          </div>
        </div>

        <div class="table-responsive border rounded-3">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Menu / Table</th>
                <th class="text-center" style="width: 96px;">Add</th>
                <!-- <th class="text-center" style="width: 96px;">Edit</th> -->
                <!-- Gene - Dec, 15, 2026: rename Edit column header to Update -->
                <th class="text-center" style="width: 96px;">Update</th>
                <th class="text-center" style="width: 96px;">Delete</th>
                <th class="text-center" style="width: 110px;">Mode</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="entry in filteredTableRows" :key="entry.key">
                <td>
                  <!-- <div class="fw-semibold text-body">{{ entry.label }}</div> -->
                  <!-- Gene - Dec, 15, 2026: tag read-only and custom layout tables in Tab 1 -->
                  <div class="d-flex align-items-center gap-1.5 flex-wrap">
                    <span class="fw-semibold text-body">{{ entry.label }}</span>
                    <span
                      v-if="READ_ONLY_TABLE_KEYS.includes(entry.key)"
                      class="badge bg-secondary-subtle text-secondary rounded-pill px-1.5 py-0"
                      style="font-size: 0.62rem;"
                    >Read-only</span>
                    <span
                      v-if="CUSTOM_LAYOUT_TABLE_KEYS.includes(entry.key)"
                      class="badge bg-info-subtle text-info-emphasis rounded-pill px-1.5 py-0"
                      style="font-size: 0.62rem;"
                    >Custom Layout</span>
                  </div>
                  <div class="text-secondary font-monospace" style="font-size: 0.72rem;">
                    {{ entry.endpoint }} &bull; {{ entry.route }}
                  </div>
                </td>
                <td class="text-center">
                  <ToggleSwitch
                    :modelValue="getDraftCrudPerm(entry.key).add"
                    :disabled="isSelectedLevelSuperAdmin"
                    :aria-label="`Allow Add on ${entry.label}`"
                    @update:modelValue="(val) => setDraftCrudPerm(entry.key, 'add', val)"
                  />
                </td>
                <td class="text-center">
                  <!--
                  <ToggleSwitch
                    :modelValue="getDraftCrudPerm(entry.key).edit"
                    :disabled="isSelectedLevelSuperAdmin"
                    :aria-label="`Allow Edit on ${entry.label}`"
                    @update:modelValue="(val) => setDraftCrudPerm(entry.key, 'edit', val)"
                  />
                  -->
                  <!-- Gene - Dec, 15, 2026: update aria-label to Allow Update while keeping edit key -->
                  <ToggleSwitch
                    :modelValue="getDraftCrudPerm(entry.key).edit"
                    :disabled="isSelectedLevelSuperAdmin"
                    :aria-label="`Allow Update on ${entry.label}`"
                    @update:modelValue="(val) => setDraftCrudPerm(entry.key, 'edit', val)"
                  />
                </td>
                <td class="text-center">
                  <ToggleSwitch
                    :modelValue="getDraftCrudPerm(entry.key).delete"
                    :disabled="isSelectedLevelSuperAdmin"
                    :aria-label="`Allow Delete on ${entry.label}`"
                    @update:modelValue="(val) => setDraftCrudPerm(entry.key, 'delete', val)"
                  />
                </td>
                <td class="text-center">
                  <span class="badge rounded-pill" :class="crudModeBadgeClass(entry.key)">
                    {{ crudModeLabel(entry.key) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- TAB 2: Simple Field Visibility (Global / Per User / Always Override) -->
      <!-- <div v-else class="pt-3 d-flex flex-column gap-3"> -->
      <!-- Gene - Dec, 15, 2026: scope Tab 2 explicitly to fields so Tab 3 can manage form fields -->
      <div v-else-if="activeTab === 'fields'" class="pt-3 d-flex flex-column gap-3">
        <div class="row g-3">
          <div class="col-12 col-md-5">
            <label class="form-label small fw-semibold text-secondary mb-1">1. Menu Table</label>
            <Select
              v-model="selectedFieldTableKey"
              :options="tableSelectOptions"
              optionLabel="label"
              optionValue="value"
              filter
              placeholder="Choose menu table..."
              class="w-100"
            />
          </div>

          <div class="col-12 col-md-7">
            <label class="form-label small fw-semibold text-secondary mb-1">2. Rule Scope</label>
            <div v-if="canManageGlobalMenuSettings" class="d-flex flex-wrap gap-2">
              <!-- Gene - Dec, 15, 2026: keep scope buttons readable in dark mode -->
              <!--
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedScope === 'global' ? 'btn-primary text-white' : 'btn-light border text-secondary'"
                @click="selectedScope = 'global'"
              >
                Global (All Users)
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedScope === 'user' ? 'btn-primary text-white' : 'btn-light border text-secondary'"
                @click="selectedScope = 'user'"
              >
                Per User
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedScope === 'override' ? 'btn-warning text-dark' : 'btn-light border text-secondary'"
                @click="selectedScope = 'override'"
              >
                Always Override (Specific User)
              </button>
              -->
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedScope === 'global' ? 'btn-primary text-white' : 'btn-light bg-body-tertiary border text-secondary'"
                @click="selectedScope = 'global'"
              >
                Global (All Users)
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedScope === 'user' ? 'btn-primary text-white' : 'btn-light bg-body-tertiary border text-secondary'"
                @click="selectedScope = 'user'"
              >
                Per User
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedScope === 'override' ? 'btn-warning text-dark' : 'btn-light bg-body-tertiary border text-secondary'"
                @click="selectedScope = 'override'"
              >
                Always Override (Specific User)
              </button>
            </div>
            <div v-else class="d-flex align-items-center gap-2 pt-1">
              <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-3 py-1.5">
                My Fields (Per User)
              </span>
            </div>
          </div>
        </div>

        <div
          v-if="canManageGlobalMenuSettings && (selectedScope === 'user' || selectedScope === 'override')"
          class="row g-3 align-items-end"
        >
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-secondary mb-1">Target User</label>
            <Select
              v-model="selectedTargetUserId"
              :options="userOptions"
              optionLabel="label"
              optionValue="value"
              filter
              placeholder="Select a specific user..."
              :loading="loadingUsers"
              class="w-100"
            />
          </div>
          <div class="col-12 col-md-6">
            <div class="small text-secondary pb-2">
              Precedence: <strong>Always Override &rarr; Per User &rarr; Global &rarr; Default</strong>
            </div>
          </div>
        </div>

        <div
          v-if="isFieldEditingLockedByOverride"
          class="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 mb-0 small rounded-3"
          role="status"
        >
          <i class="pi pi-lock flex-shrink-0"></i>
          <span><strong>Locked by Admin Override:</strong> An administrator has set an Always Override field rule for your account on this table.</span>
        </div>

        <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <InputText
              v-model="fieldSearch"
              placeholder="Search fields..."
              class="p-inputtext-sm"
              style="width: 220px;"
            />
            <span class="badge bg-body-secondary text-secondary rounded-pill px-2.5 py-1">
              Active rule source: {{ effectivePreview.source }}
            </span>
            <span class="small text-secondary">
              {{ visibleFieldCount }} / {{ availableFields.length }} shown
            </span>
          </div>

          <div class="d-flex align-items-center gap-2">
            <Button
              label="Show All"
              size="small"
              outlined
              severity="secondary"
              :disabled="isFieldEditingLockedByOverride || needsUserSelection || isSaving"
              @click="showAllDraftFields"
            />
            <Button
              label="Reset Scope"
              size="small"
              outlined
              severity="secondary"
              :disabled="isFieldEditingLockedByOverride || needsUserSelection || isSaving"
              @click="resetScopeFields"
            />
            <!-- <Button
              label="Save Field Visibility"
              icon="pi pi-save"
              size="small"
              :loading="isSaving"
              :disabled="isFieldEditingLockedByOverride || needsUserSelection"
              @click="saveFieldSettings"
            /> -->
            <!-- Gene - Dec, 15, 2026: disable non-user column saves when API is offline -->
            <Button
              label="Save Field Visibility"
              icon="pi pi-save"
              size="small"
              :loading="isSaving"
              :disabled="isFieldEditingLockedByOverride || needsUserSelection || (canManageGlobalMenuSettings && selectedScope !== 'user' && isApiDown)"
              @click="saveFieldSettings"
            />
          </div>
        </div>

        <div
          v-if="needsUserSelection"
          class="p-4 text-center border rounded-3 bg-body-tertiary text-secondary small"
        >
          Select a user above to view and customize their field visibility rules.
        </div>

        <div v-else class="row g-2">
          <div
            v-for="field in filteredAvailableFields"
            :key="field"
            class="col-12 col-md-6"
          >
            <div class="border rounded-3 px-3 py-2 d-flex align-items-center justify-content-between gap-2 bg-body-tertiary">
              <div class="min-w-0">
                <div class="small fw-semibold text-body text-truncate">{{ humanizeFieldLabel(field) }}</div>
                <div class="font-monospace text-secondary text-truncate" style="font-size: 0.7rem;">{{ field }}</div>
              </div>
              <ToggleSwitch
                :modelValue="Boolean(draftFieldVisible[field])"
                :disabled="isFieldEditingLockedByOverride"
                :aria-label="`Show field ${humanizeFieldLabel(field)}`"
                @update:modelValue="(val) => setDraftFieldVisible(field, val)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 3: Form Fields (Active / Archive / Hide across Global / Per User / Always Override) -->
      <!-- Gene - Dec, 15, 2026: allow showing, archiving, and hiding form fields per table and scope -->
      <div v-else-if="activeTab === 'form-fields'" class="pt-3 d-flex flex-column gap-3 sfa-tracker-menu-settings-form-fields-panel">
        <div class="row g-3">
          <div class="col-12 col-md-5">
            <label class="form-label small fw-semibold text-secondary mb-1">1. Menu Table</label>
            <Select
              v-model="selectedFormTableKey"
              :options="tableSelectOptions"
              optionLabel="label"
              optionValue="value"
              filter
              placeholder="Choose menu table..."
              class="w-100"
            />
          </div>

          <div class="col-12 col-md-7">
            <label class="form-label small fw-semibold text-secondary mb-1">2. Rule Scope</label>
            <div v-if="canManageGlobalMenuSettings" class="d-flex flex-wrap gap-2">
              <!-- Gene - Dec, 15, 2026: keep Tab 3 scope buttons legible in dark mode -->
              <!--
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedFormScope === 'global' ? 'btn-primary text-white' : 'btn-light border text-secondary'"
                @click="selectedFormScope = 'global'"
              >
                Global (All Users)
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedFormScope === 'user' ? 'btn-primary text-white' : 'btn-light border text-secondary'"
                @click="selectedFormScope = 'user'"
              >
                Per User
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedFormScope === 'override' ? 'btn-warning text-dark' : 'btn-light border text-secondary'"
                @click="selectedFormScope = 'override'"
              >
                Always Override (Specific User)
              </button>
              -->
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedFormScope === 'global' ? 'btn-primary text-white' : 'btn-light bg-body-tertiary border text-secondary'"
                @click="selectedFormScope = 'global'"
              >
                Global (All Users)
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedFormScope === 'user' ? 'btn-primary text-white' : 'btn-light bg-body-tertiary border text-secondary'"
                @click="selectedFormScope = 'user'"
              >
                Per User
              </button>
              <button
                type="button"
                class="btn btn-sm rounded-3 px-3 fw-semibold"
                :class="selectedFormScope === 'override' ? 'btn-warning text-dark' : 'btn-light bg-body-tertiary border text-secondary'"
                @click="selectedFormScope = 'override'"
              >
                Always Override (Specific User)
              </button>
            </div>
            <div v-else class="d-flex align-items-center gap-2 pt-1">
              <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-3 py-1.5">
                My Form Fields (Per User)
              </span>
            </div>
          </div>
        </div>

        <div
          v-if="canManageGlobalMenuSettings && (selectedFormScope === 'user' || selectedFormScope === 'override')"
          class="row g-3 align-items-end"
        >
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-secondary mb-1">Target User</label>
            <Select
              v-model="selectedFormTargetUserId"
              :options="userOptions"
              optionLabel="label"
              optionValue="value"
              filter
              placeholder="Select a specific user..."
              :loading="loadingUsers"
              class="w-100"
            />
          </div>
          <div class="col-12 col-md-6">
            <div class="small text-secondary pb-2">
              Precedence: <strong>Always Override &rarr; Per User &rarr; Global &rarr; Built-in Defaults</strong>
            </div>
          </div>
        </div>

        <div
          v-if="isFormFieldEditingLockedByOverride"
          class="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 mb-0 small rounded-3"
          role="status"
        >
          <i class="pi pi-lock flex-shrink-0"></i>
          <span><strong>Locked by Admin Override:</strong> An administrator has set an Always Override form field rule for your account on this table.</span>
        </div>

        <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <InputText
              v-model="formFieldSearch"
              placeholder="Search form fields..."
              class="p-inputtext-sm"
              style="width: 210px;"
            />
            <div class="d-flex align-items-center gap-1 flex-wrap">
              <!-- <button
                v-for="pill in formStateFilterPills"
                :key="pill.value"
                type="button"
                class="btn btn-sm rounded-pill px-2.5 py-0.5 border"
                style="font-size: 0.72rem;"
                :class="formStateFilter === pill.value ? 'btn-dark text-white border-dark' : 'btn-light text-secondary'"
                @click="formStateFilter = pill.value"
              >{{ pill.label }} ({{ pill.count }})</button>
            </div>
            <span class="badge bg-body-secondary text-secondary rounded-pill px-2.5 py-1">
              Active rule source: {{ effectiveFormPreview.source }}
            </span> -->
              <!-- Gene - Dec, 15, 2026: add dark-mode contrast on filter pills and read-only badge in Tab 3 -->
              <button
                v-for="pill in formStateFilterPills"
                :key="pill.value"
                type="button"
                class="btn btn-sm rounded-pill px-2.5 py-0.5 border"
                style="font-size: 0.72rem;"
                :class="formStateFilter === pill.value ? 'btn-dark text-white border-dark' : 'btn-light bg-body-tertiary text-secondary'"
                @click="formStateFilter = pill.value"
              >{{ pill.label }} ({{ pill.count }})</button>
            </div>
            <span class="badge bg-body-secondary text-secondary rounded-pill px-2.5 py-1">
              Active rule source: {{ effectiveFormPreview.source }}
            </span>
            <span
              v-if="READ_ONLY_TABLE_KEYS.includes(selectedFormTableKey)"
              class="badge bg-secondary-subtle text-secondary rounded-pill px-2.5 py-1"
            >
              Read-only table
            </span>
          </div>

          <div class="d-flex align-items-center gap-2">
            <Button
              label="Show All Active"
              size="small"
              outlined
              severity="secondary"
              :disabled="isFormFieldEditingLockedByOverride || needsFormUserSelection || isSaving"
              @click="showAllDraftFormFields"
            />
            <Button
              label="Reset Scope"
              size="small"
              outlined
              severity="secondary"
              :disabled="isFormFieldEditingLockedByOverride || needsFormUserSelection || isSaving"
              @click="resetFormFieldScope"
            />
            <!--
            <Button
              label="Save Form Fields"
              icon="pi pi-save"
              size="small"
              :loading="isSaving"
              :disabled="isFormFieldEditingLockedByOverride || needsFormUserSelection || isApiDown"
              @click="saveFormFieldSettings"
            />
            -->
            <!-- Gene - Dec, 15, 2026: allow per-user form field fallback when API is offline -->
            <Button
              label="Save Form Fields"
              icon="pi pi-save"
              size="small"
              :loading="isSaving"
              :disabled="isFormFieldEditingLockedByOverride || needsFormUserSelection || (canManageGlobalMenuSettings && selectedFormScope !== 'user' && isApiDown)"
              @click="saveFormFieldSettings"
            />
          </div>
        </div>

        <div
          v-if="needsFormUserSelection"
          class="p-4 text-center border rounded-3 bg-body-tertiary text-secondary small"
        >
          Select a user above to view and customize their form field rules.
        </div>

        <div v-else class="row g-2">
          <div
            v-if="filteredAvailableFormFields.length === 0"
            class="col-12"
          >
            <div class="p-4 text-center border rounded-3 bg-body-tertiary text-secondary small">
              No form fields match your current filter.
            </div>
          </div>
          <div
            v-for="field in filteredAvailableFormFields"
            :key="field"
            class="col-12 col-lg-6"
          >
            <div class="border rounded-3 px-3 py-2 d-flex align-items-center justify-content-between gap-2 bg-body-tertiary">
              <div class="min-w-0">
                <div class="d-flex align-items-center gap-1.5">
                  <span class="small fw-semibold text-body text-truncate">{{ humanizeFieldLabel(field) }}</span>
                  <span
                    v-if="formRequiredNormSet.has(normalizeFieldKey(field))"
                    class="badge bg-info bg-opacity-15 text-info-emphasis rounded-pill px-1.5 py-0"
                    style="font-size: 0.62rem;"
                  >Required</span>
                  <span
                    v-if="effectiveFormPreview.defaultArchivedSet.has(normalizeFieldKey(field))"
                    class="badge bg-warning bg-opacity-15 text-warning-emphasis rounded-pill px-1.5 py-0"
                    style="font-size: 0.62rem;"
                  >Default Archived</span>
                </div>
                <div class="font-monospace text-secondary text-truncate" style="font-size: 0.7rem;">{{ field }}</div>
              </div>

              <div class="btn-group btn-group-sm flex-shrink-0" role="group" :aria-label="`Form field state for ${humanizeFieldLabel(field)}`">
                <button
                  type="button"
                  class="btn px-2 py-1 border"
                  style="font-size: 0.72rem;"
                  :class="getDraftFormFieldState(field) === 'active' ? 'bg-success bg-opacity-15 text-success border-success border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                  :disabled="isFormFieldEditingLockedByOverride"
                  @click="setDraftFormFieldState(field, 'active')"
                >Active</button>
                <!-- <button
                  type="button"
                  class="btn px-2 py-1 border"
                  style="font-size: 0.72rem;"
                  :class="getDraftFormFieldState(field) === 'archived' ? 'bg-warning bg-opacity-20 text-warning-emphasis border-warning border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                  :disabled="isFormFieldEditingLockedByOverride"
                  @click="setDraftFormFieldState(field, 'archived')"
                >Archive</button>
                <button
                  type="button"
                  class="btn px-2 py-1 border"
                  style="font-size: 0.72rem;"
                  :class="getDraftFormFieldState(field) === 'hidden' ? 'bg-danger bg-opacity-15 text-danger border-danger border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                  :disabled="isFormFieldEditingLockedByOverride"
                  @click="setDraftFormFieldState(field, 'hidden')"
                >Hide</button> -->
                <!-- Gene - Dec, 15, 2026: lock Archive/Hide on active required fields in Tab 3 -->
                <button
                  type="button"
                  class="btn px-2 py-1 border"
                  style="font-size: 0.72rem;"
                  :class="getDraftFormFieldState(field) === 'archived' ? 'bg-warning bg-opacity-20 text-warning-emphasis border-warning border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                  :disabled="isFormFieldEditingLockedByOverride || isFormFieldRequiredLocked(field)"
                  v-tooltip.top="isFormFieldRequiredLocked(field) ? 'Required field must remain active' : null"
                  @click="setDraftFormFieldState(field, 'archived')"
                >Archive</button>
                <button
                  type="button"
                  class="btn px-2 py-1 border"
                  style="font-size: 0.72rem;"
                  :class="getDraftFormFieldState(field) === 'hidden' ? 'bg-danger bg-opacity-15 text-danger border-danger border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                  :disabled="isFormFieldEditingLockedByOverride || isFormFieldRequiredLocked(field)"
                  v-tooltip.top="isFormFieldRequiredLocked(field) ? 'Required field must remain active' : null"
                  @click="setDraftFormFieldState(field, 'hidden')"
                >Hide</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { EndpointColumns } from '../models/columns'
// Gene - Dec, 15, 2026: import required field resolver and form field helpers for Tab 3
import { resolveRequiredFields } from '../models/requiredFields'
import { AccessLevelService } from '../services/accessLevels'
import { UserService } from '../services/users'
import { useAuthStore } from '../stores/auth'
import { useMenuTableSettingsStore } from '../stores/menuTableSettings'
import { usePermissions, isApiDown } from '../composables/usePermissions'
import { isSuperAdminAccessLevel } from '../constants/accessLevelCatalog'
import { isSuperAdminName } from '../constants/menuCatalog'
// import {
//   MENU_TABLE_CATALOG,
//   decodeCrudDisabledFlags,
//   getDefaultColumnsForTable,
//   getMenuTableEntry,
//   normalizeFieldKey
// } from '../utils/menuTableSettings'
// import {
//   MENU_TABLE_CATALOG,
//   buildFormFieldRuleDiff,
//   decodeCrudDisabledFlags,
//   getConfigurableFormFields,
//   getDefaultColumnsForTable,
//   getMenuTableEntry,
//   hasFormRuleEntries,
//   normalizeFieldKey,
//   resolveEffectiveFormFieldConfig
// } from '../utils/menuTableSettings'
// Gene - Dec, 15, 2026: import custom/read-only table sets and normalized column pool helper
import {
  CUSTOM_LAYOUT_TABLE_KEYS,
  MENU_TABLE_CATALOG,
  READ_ONLY_TABLE_KEYS,
  buildFormFieldRuleDiff,
  decodeCrudDisabledFlags,
  getAvailableTableColumnsForMenu,
  getConfigurableFormFields,
  getDefaultColumnsForTable,
  getMenuTableEntry,
  hasFieldRuleEntries,
  hasFormRuleEntries,
  normalizeFieldKey,
  resolveEffectiveFormFieldConfig
} from '../utils/menuTableSettings'

const TEAM_FALLBACK_FIELDS = ['id', 'name', 'teamType', 'description', 'isActive']

const toast = useToast()
const authStore = useAuthStore()
const menuTableSettingsStore = useMenuTableSettingsStore()
const { isSuperAdmin, canAccess } = usePermissions()

const canManageGlobalMenuSettings = computed(() =>
  Boolean(isSuperAdmin.value || canAccess('users-management.access-level') || canAccess('access-level-management'))
)

const activeTab = ref(canManageGlobalMenuSettings.value ? 'permissions' : 'fields')
watch(canManageGlobalMenuSettings, (allowed) => {
  if (!allowed && activeTab.value === 'permissions') {
    activeTab.value = 'fields'
  }
})

const isSaving = computed(() => menuTableSettingsStore.isSaving)

// --- TAB 1: Access Level CRUD Permissions ---
const accessLevels = ref([])
const loadingAccessLevels = ref(false)
const selectedAccessLevelId = ref('')
const tableSearch = ref('')
const draftCrudByKey = ref({})

const accessLevelOptions = computed(() =>
  accessLevels.value.map((lvl) => ({
    label: String(lvl.name || lvl.Name || `Access Level #${lvl.id}`).trim(),
    value: String(lvl.id ?? lvl.ID ?? ''),
    raw: lvl
  }))
)

const selectedAccessLevelObj = computed(() =>
  accessLevels.value.find((lvl) => String(lvl.id ?? lvl.ID ?? '') === String(selectedAccessLevelId.value)) || null
)

const isSelectedLevelSuperAdmin = computed(() => {
  const lvl = selectedAccessLevelObj.value
  if (!lvl) return false
  return isSuperAdminAccessLevel(lvl) || isSuperAdminName(lvl.name || lvl.Name || '')
})

const filteredTableRows = computed(() => {
  const q = tableSearch.value.trim().toLowerCase()
  if (!q) return MENU_TABLE_CATALOG
  return MENU_TABLE_CATALOG.filter((entry) =>
    entry.label.toLowerCase().includes(q) ||
    entry.endpoint.toLowerCase().includes(q) ||
    entry.route.toLowerCase().includes(q)
  )
})

const syncDraftCrudFromStore = () => {
  const accId = String(selectedAccessLevelId.value || '').trim()
  const next = {}
  for (const entry of MENU_TABLE_CATALOG) {
    if (!accId || isSelectedLevelSuperAdmin.value) {
      next[entry.key] = { add: true, edit: true, delete: true }
    } else {
      const ruleKey = `${accId}:${entry.key}`
      next[entry.key] = decodeCrudDisabledFlags(menuTableSettingsStore.crudMap[ruleKey])
    }
  }
  draftCrudByKey.value = next
}

watch([selectedAccessLevelId, () => menuTableSettingsStore.crudMap], syncDraftCrudFromStore, { immediate: true })

const getDraftCrudPerm = (tableKey) => {
  return draftCrudByKey.value[tableKey] || { add: true, edit: true, delete: true }
}

const setDraftCrudPerm = (tableKey, action, val) => {
  const current = getDraftCrudPerm(tableKey)
  draftCrudByKey.value = {
    ...draftCrudByKey.value,
    [tableKey]: { ...current, [action]: Boolean(val) }
  }
}

const applyCrudPresetToFiltered = (preset) => {
  const next = { ...draftCrudByKey.value }
  for (const entry of filteredTableRows.value) {
    next[entry.key] = { ...preset }
  }
  draftCrudByKey.value = next
}

const crudModeLabel = (tableKey) => {
  const p = getDraftCrudPerm(tableKey)
  if (p.add && p.edit && p.delete) return 'Full Access'
  if (!p.add && !p.edit && !p.delete) return 'View Only'
  return 'Custom'
}

const crudModeBadgeClass = (tableKey) => {
  const p = getDraftCrudPerm(tableKey)
  if (p.add && p.edit && p.delete) return 'bg-success bg-opacity-10 text-success'
  if (!p.add && !p.edit && !p.delete) return 'bg-secondary bg-opacity-15 text-secondary'
  return 'bg-warning bg-opacity-15 text-warning-emphasis'
}

const saveCrudPermissions = async () => {
  if (!selectedAccessLevelId.value || isSelectedLevelSuperAdmin.value) return
  try {
    await menuTableSettingsStore.saveCrudPermissionsBatch(selectedAccessLevelId.value, draftCrudByKey.value)
    // toast.add({
    //   severity: 'success',
    //   summary: 'Permissions Saved',
    //   detail: 'Table Add / Edit / Delete permissions updated.',
    //   life: 3000
    // })
    // Gene - Dec, 15, 2026: use Update wording in saved permissions toast
    toast.add({
      severity: 'success',
      summary: 'Permissions Saved',
      detail: 'Table Add / Update / Delete permissions updated.',
      life: 3000
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Save Failed',
      detail: err?.message || 'Unable to save menu table permissions.',
      life: 4000
    })
  }
}

// --- TAB 2: Simple Field Visibility (Global / Per User / Always Override) ---
const usersList = ref([])
const loadingUsers = ref(false)
const selectedFieldTableKey = ref('applications')
const selectedScope = ref(canManageGlobalMenuSettings.value ? 'global' : 'user')
const selectedTargetUserId = ref(authStore.user?.id ? String(authStore.user.id) : '')
const fieldSearch = ref('')
const draftFieldVisible = ref({})

watch(canManageGlobalMenuSettings, (isAdmin) => {
  if (!isAdmin) {
    selectedScope.value = 'user'
    selectedTargetUserId.value = authStore.user?.id ? String(authStore.user.id) : ''
  }
})

// const tableSelectOptions = computed(() =>
//   MENU_TABLE_CATALOG.map((entry) => ({
//     label: `${entry.label} (${entry.endpoint})`,
//     value: entry.key
//   }))
// )
// Gene - Dec, 15, 2026: exclude custom-layout screens (Status/Teams) from Tab 2/3 dropdowns and tag Read-only
const tableSelectOptions = computed(() =>
  MENU_TABLE_CATALOG
    .filter((entry) => !CUSTOM_LAYOUT_TABLE_KEYS.includes(entry.key))
    .map((entry) => ({
      label: READ_ONLY_TABLE_KEYS.includes(entry.key)
        ? `${entry.label} (${entry.endpoint}) [Read-only]`
        : `${entry.label} (${entry.endpoint})`,
      value: entry.key
    }))
)

const userOptions = computed(() =>
  usersList.value.map((u) => {
    const fullName = [u.fname || u.firstName, u.lname || u.lastName].filter(Boolean).join(' ').trim()
    const display = fullName || u.username || u.email || `User #${u.id}`
    const sub = u.email ? ` (${u.email})` : ''
    return {
      label: `${display}${sub}`,
      value: String(u.id)
    }
  })
)

const selectedTableEntry = computed(() => getMenuTableEntry(selectedFieldTableKey.value) || MENU_TABLE_CATALOG[0])

// const availableFields = computed(() => {
//   const ep = selectedTableEntry.value?.endpoint
//   const raw = EndpointColumns[ep] || (ep === 'Teams' ? TEAM_FALLBACK_FIELDS : ['id', 'name', 'description'])
//   const seen = new Set()
//   const list = []
//   for (const col of raw) {
//     const norm = normalizeFieldKey(col)
//     if (!norm || seen.has(norm)) continue
//     if (norm === 'password' || norm === 'pass' || norm === 'pwd') continue
//     seen.add(norm)
//     list.push(col)
//   }
//   return list
// })
// Gene - Dec, 15, 2026: normalize table column pool to match live DynamicApiTable columns
const availableFields = computed(() => {
  const ep = selectedTableEntry.value?.endpoint
  const raw = EndpointColumns[ep] || (ep === 'Teams' ? TEAM_FALLBACK_FIELDS : ['id', 'name', 'description'])
  return getAvailableTableColumnsForMenu(selectedFieldTableKey.value, raw)
})

const defaultColsForSelectedTable = computed(() =>
  getDefaultColumnsForTable(selectedFieldTableKey.value, availableFields.value)
)

const effectiveTargetUserId = computed(() => {
  if (!canManageGlobalMenuSettings.value) {
    return authStore.user?.id ? String(authStore.user.id) : ''
  }
  if (selectedScope.value === 'global') return null
  return selectedTargetUserId.value ? String(selectedTargetUserId.value) : ''
})

const needsUserSelection = computed(() =>
  (selectedScope.value === 'user' || selectedScope.value === 'override') && !effectiveTargetUserId.value
)

const effectivePreview = computed(() =>
  menuTableSettingsStore.getFieldVisibility({
    tableKey: selectedFieldTableKey.value,
    userId: effectiveTargetUserId.value,
    allColumns: availableFields.value,
    defaultColumns: defaultColsForSelectedTable.value
  })
)

const isFieldEditingLockedByOverride = computed(() =>
  !canManageGlobalMenuSettings.value && effectivePreview.value.isLockedByAdmin
)

const syncDraftFieldsFromStore = () => {
  const fields = availableFields.value
  const defaultsNorm = new Set(defaultColsForSelectedTable.value.map(normalizeFieldKey))
  const scope = canManageGlobalMenuSettings.value ? selectedScope.value : 'user'
  const uid = effectiveTargetUserId.value

  const next = {}
  if (scope === 'global') {
    const rule = menuTableSettingsStore.globalFieldsMap[selectedFieldTableKey.value]
    const hiddenSet = new Set((rule?.h || []).map(normalizeFieldKey))
    const shownSet = new Set((rule?.s || []).map(normalizeFieldKey))
    for (const f of fields) {
      const norm = normalizeFieldKey(f)
      next[f] = shownSet.has(norm) || (defaultsNorm.has(norm) && !hiddenSet.has(norm))
    }
  } else if (scope === 'override' && uid) {
    const rule = menuTableSettingsStore.overrideFieldsMap[`${uid}:${selectedFieldTableKey.value}`]
    // if (rule) {
    // Gene - Dec, 15, 2026: treat lockDefaults-only column rules as active overrides
    if (hasFieldRuleEntries(rule)) {
      const hiddenSet = new Set((rule.h || []).map(normalizeFieldKey))
      const shownSet = new Set((rule.s || []).map(normalizeFieldKey))
      for (const f of fields) {
        const norm = normalizeFieldKey(f)
        next[f] = shownSet.has(norm) || (defaultsNorm.has(norm) && !hiddenSet.has(norm))
      }
    } else {
      const previewVisible = new Set(effectivePreview.value.visibleColumns.map(normalizeFieldKey))
      for (const f of fields) {
        next[f] = previewVisible.has(normalizeFieldKey(f))
      }
    }
  } else if (uid) {
    const previewVisible = new Set(effectivePreview.value.visibleColumns.map(normalizeFieldKey))
    for (const f of fields) {
      next[f] = previewVisible.has(normalizeFieldKey(f))
    }
  }
  draftFieldVisible.value = next
}

watch(
  [
    selectedFieldTableKey,
    selectedScope,
    selectedTargetUserId,
    availableFields,
    () => menuTableSettingsStore.globalFieldsMap,
    () => menuTableSettingsStore.userFieldsMap,
    () => menuTableSettingsStore.overrideFieldsMap
  ],
  syncDraftFieldsFromStore,
  { immediate: true }
)

const filteredAvailableFields = computed(() => {
  const q = fieldSearch.value.trim().toLowerCase()
  if (!q) return availableFields.value
  return availableFields.value.filter((f) =>
    f.toLowerCase().includes(q) || humanizeFieldLabel(f).toLowerCase().includes(q)
  )
})

const visibleFieldCount = computed(() =>
  availableFields.value.filter((f) => Boolean(draftFieldVisible.value[f])).length
)

const humanizeFieldLabel = (col) => {
  return String(col || '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase())
}

const setDraftFieldVisible = (field, val) => {
  const next = { ...draftFieldVisible.value, [field]: Boolean(val) }
  const countShown = availableFields.value.filter((f) => Boolean(next[f])).length
  if (countShown === 0) {
    toast.add({
      severity: 'warn',
      summary: 'Minimum Column Required',
      detail: 'At least one field must remain visible.',
      life: 2500
    })
    return
  }
  draftFieldVisible.value = next
}

const showAllDraftFields = () => {
  const next = {}
  for (const f of availableFields.value) {
    next[f] = true
  }
  draftFieldVisible.value = next
}

const saveFieldSettings = async () => {
  if (isFieldEditingLockedByOverride.value || needsUserSelection.value) return
  const defaultsNorm = new Set(defaultColsForSelectedTable.value.map(normalizeFieldKey))
  const hidden = []
  const shown = []

  for (const f of availableFields.value) {
    const norm = normalizeFieldKey(f)
    const isChecked = Boolean(draftFieldVisible.value[f])
    const isDefault = defaultsNorm.has(norm)
    if (!isChecked) {
      if (isDefault) hidden.push(f)
    } else if (!isDefault) {
      shown.push(f)
    }
  }

  const targetScope = canManageGlobalMenuSettings.value ? selectedScope.value : 'user'
  // if (targetScope === 'override' && hidden.length === 0 && shown.length === 0 && availableFields.value.length > 0) {
  //   shown.push(defaultColsForSelectedTable.value[0] || availableFields.value[0])
  // }
  //
  // try {
  //   await menuTableSettingsStore.saveFieldVisibility({
  //     scope: targetScope,
  //     tableKey: selectedFieldTableKey.value,
  //     userId: effectiveTargetUserId.value,
  //     hidden,
  //     shown
  //   })
  //   toast.add({
  //     severity: 'success',
  //     summary: 'Field Visibility Saved',
  //     detail: `Saved visibility settings for ${selectedTableEntry.value.label}.`,
  //     life: 3000
  //   })
  // } catch (err) {
  //   toast.add({
  //     severity: 'error',
  //     summary: 'Save Failed',
  //     detail: err?.message || 'Unable to save field visibility.',
  //     life: 4000
  //   })
  // }
  // Gene - Dec, 15, 2026: pass lockDefaults so user/override defaults stick over global rules and report local fallback honestly
  const lockDefaults =
    targetScope === 'override' ||
    (targetScope === 'user' && hasFieldRuleEntries(menuTableSettingsStore.globalFieldsMap[selectedFieldTableKey.value]))

  try {
    await menuTableSettingsStore.saveFieldVisibility({
      scope: targetScope,
      tableKey: selectedFieldTableKey.value,
      userId: effectiveTargetUserId.value,
      hidden,
      shown,
      lockDefaults
    })
    if (menuTableSettingsStore.lastSaveWasLocalOnly) {
      toast.add({
        severity: 'info',
        summary: 'Saved Locally (This Browser)',
        detail: `API save is restricted for this account. Saved ${selectedTableEntry.value.label} columns locally.`,
        life: 3500
      })
      return
    }
    toast.add({
      severity: 'success',
      summary: 'Field Visibility Saved',
      detail: `Saved visibility settings for ${selectedTableEntry.value.label}.`,
      life: 3000
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Save Failed',
      detail: err?.message || 'Unable to save field visibility.',
      life: 4000
    })
  }
}

const resetScopeFields = async () => {
  if (isFieldEditingLockedByOverride.value || needsUserSelection.value) return
  try {
    await menuTableSettingsStore.clearFieldVisibility({
      scope: canManageGlobalMenuSettings.value ? selectedScope.value : 'user',
      tableKey: selectedFieldTableKey.value,
      userId: effectiveTargetUserId.value
    })
    // toast.add({
    //   severity: 'info',
    //   summary: 'Scope Reset',
    //   detail: `Cleared custom ${selectedScope.value} field overrides for ${selectedTableEntry.value.label}.`,
    //   life: 2800
    // })
    // Gene - Dec, 15, 2026: distinguish local-only clear from global reset
    if (menuTableSettingsStore.lastSaveWasLocalOnly) {
      toast.add({
        severity: 'info',
        summary: 'Saved Locally (This Browser)',
        detail: `API save is restricted for this account. Cleared ${selectedTableEntry.value.label} local column rules.`,
        life: 3500
      })
      return
    }
    toast.add({
      severity: 'info',
      summary: 'Scope Reset',
      detail: `Cleared custom ${selectedScope.value} field overrides for ${selectedTableEntry.value.label}.`,
      life: 2800
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Reset Failed',
      detail: err?.message || 'Unable to reset scope.',
      life: 4000
    })
  }
}

// --- TAB 3: Form Fields (Active / Archive / Hide across Global / Per User / Always Override) ---
// Gene - Dec, 15, 2026: state and persistence handlers for per-table form field customization
const selectedFormTableKey = ref('applications')
const selectedFormScope = ref(canManageGlobalMenuSettings.value ? 'global' : 'user')
const selectedFormTargetUserId = ref(authStore.user?.id ? String(authStore.user.id) : '')
const formFieldSearch = ref('')
const formStateFilter = ref('all')
const draftFormFieldState = ref({})

watch(canManageGlobalMenuSettings, (isAdmin) => {
  if (!isAdmin) {
    selectedFormScope.value = 'user'
    selectedFormTargetUserId.value = authStore.user?.id ? String(authStore.user.id) : ''
  }
})

const selectedFormTableEntry = computed(() => getMenuTableEntry(selectedFormTableKey.value) || MENU_TABLE_CATALOG[0])

const availableFormFields = computed(() => {
  const ep = selectedFormTableEntry.value?.endpoint
  const raw = EndpointColumns[ep] || (ep === 'Teams' ? TEAM_FALLBACK_FIELDS : ['name', 'description'])
  return getConfigurableFormFields(ep, raw)
})

// const formRequiredNormSet = computed(() =>
//   new Set(resolveRequiredFields(selectedFormTableEntry.value?.endpoint, availableFormFields.value, 'create').map(normalizeFieldKey))
// )
// Gene - Dec, 15, 2026: expose required form fields list so effective preview and guards lock them
const requiredFormFieldsList = computed(() =>
  resolveRequiredFields(selectedFormTableEntry.value?.endpoint, availableFormFields.value, 'create')
)

const formRequiredNormSet = computed(() =>
  new Set(requiredFormFieldsList.value.map(normalizeFieldKey))
)

const effectiveFormTargetUserId = computed(() => {
  if (!canManageGlobalMenuSettings.value) {
    return authStore.user?.id ? String(authStore.user.id) : ''
  }
  if (selectedFormScope.value === 'global') return null
  return selectedFormTargetUserId.value ? String(selectedFormTargetUserId.value) : ''
})

const needsFormUserSelection = computed(() =>
  (selectedFormScope.value === 'user' || selectedFormScope.value === 'override') && !effectiveFormTargetUserId.value
)

// const effectiveFormPreview = computed(() =>
//   menuTableSettingsStore.getFormFieldConfig({
//     tableKey: selectedFormTableKey.value,
//     endpoint: selectedFormTableEntry.value?.endpoint,
//     userId: effectiveFormTargetUserId.value,
//     allFields: availableFormFields.value
//   })
// )
const effectiveFormPreview = computed(() =>
  menuTableSettingsStore.getFormFieldConfig({
    tableKey: selectedFormTableKey.value,
    endpoint: selectedFormTableEntry.value?.endpoint,
    userId: effectiveFormTargetUserId.value,
    allFields: availableFormFields.value,
    requiredFields: requiredFormFieldsList.value
  })
)

const isFormFieldRequiredLocked = (field) =>
  Boolean(effectiveFormPreview.value.lockedRequiredSet?.has(normalizeFieldKey(field)))

const isFormFieldEditingLockedByOverride = computed(() =>
  !canManageGlobalMenuSettings.value && effectiveFormPreview.value.isLockedByAdmin
)

const syncDraftFormFieldsFromStore = () => {
  const fields = availableFormFields.value
  const scope = canManageGlobalMenuSettings.value ? selectedFormScope.value : 'user'
  const uid = effectiveFormTargetUserId.value

  if (scope === 'global') {
    const resolved = resolveEffectiveFormFieldConfig({
      tableKey: selectedFormTableKey.value,
      endpoint: selectedFormTableEntry.value?.endpoint,
      allFields: fields,
      // Gene - Dec, 15, 2026: enforce required-field lock in Tab 3 global/override draft sync
      requiredFields: requiredFormFieldsList.value,
      defaultArchivedSet: effectiveFormPreview.value.defaultArchivedSet,
      globalMap: menuTableSettingsStore.formGlobalMap,
      userMap: {},
      overrideMap: {}
    })
    draftFormFieldState.value = { ...resolved.stateByField }
    return
  }

  if (scope === 'override' && uid) {
    const explicitRule = menuTableSettingsStore.formOverrideMap[`${uid}:${selectedFormTableKey.value}`]
    if (hasFormRuleEntries(explicitRule)) {
      const resolved = resolveEffectiveFormFieldConfig({
        tableKey: selectedFormTableKey.value,
        endpoint: selectedFormTableEntry.value?.endpoint,
        userId: uid,
        allFields: fields,
        requiredFields: requiredFormFieldsList.value,
        defaultArchivedSet: effectiveFormPreview.value.defaultArchivedSet,
        globalMap: {},
        userMap: {},
        overrideMap: menuTableSettingsStore.formOverrideMap
      })
      draftFormFieldState.value = { ...resolved.stateByField }
      return
    }
    draftFormFieldState.value = { ...effectiveFormPreview.value.stateByField }
    return
  }

  if (uid) {
    draftFormFieldState.value = { ...effectiveFormPreview.value.stateByField }
    return
  }

  draftFormFieldState.value = {}
}

watch(
  [
    selectedFormTableKey,
    selectedFormScope,
    selectedFormTargetUserId,
    availableFormFields,
    () => menuTableSettingsStore.formGlobalMap,
    () => menuTableSettingsStore.formUserMap,
    () => menuTableSettingsStore.formOverrideMap
  ],
  syncDraftFormFieldsFromStore,
  { immediate: true }
)

const getDraftFormFieldState = (field) => draftFormFieldState.value[field] || 'active'

const formStateSummary = computed(() => {
  let active = 0
  let archived = 0
  let hidden = 0
  for (const field of availableFormFields.value) {
    const st = getDraftFormFieldState(field)
    if (st === 'hidden') hidden += 1
    else if (st === 'archived') archived += 1
    else active += 1
  }
  return { all: availableFormFields.value.length, active, archived, hidden }
})

const formStateFilterPills = computed(() => [
  { value: 'all', label: 'All', count: formStateSummary.value.all },
  { value: 'active', label: 'Active', count: formStateSummary.value.active },
  { value: 'archived', label: 'Archived', count: formStateSummary.value.archived },
  { value: 'hidden', label: 'Hidden', count: formStateSummary.value.hidden }
])

const filteredAvailableFormFields = computed(() => {
  const q = formFieldSearch.value.trim().toLowerCase()
  return availableFormFields.value.filter((f) => {
    if (formStateFilter.value !== 'all' && getDraftFormFieldState(f) !== formStateFilter.value) return false
    if (!q) return true
    return f.toLowerCase().includes(q) || humanizeFieldLabel(f).toLowerCase().includes(q)
  })
})

const setDraftFormFieldState = (field, state) => {
  if (isFormFieldEditingLockedByOverride.value) return
  // Gene - Dec, 15, 2026: block archiving or hiding locked required fields
  if (isFormFieldRequiredLocked(field) && state !== 'active') {
    toast.add({
      severity: 'warn',
      summary: 'Required Field Locked',
      detail: 'Active required fields must remain visible.',
      life: 2500
    })
    return
  }
  const next = { ...draftFormFieldState.value, [field]: state }
  const activeCount = availableFormFields.value.filter((f) => (next[f] || 'active') === 'active').length
  if (activeCount === 0) {
    toast.add({
      severity: 'warn',
      summary: 'Active Field Required',
      detail: 'At least one form field must stay active.',
      life: 2500
    })
    return
  }
  draftFormFieldState.value = next
}

const showAllDraftFormFields = () => {
  const next = {}
  for (const f of availableFormFields.value) {
    next[f] = 'active'
  }
  draftFormFieldState.value = next
}

const saveFormFieldSettings = async () => {
  if (isFormFieldEditingLockedByOverride.value || needsFormUserSelection.value) return
  const targetScope = canManageGlobalMenuSettings.value ? selectedFormScope.value : 'user'
  const preserveDefaultOverride =
    targetScope === 'override' ||
    (targetScope === 'user' && hasFormRuleEntries(menuTableSettingsStore.formGlobalMap[selectedFormTableKey.value]))

  const diff = buildFormFieldRuleDiff(draftFormFieldState.value, effectiveFormPreview.value.defaultArchivedSet, {
    preserveDefaultOverride
  })

  try {
    await menuTableSettingsStore.saveFormFieldConfig({
      scope: targetScope,
      tableKey: selectedFormTableKey.value,
      endpoint: selectedFormTableEntry.value?.endpoint,
      userId: effectiveFormTargetUserId.value,
      archived: diff.a,
      unarchived: diff.u,
      hidden: diff.h,
      lockDefaults: diff.l
    })
    // toast.add({
    //   severity: 'success',
    //   summary: 'Form Fields Saved',
    //   detail: `Saved form field layout for ${selectedFormTableEntry.value.label}.`,
    //   life: 3000
    // })
    // Gene - Dec, 15, 2026: report local-only save truthfully when non-admin API save fails
    if (menuTableSettingsStore.lastSaveWasLocalOnly) {
      toast.add({
        severity: 'info',
        summary: 'Saved Locally (This Browser)',
        detail: `API save is restricted for this account. Saved ${selectedFormTableEntry.value.label} form fields locally.`,
        life: 3500
      })
      return
    }
    toast.add({
      severity: 'success',
      summary: 'Form Fields Saved',
      detail: `Saved form field layout for ${selectedFormTableEntry.value.label}.`,
      life: 3000
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Save Failed',
      detail: err?.message || 'Unable to save form field settings.',
      life: 4000
    })
  }
}

const resetFormFieldScope = async () => {
  if (isFormFieldEditingLockedByOverride.value || needsFormUserSelection.value) return
  const targetScope = canManageGlobalMenuSettings.value ? selectedFormScope.value : 'user'
  try {
    await menuTableSettingsStore.clearFormFieldConfig({
      scope: targetScope,
      tableKey: selectedFormTableKey.value,
      endpoint: selectedFormTableEntry.value?.endpoint,
      userId: effectiveFormTargetUserId.value
    })
    // toast.add({
    //   severity: 'info',
    //   summary: 'Form Scope Reset',
    //   detail: `Cleared custom ${targetScope} form field rules for ${selectedFormTableEntry.value.label}.`,
    //   life: 2800
    // })
    if (menuTableSettingsStore.lastSaveWasLocalOnly) {
      toast.add({
        severity: 'info',
        summary: 'Saved Locally (This Browser)',
        detail: `API save is restricted for this account. Cleared ${selectedFormTableEntry.value.label} local form rules.`,
        life: 3500
      })
      return
    }
    toast.add({
      severity: 'info',
      summary: 'Form Scope Reset',
      detail: `Cleared custom ${targetScope} form field rules for ${selectedFormTableEntry.value.label}.`,
      life: 2800
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Reset Failed',
      detail: err?.message || 'Unable to reset form field scope.',
      life: 4000
    })
  }
}

const unwrapArray = (res) => {
  if (Array.isArray(res)) return res
  if (res && typeof res === 'object') {
    const k = Object.keys(res).find((key) => Array.isArray(res[key]))
    if (k) return res[k]
  }
  return []
}

onMounted(async () => {
  await menuTableSettingsStore.ensureLoaded().catch(() => null)
  if (canManageGlobalMenuSettings.value) {
    loadingAccessLevels.value = true
    loadingUsers.value = true
    try {
      const [lvlsRes, usersRes] = await Promise.allSettled([
        AccessLevelService.getAccessLevels(),
        UserService.getUsers()
      ])
      if (lvlsRes.status === 'fulfilled') {
        accessLevels.value = unwrapArray(lvlsRes.value)
        if (!selectedAccessLevelId.value && accessLevels.value.length > 0) {
          const nonAdmin = accessLevels.value.find(
            (l) => !isSuperAdminAccessLevel(l) && !isSuperAdminName(l.name || l.Name || '')
          )
          const first = nonAdmin || accessLevels.value[0]
          selectedAccessLevelId.value = String(first.id ?? first.ID ?? '')
        }
      }
      if (usersRes.status === 'fulfilled') {
        usersList.value = unwrapArray(usersRes.value)
      }
    } finally {
      loadingAccessLevels.value = false
      loadingUsers.value = false
    }
  }
})
</script>
