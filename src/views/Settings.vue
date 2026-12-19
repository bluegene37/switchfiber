<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-settings">
    <!-- Access Restricted State when Settings (id: 20) is disabled -->
    <div v-if="!canAccessSettings" class="card shadow-sm border-0 rounded-4 p-5 text-center bg-body sfa-tracker-settings-denied">
      <div class="p-4 bg-danger bg-opacity-10 text-danger rounded-circle d-inline-flex mx-auto mb-3">
        <i class="pi pi-lock fs-1"></i>
      </div>
      <h3 class="fw-bold text-body">Access Restricted</h3>
      <p class="text-secondary max-w-md mx-auto mb-0">You do not have permission to access System & Account Settings. Please contact your system administrator.</p>
    </div>

    <!-- Main Settings Container -->
    <template v-else>
      <!-- Header -->
      <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-settings-header">
        <div>
          <h1 class="fs-3 fw-bold text-body mb-0">System & Account Settings</h1>
          <p class="small text-secondary mt-1 mb-0">Customize application theme colors, manage user profile, security, and system preferences.</p>
        </div>
        <!-- Gene - Dec, 2, 2026: Display live release version & build pill in Settings header -->
        <div class="d-flex align-items-center gap-2 flex-wrap flex-shrink-0">
          <!-- Gene - Dec, 11, 2026: quick-switch links in Settings header for admin users -->
          <template v-if="showEnvQuickSwitch">
            <a
              v-for="target in switchTargets"
              :key="target.key"
              :href="target.url"
              target="_blank"
              rel="noopener noreferrer"
              class="badge rounded-pill border text-decoration-none px-3 py-1.5 shadow-xs d-inline-flex align-items-center gap-1.5 sfa-tracker-settings-env-switch-link"
              :class="target.tone === 'warning' ? 'bg-warning bg-opacity-10 text-warning-emphasis border-warning border-opacity-25' : 'bg-success bg-opacity-10 text-success border-success border-opacity-25'"
              style="font-size: 0.78rem;"
              :title="`Open ${target.fullName} (${target.host}) in a new tab`"
            >
              <i :class="['pi', target.icon]" style="font-size: 0.75rem;" aria-hidden="true"></i>
              <span class="fw-semibold">{{ target.compactActionLabel }}</span>
              <i class="pi pi-external-link" style="font-size: 0.68rem;" aria-hidden="true"></i>
            </a>
          </template>
          <!-- Gene - Dec, 11, 2026: show active server/DB target pill only for Super Admin -->
          <button
            v-if="isSuperAdmin"
            type="button"
            class="badge rounded-pill border px-3 py-1.5 shadow-xs d-inline-flex align-items-center gap-1.5 font-monospace sfa-tracker-settings-server-badge"
            :class="serverBadgeClass"
            style="font-size: 0.78rem; cursor: pointer;"
            :title="serverDbInfo.pillTooltip"
            @click="openSystemServerInfo"
          >
            <i class="pi pi-database" style="font-size: 0.75rem;" aria-hidden="true"></i>
            <span class="fw-semibold">{{ serverDbInfo.pillText }}</span>
          </button>
          <span
            class="badge rounded-pill bg-body border text-secondary px-3 py-1.5 shadow-xs d-inline-flex align-items-center gap-1.5 font-monospace sfa-tracker-settings-version-badge"
            style="font-size: 0.78rem;"
            :title="appVersionInfo.tooltip"
          >
            <i class="pi pi-tag text-primary" style="font-size: 0.75rem;" aria-hidden="true"></i>
            <span class="fw-semibold text-body">{{ appVersionInfo.displayVersion }}</span>
            <span v-if="appVersionInfo.buildBadge" class="opacity-75">&bull; {{ appVersionInfo.buildBadge }}</span>
            <!-- Gene - Dec, 6, 2026: show build timestamp in Settings header pill -->
            <span v-if="appVersionInfo.buildTimeFormatted" class="opacity-75">&bull; {{ appVersionInfo.buildTimeFormatted }}</span>
          </span>
        </div>
      </div>

      <!-- API Offline Alert Card & Diagnostics Panel (Featured when API is down) -->
      <div v-if="isApiDown" class="card shadow-sm border border-danger border-opacity-50 rounded-4 overflow-hidden bg-body sfa-tracker-settings-api-down">
        <!-- Top Status Bar -->
        <div class="bg-danger bg-opacity-10 border-bottom border-danger border-opacity-25 px-4 py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2.5">
            <div class="spinner-grow spinner-grow-sm text-danger" role="status" style="width: 0.65rem; height: 0.65rem;">
              <span class="visually-hidden">Offline status</span>
            </div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <span class="fw-bold text-danger">API Service Offline</span>
              <span class="badge bg-danger text-white rounded-pill px-2.5 py-0.5" style="font-size: 0.7rem; letter-spacing: 0.3px;">ALL MENUS HIDDEN</span>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="small text-secondary" style="font-size: 0.78rem;">
              <i class="pi pi-clock me-1"></i>Last checked: {{ apiErrorDetails?.timestamp || 'Recently' }}
            </span>
            <button 
              @click="handleRetryConnection" 
              :disabled="isRetrying"
              class="btn btn-sm btn-danger px-3 py-1.5 fw-semibold rounded-3 shadow-xs d-inline-flex align-items-center gap-2"
              style="font-size: 0.82rem;"
            >
              <i class="pi pi-refresh" :class="{ 'spin-icon': isRetrying }"></i>
              <span>{{ isRetrying ? 'Checking…' : 'Retry Connection' }}</span>
            </button>
          </div>
        </div>

        <!-- Details Body -->
        <div class="p-4">
          <div class="d-flex align-items-start gap-3 mb-3">
            <div class="p-3 bg-danger bg-opacity-10 text-danger rounded-3 flex-shrink-0 d-none d-sm-flex">
              <i class="pi pi-server fs-3"></i>
            </div>
            <div>
              <h5 class="fw-bold text-body mb-1">Backend API Server is Down</h5>
              <p class="small text-secondary mb-0">
                The primary SwitchFiber API server cannot be reached or returned an internal error.
                The application is running in <strong>Safe Parking Mode</strong> on Settings with all application menus and modules hidden.
              </p>
            </div>
          </div>

          <!-- Technical Error Diagnostic Box -->
          <div class="p-3 rounded-3 bg-body-tertiary border font-monospace small mb-3">
            <div class="d-flex align-items-center justify-content-between mb-2 pb-2 border-bottom text-secondary" style="font-size: 0.72rem;">
              <span class="text-uppercase fw-semibold tracking-wider"><i class="pi pi-code me-1"></i> Error Telemetry & Diagnostics</span>
              <span class="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25">HTTP {{ apiErrorDetails?.status || 500 }}</span>
            </div>
            <div class="row g-2" style="font-size: 0.8rem;">
              <div class="col-12 col-md-6">
                <span class="text-secondary d-block">Target API Endpoint:</span>
                <span class="text-body fw-bold text-break">{{ apiUrl }}</span>
              </div>
              <div class="col-12 col-md-6">
                <span class="text-secondary d-block">Request Route:</span>
                <span class="text-body fw-bold">{{ apiErrorDetails?.url || '/api/Menus' }}</span>
              </div>
              <div class="col-12 mt-2">
                <span class="text-secondary d-block">Server Error Output:</span>
                <div class="p-2 rounded bg-body border text-danger fw-bold mt-1 text-break" style="font-size: 0.82rem;">
                  {{ apiErrorDetails?.message || 'HTTP Error 500 - Internal Server Error' }}
                </div>
              </div>
            </div>
          </div>

          <!-- User Guidance -->
          <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 text-secondary small" style="font-size: 0.78rem;">
            <div class="d-flex align-items-center gap-1.5">
              <i class="pi pi-info-circle text-primary"></i>
              <span>Theme & Appearance options below remain fully functional locally.</span>
            </div>
            <span class="text-secondary">SwitchFiber Network Ops &bull; Status Monitor</span>
          </div>
        </div>
      </div>

      <!-- Main Content Container -->
      <div class="row g-4">
        <!-- Left Column: Navigation Tabs & Profile Overview Card -->
        <div class="col-12 col-lg-4 sfa-tracker-settings-nav-col">
          <!-- Profile Card -->
          <div class="card shadow-sm border-0 rounded-4 p-4 text-center mb-4 bg-body">
            <div class="position-relative d-inline-block mx-auto mb-3">
              <div 
                class="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold shadow-sm mx-auto border border-3 border-white" 
                style="width: 88px; height: 88px; font-size: 2.25rem;"
              >
                {{ userInitial }}
              </div>
              <span class="position-absolute bottom-0 end-0 p-2 bg-success border border-light rounded-circle" title="Online"></span>
            </div>
            <h5 class="fw-bold text-body mb-1">{{ userDisplayName }}</h5>
            <!-- <p class="small text-secondary mb-3">{{ user?.email || 'admin@switchfiber.com' }}</p> -->
            <!-- Gene - Nov, 26, 2026: Fall back to configured support email from ApplicationConfiguration (SUPPORT1) -->
            <p class="small text-secondary mb-3">{{ user?.email || appConfigStore.supportEmail }}</p>
            <div class="d-inline-flex align-items-center px-3 py-1.5 bg-primary bg-opacity-10 text-primary rounded-pill small fw-semibold mx-auto">
              <i class="pi pi-shield me-2"></i>
              <span>{{ userRole }}</span>
            </div>
          </div>

          <!-- Quick Navigation -->
          <div class="list-group shadow-sm border-0 rounded-4 overflow-hidden">
            <!-- Gene - Nov, 25, 2026: Added Application Configuration tab in Settings navigation -->
            <button
              v-if="canAccessTheme"
              @click="activeSection = 'theme'"
              class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
              :class="{ 'bg-primary text-white fw-bold': activeSection === 'theme' }"
            >
              <div class="d-flex align-items-center gap-3">
                <i class="pi pi-palette fs-5"></i>
                <span>Theme & Appearance</span>
              </div>
              <i class="pi pi-chevron-right small"></i>
            </button>

            <button
              @click="activeSection = 'app-config'"
              class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
              :class="{ 'bg-primary text-white fw-bold': activeSection === 'app-config' }"
            >
              <div class="d-flex align-items-center gap-3">
                <i class="pi pi-sliders-h fs-5"></i>
                <span>Application Configuration</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span v-if="isApiDown" class="badge bg-secondary bg-opacity-25 text-secondary rounded-pill px-2 py-0.5" style="font-size: 0.68rem;">Offline</span>
                <span
                  v-else-if="appConfigs.length > 0"
                  class="badge rounded-pill px-2 py-0.5"
                  :class="activeSection === 'app-config' ? 'bg-white text-primary' : 'bg-primary bg-opacity-10 text-primary'"
                  style="font-size: 0.68rem;"
                >
                  {{ appConfigs.length }}
                </span>
                <i class="pi pi-chevron-right small"></i>
              </div>
            </button>

            <button
              @click="activeSection = 'menu-settings'"
              class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
              :class="{ 'bg-primary text-white fw-bold': activeSection === 'menu-settings' }"
            >
              <div class="d-flex align-items-center gap-3">
                <i class="pi pi-table fs-5"></i>
                <span>Menu Settings</span>
              </div>
              <i class="pi pi-chevron-right small"></i>
            </button>
          
          <button 
            @click="activeSection = 'profile'" 
            class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
            :class="{ 'bg-primary text-white fw-bold': activeSection === 'profile' }"
          >
            <div class="d-flex align-items-center gap-3">
              <i class="pi pi-user fs-5"></i>
              <span>Profile Information</span>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span v-if="isApiDown" class="badge bg-secondary bg-opacity-25 text-secondary rounded-pill px-2 py-0.5" style="font-size: 0.68rem;">Offline</span>
              <i class="pi pi-chevron-right small"></i>
            </div>
          </button>

          <button 
            @click="activeSection = 'security'" 
            class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
            :class="{ 'bg-primary text-white fw-bold': activeSection === 'security' }"
          >
            <div class="d-flex align-items-center gap-3">
              <i class="pi pi-lock fs-5"></i>
              <span>Security & Password</span>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span v-if="isApiDown" class="badge bg-secondary bg-opacity-25 text-secondary rounded-pill px-2 py-0.5" style="font-size: 0.68rem;">Offline</span>
              <i class="pi pi-chevron-right small"></i>
            </div>
          </button>

            <button 
              @click="activeSection = 'system'" 
              class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
              :class="{ 'bg-primary text-white fw-bold': activeSection === 'system' }"
            >
              <div class="d-flex align-items-center gap-3">
                <i class="pi pi-server fs-5"></i>
                <span>API & System Info</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span v-if="isApiDown" class="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25 rounded-pill px-2 py-0.5" style="font-size: 0.68rem;">Offline</span>
                <i class="pi pi-chevron-right small"></i>
              </div>
            </button>

            <button
              v-if="canManageIntegrations"
              @click="activeSection = 'integrations'"
              class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
              :class="{ 'bg-primary text-white fw-bold': activeSection === 'integrations' }"
            >
              <div class="d-flex align-items-center gap-3">
                <i class="pi pi-envelope fs-5"></i>
                <span>Email Integrations</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span v-if="isApiDown" class="badge bg-secondary bg-opacity-25 text-secondary rounded-pill px-2 py-0.5" style="font-size: 0.68rem;">Offline</span>
                <i class="pi pi-chevron-right small"></i>
              </div>
            </button>

            <button
              v-if="canManageIntegrations"
              @click="activeSection = 'sms-settings'"
              class="list-group-item list-group-item-action d-flex align-items-center justify-content-between p-3 border-0"
              :class="{ 'bg-primary text-white fw-bold': activeSection === 'sms-settings' }"
            >
              <div class="d-flex align-items-center gap-3">
                <i class="pi pi-comment fs-5"></i>
                <span>Text / SMS Settings</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span v-if="isApiDown" class="badge bg-secondary bg-opacity-25 text-secondary rounded-pill px-2 py-0.5" style="font-size: 0.68rem;">Offline</span>
                <span
                  v-else
                  class="badge rounded-pill px-2 py-0.5"
                  :class="activeSection === 'sms-settings' ? 'bg-white text-primary' : 'bg-primary bg-opacity-10 text-primary'"
                  style="font-size: 0.68rem;"
                >
                  iTexMo
                </span>
                <i class="pi pi-chevron-right small"></i>
              </div>
            </button>
        </div>
      </div>

      <!-- Right Column: Settings Content Panes -->
      <div class="col-12 col-lg-8 sfa-tracker-settings-panel-col">

        <!-- 1. Theme & Appearance Section -->
        <div v-if="activeSection === 'theme'" class="card shadow-sm border-0 rounded-4 p-4 bg-body sfa-tracker-settings-panel-theme">
          <!-- Section Header -->
          <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
            <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
              <i class="pi pi-palette fs-4"></i>
            </div>
            <div>
              <h5 class="fw-bold text-body mb-1">Theme, Palette & Typography Design System</h5>
              <p class="small text-secondary mb-0">Explore the SwitchFiber brand color codes, interaction highlight states, and typography specifications.</p>
            </div>
          </div>

          <!-- Active Theme & Mode Toggle Banner -->
          <div class="p-3 rounded-4 border bg-body-tertiary mb-4 d-flex align-items-center justify-content-between flex-wrap gap-3">
            <div class="d-flex align-items-center gap-3">
              <span
                class="rounded-circle d-inline-block border border-2 border-white shadow-sm flex-shrink-0"
                style="width: 36px; height: 36px; background-color: var(--bs-primary);"
              ></span>
              <div>
                <div class="fw-bold small text-body d-flex align-items-center gap-2">
                  <span>{{ activeThemeLabel }}</span>
                  <span class="badge bg-primary rounded-pill px-2.5 py-0.5" style="font-size: 0.7rem;">Active</span>
                </div>
                <div class="text-secondary small mt-0.5" style="font-size: 0.75rem;">
                  Mode: <strong class="text-body">{{ isDark ? 'Dark Theme' : 'Light Theme' }}</strong> · Eye-Friendly 8-hour ergonomics palette
                </div>
              </div>
            </div>
            <button 
              @click="toggleTheme" 
              class="btn btn-primary btn-sm px-3.5 py-2 fw-semibold rounded-pill shadow-xs d-inline-flex align-items-center gap-2"
            >
              <i :class="isDark ? 'pi pi-sun' : 'pi pi-moon'"></i>
              <span>Switch to {{ isDark ? 'Light Mode' : 'Dark Mode' }}</span>
            </button>
          </div>

          <!-- Gene - Dec, 19, 2026: toggle compact mobile app QR widget inside the Home Welcome banner -->
          <div class="p-3 rounded-4 border bg-body-tertiary mb-4 d-flex align-items-center justify-content-between flex-wrap gap-3 sfa-tracker-settings-mobile-apps-toggle">
            <div class="d-flex align-items-center gap-3">
              <div
                class="rounded-3 bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center flex-shrink-0"
                style="width: 38px; height: 38px;"
              >
                <i class="pi pi-mobile fs-5" aria-hidden="true"></i>
              </div>
              <div>
                <div class="fw-bold small text-body">Home Welcome Banner: Mobile App QR</div>
                <div class="text-secondary small mt-0.5" style="font-size: 0.75rem;">
                  Show compact Switch Fiber Tech iOS and Android QR links beside Welcome back on the Home page.
                </div>
              </div>
            </div>
            <ToggleSwitch
              :modelValue="showHomeMobileApps"
              inputId="settings-show-home-mobile-apps"
              aria-label="Show Mobile App QR on Home"
              @update:modelValue="handleToggleHomeMobileApps"
            />
          </div>

          <!-- Gene - Nov, 25, 2026: Interactive Brand Theme Color Customizer backed by /api/ApplicationConfiguration -->
          <div class="p-4 rounded-4 border bg-body-tertiary mb-4 sfa-tracker-settings-theme-customizer">
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
              <div>
                <h6 class="fw-bold text-body mb-1 d-flex align-items-center gap-2">
                  <i class="pi pi-sparkles text-primary fs-6"></i>
                  <span>Brand Theme Color Customization</span>
                </h6>
                <p class="small text-secondary mb-0">
                  Pick a preset palette or enter a custom HEX color to preview live across buttons, tables, charts, and PDF exports, then save it to Application Configuration.
                </p>
              </div>
              <button
                type="button"
                class="btn btn-sm btn-outline-primary rounded-pill px-3"
                @click="activeSection = 'app-config'"
              >
                <i class="pi pi-sliders-h me-1"></i> Open All Configs
              </button>
            </div>

            <!-- Preset Color Swatches -->
            <div class="row g-2 mb-3">
              <div v-for="(palette, key) in THEME_PALETTES" :key="key" class="col-6 col-sm-4 col-xl-2">
                <button
                  type="button"
                  class="w-100 p-2 rounded-3 border bg-body text-start d-flex align-items-center gap-2 transition-all theme-preset-pill"
                  :class="isThemePresetSelected(palette.primary) ? 'border-primary shadow-sm' : ''"
                  @click="selectPresetThemeColor(palette.primary)"
                >
                  <span
                    class="rounded-circle flex-shrink-0 border"
                    :style="{ width: '20px', height: '20px', backgroundColor: palette.primary }"
                  ></span>
                  <span class="min-w-0">
                    <span class="d-block fw-semibold text-body text-truncate" style="font-size: 0.72rem;">{{ palette.name.replace('SwitchFiber ', '') }}</span>
                    <code class="d-block text-secondary" style="font-size: 0.65rem;">{{ palette.primary }}</code>
                  </span>
                </button>
              </div>
            </div>

            <!-- Custom HEX Picker + Save / Reset Actions -->
            <div class="d-flex align-items-end justify-content-between flex-wrap gap-3 pt-2 border-top">
              <div class="d-flex align-items-center gap-3 flex-wrap">
                <div>
                  <label class="form-label small fw-semibold text-secondary mb-1 d-block">Custom Color</label>
                  <input
                    type="color"
                    :value="themeColorPickerValue"
                    @input="onThemeColorPickerInput"
                    class="form-control form-control-color p-1 rounded-3 border bg-body config-color-input"
                    title="Pick custom primary brand color"
                  />
                </div>
                <div>
                  <label class="form-label small fw-semibold text-secondary mb-1 d-block">HEX Code</label>
                  <InputText
                    v-model="customThemeHexInput"
                    @update:modelValue="onCustomHexTyped"
                    placeholder="#e74c5a"
                    class="p-inputtext-sm font-monospace"
                    style="width: 130px;"
                  />
                </div>
              </div>

              <div class="d-flex align-items-center gap-2 flex-wrap">
                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm rounded-3 px-3"
                  @click="handleResetDefaultThemeColor"
                  :disabled="isSavingThemeColor"
                >
                  <i class="pi pi-undo me-1"></i> Reset Default
                </button>
                <button
                  type="button"
                  class="btn btn-primary btn-sm rounded-3 px-3 fw-semibold d-inline-flex align-items-center gap-2"
                  @click="handleSaveThemePrimaryColor"
                  :disabled="isApiDown || isSavingThemeColor || !isCustomThemeHexValid"
                >
                  <span v-if="isSavingThemeColor" class="spinner-border spinner-border-sm" role="status"></span>
                  <i v-else class="pi pi-save"></i>
                  <span>{{ isSavingThemeColor ? 'Saving…' : 'Save to Application Configuration' }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 1. Primary & Brand Color Palette -->
          <div class="mb-4">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <h6 class="fw-bold text-body mb-0 d-flex align-items-center">
                <i class="pi pi-bookmark text-primary me-2 fs-6"></i>
                <span>Primary & Brand Colors</span>
              </h6>
              <span class="small text-secondary" style="font-size: 0.75rem;">Click any card to copy HEX</span>
            </div>
            <p class="small text-secondary mb-3">Core brand identity and primary interaction colors across buttons, navigation links, and active indicators.</p>

            <div class="row g-3 px-1 px-md-2">
              <div v-for="c in primaryColors" :key="c.hex" class="col-12 col-sm-6 col-xl-4">
                <div
                  class="p-4 rounded-3 border bg-body-tertiary h-100 cursor-pointer color-swatch-card transition-all d-flex flex-column"
                  @click="copyHex(displayHex(c))"
                  v-tooltip.top="`Click to copy ${displayHex(c)}`"
                >
                  <div class="d-flex align-items-center gap-3 mb-3">
                    <div
                      class="rounded-3 shadow-xs border flex-shrink-0"
                      :style="{ width: '42px', height: '42px', backgroundColor: swatchColor(c) }"
                    ></div>
                    <div class="min-w-0">
                      <div class="fw-bold small text-body swatch-name">{{ c.name }}</div>
                      <code class="small text-primary fw-bold">{{ displayHex(c) }}</code>
                    </div>
                  </div>
                  <div class="small text-secondary swatch-usage">{{ c.usage }}</div>
                  <div class="mt-3 pt-2.5 border-top d-flex align-items-center justify-content-between gap-3 text-secondary" style="font-size: 0.7rem;">
                    <span class="font-monospace swatch-token">{{ c.token }}</span>
                    <i :class="copiedHex === c.hex ? 'pi pi-check text-success' : 'pi pi-copy'" class="flex-shrink-0" style="font-size: 0.75rem;"></i>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 2. Table & Interaction Highlights Palette -->
          <div class="mb-5 pt-4 border-top">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <h6 class="fw-bold text-body mb-0 d-flex align-items-center">
                <i class="pi pi-table text-primary me-2 fs-6"></i>
                <span>Table & Paginator Highlights</span>
              </h6>
              <span class="small text-secondary" style="font-size: 0.75rem;">Active selection & hover tokens</span>
            </div>
            <p class="small text-secondary mb-3">Highlight rules applied to data table row selections, row hover feedback, and pagination buttons.</p>

            <div class="row g-3 px-1 px-md-2">
              <div v-for="c in tableHighlightColors" :key="c.name" class="col-12 col-sm-6 col-xl-4">
                <div
                  class="p-4 rounded-3 border bg-body-tertiary h-100 cursor-pointer color-swatch-card transition-all d-flex flex-column"
                  @click="copyHex(displayHex(c))"
                  v-tooltip.top="`Click to copy ${displayHex(c)}`"
                >
                  <div class="d-flex align-items-center gap-3 mb-3">
                    <div
                      class="rounded-3 shadow-xs border flex-shrink-0"
                      :style="{ width: '42px', height: '42px', backgroundColor: swatchColor(c) }"
                    ></div>
                    <div class="min-w-0">
                      <div class="fw-bold small text-body swatch-name">{{ c.name }}</div>
                      <code class="small text-primary fw-bold">{{ displayHex(c) }}</code>
                    </div>
                  </div>
                  <div class="small text-secondary swatch-usage">{{ c.usage }}</div>
                  <div class="mt-3 pt-2.5 border-top d-flex align-items-center justify-content-between gap-3 text-secondary" style="font-size: 0.7rem;">
                    <span class="font-monospace swatch-token">{{ c.token }}</span>
                    <i :class="copiedHex === c.hex ? 'pi pi-check text-success' : 'pi pi-copy'" class="flex-shrink-0" style="font-size: 0.75rem;"></i>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 3. Live Component Visual Preview -->
          <div class="mb-5 pt-4 border-top">
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
              <h6 class="fw-bold text-body mb-0 d-flex align-items-center">
                <i class="pi pi-eye text-primary me-2 fs-6"></i>
                <span>Live Component Visual Preview</span>
              </h6>
              <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-2.5 py-1 small fw-semibold">Interactive Token Preview</span>
            </div>
            <p class="small text-secondary mb-4">Real-time simulation of table interaction states, pagination controls, and interface elements using the current theme token palette.</p>
            
            <!-- Table Row Interaction States -->
            <div class="mb-4 px-1 px-md-2">
              <div class="small fw-semibold text-secondary text-uppercase tracking-wider mb-3" style="font-size: 0.72rem; letter-spacing: 0.5px;">
                Table Row State Progression
              </div>
              
              <div class="d-flex flex-column gap-3">
                <!-- Normal Row -->
                <div class="d-flex align-items-center justify-content-between px-4 py-3.5 rounded-3 bg-body border shadow-xs flex-wrap gap-3">
                  <div class="d-flex align-items-center gap-3">
                    <span class="badge bg-secondary bg-opacity-10 text-secondary border px-2.5 py-1">#101</span>
                    <div>
                      <div class="text-body fw-semibold small">Normal Table Row</div>
                      <div class="text-secondary small" style="font-size: 0.75rem;">Default table surface layer</div>
                    </div>
                  </div>
                  <span class="badge bg-secondary bg-opacity-10 text-secondary border px-2.5 py-1 small">Default State</span>
                </div>

                <!-- Hovered Row (Soft Warm Tint) -->
                <div class="d-flex align-items-center justify-content-between px-4 py-3.5 rounded-3 border flex-wrap gap-3" style="background-color: var(--theme-row-hover-solid); border-color: var(--bs-primary-border-subtle) !important;">
                  <div class="d-flex align-items-center gap-3">
                    <span class="badge bg-primary bg-opacity-10 text-primary border border-primary-subtle px-2.5 py-1">#102</span>
                    <div>
                      <div class="text-body fw-bold small">Hovered Table Row</div>
                      <div class="text-secondary small" style="font-size: 0.75rem;">Interactive hover feedback (<code class="text-secondary">--theme-row-hover-solid</code>)</div>
                    </div>
                  </div>
                  <span class="badge bg-primary bg-opacity-10 text-primary border border-primary-subtle px-2.5 py-1 small fw-semibold">Hover Active</span>
                </div>

                <!-- Selected Row (Theme Highlight) -->
                <div class="d-flex align-items-center justify-content-between px-4 py-3.5 rounded-3 text-white shadow-xs flex-wrap gap-3" style="background-color: var(--theme-row-highlight);">
                  <div class="d-flex align-items-center gap-3">
                    <span class="badge bg-white text-primary fw-bold px-2.5 py-1">#103</span>
                    <div>
                      <div class="fw-bold small text-white">Active Selected Row</div>
                      <div class="text-white text-opacity-85 small" style="font-size: 0.75rem;">Selected row highlight (<code class="text-white text-opacity-85">--theme-row-highlight</code>)</div>
                    </div>
                  </div>
                  <span class="badge bg-white bg-opacity-25 text-white border border-white border-opacity-50 px-2.5 py-1 small fw-semibold">Selected State</span>
                </div>
              </div>
            </div>

            <!-- Visual Spacing Break -->
            <div class="my-4 pt-1"></div>

            <!-- Paginator Component Preview -->
            <div class="px-1 px-md-2 mb-2">
              <div class="p-4 rounded-3 bg-body border shadow-xs">
                <div class="d-flex align-items-center justify-content-between flex-wrap gap-3">
                  <div>
                    <div class="small fw-semibold text-body">Paginator Button States</div>
                    <div class="text-secondary small" style="font-size: 0.75rem;">Soft light theme highlight with subtle border</div>
                  </div>
                  
                  <div class="d-flex align-items-center gap-2 flex-wrap">
                    <span class="px-3 py-1.5 rounded-2 small fw-medium border text-secondary bg-body shadow-2xs">‹ Prev</span>
                    <span class="px-3 py-1.5 rounded-2 small fw-medium border text-secondary bg-body shadow-2xs">1</span>
                    <span class="px-3 py-1.5 rounded-2 small fw-bold text-primary border shadow-xs" style="background-color: var(--bs-primary-bg-subtle); border-color: var(--bs-primary);">2 (Active)</span>
                    <span class="px-3 py-1.5 rounded-2 small fw-semibold text-primary border shadow-2xs" style="background-color: var(--theme-row-hover-solid); border-color: var(--bs-primary-border-subtle);">3 (Hover)</span>
                    <span class="px-3 py-1.5 rounded-2 small fw-medium border text-secondary bg-body shadow-2xs">Next ›</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 4. Status & Functional Colors -->
          <div class="mb-5 pt-4 border-top">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <h6 class="fw-bold text-body mb-0 d-flex align-items-center">
                <i class="pi pi-check-circle text-success me-2 fs-6"></i>
                <span>Status & Functional Colors</span>
              </h6>
              <span class="small text-secondary" style="font-size: 0.75rem;">Semantic feedback states</span>
            </div>
            <p class="small text-secondary mb-3">System status badges, alerts, toast notifications, and operation indicators.</p>

            <div class="row g-3 px-1 px-md-2">
              <div v-for="c in statusColors" :key="c.hex" class="col-12 col-sm-6 col-xl-3">
                <div 
                  class="p-4 rounded-3 border bg-body-tertiary h-100 cursor-pointer color-swatch-card transition-all"
                  @click="copyHex(displayHex(c))"
                  v-tooltip.top="`Click to copy ${displayHex(c)}`"
                >
                  <div class="d-flex align-items-center gap-3 mb-3">
                    <div
                      class="rounded-3 shadow-xs border flex-shrink-0"
                      :style="{ width: '38px', height: '38px', backgroundColor: swatchColor(c) }"
                    ></div>
                    <div class="min-w-0">
                      <div class="fw-bold small text-body swatch-name">{{ c.name }}</div>
                      <code class="small fw-bold" :style="{ color: displayHex(c) }">{{ displayHex(c) }}</code>
                    </div>
                  </div>
                  <div class="small text-secondary swatch-usage">{{ c.usage }}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 5. Surface, Neutral & Canvas Palette -->
          <div class="mb-5 pt-4 border-top">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <h6 class="fw-bold text-body mb-0 d-flex align-items-center">
                <i class="pi pi-box text-secondary me-2 fs-6"></i>
                <span>Surface & Background Canvas</span>
              </h6>
              <span class="small text-secondary" style="font-size: 0.75rem;">Layout backgrounds & elevations</span>
            </div>
            <p class="small text-secondary mb-3">Theme background surfaces, elevated modal layers, and tooltip containers.</p>

            <div class="row g-3 px-1 px-md-2">
              <div v-for="c in surfaceColors" :key="c.name" class="col-12 col-sm-6 col-xl-4">
                <div 
                  class="p-4 rounded-3 border bg-body-tertiary h-100 cursor-pointer color-swatch-card transition-all"
                  @click="copyHex(displayHex(c))"
                  v-tooltip.top="`Click to copy ${displayHex(c)}`"
                >
                  <div class="d-flex align-items-center gap-3 mb-3">
                    <div
                      class="rounded-3 shadow-xs border flex-shrink-0"
                      :style="{ width: '38px', height: '38px', backgroundColor: swatchColor(c) }"
                    ></div>
                    <div class="min-w-0">
                      <div class="fw-bold small text-body swatch-name">{{ c.name }}</div>
                      <code class="small text-body fw-bold">{{ displayHex(c) }}</code>
                    </div>
                  </div>
                  <div class="small text-secondary swatch-usage">{{ c.usage }}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 6. Typography System & Font Stack -->
          <div class="pt-4 border-top">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <h6 class="fw-bold text-body mb-0 d-flex align-items-center">
                <i class="pi pi-align-left text-primary me-2 fs-6"></i>
                <span>Typography & Font Families</span>
              </h6>
              <span class="small text-secondary" style="font-size: 0.75rem;">Typeface hierarchy & font stacks</span>
            </div>
            <p class="small text-secondary mb-4">Standard font families and weight distributions configured across SwitchFiber with balanced spacing and optimal legibility.</p>

            <div class="d-flex flex-column gap-3 px-1 px-md-2">
              <!-- Body Font: Inter -->
              <div class="p-4 rounded-3 border bg-body-tertiary typography-card">
                <div class="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 mb-3 border-bottom">
                  <div class="d-flex align-items-center gap-3">
                    <span class="badge bg-primary text-white px-3 py-2 rounded-2">Body Font</span>
                    <span class="fs-6 fw-bold text-body">Inter</span>
                  </div>
                  <code class="type-token">var(--font-family-base)</code>
                </div>

                <div class="type-stack mb-3">
                  <span class="fw-semibold text-body">Font stack</span>
                  <code>"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif</code>
                </div>

                <div class="type-specimen pb-3 mb-3 border-bottom">
                  Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 0123456789
                </div>

                <dl class="type-weights mb-0">
                  <dt>400 · Regular</dt>
                  <dd style="font-weight: 400;">The quick brown fox jumps over the lazy dog. Standard interface typography for body text and descriptions.</dd>

                  <dt>500 · Medium</dt>
                  <dd style="font-weight: 500;">The quick brown fox jumps over the lazy dog. Used for table cells, active form inputs, and interactive labels.</dd>

                  <dt>600 · SemiBold</dt>
                  <dd style="font-weight: 600;">The quick brown fox jumps over the lazy dog. Applied to table headers, modal action buttons, and active tabs.</dd>

                  <dt>700 · Bold</dt>
                  <dd style="font-weight: 700;">The quick brown fox jumps over the lazy dog. Emphasized KPI statistics, card subtitles, and alert callouts.</dd>
                </dl>
              </div>

              <!-- Headings Font: Plus Jakarta Sans -->
              <div class="p-4 rounded-3 border bg-body-tertiary typography-card">
                <div class="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 mb-3 border-bottom">
                  <div class="d-flex align-items-center gap-3">
                    <span class="badge bg-primary text-white px-3 py-2 rounded-2">Heading Font</span>
                    <span class="fs-6 fw-bold text-body">Plus Jakarta Sans</span>
                  </div>
                  <code class="type-token">var(--font-family-heading)</code>
                </div>

                <div class="type-stack mb-3">
                  <span class="fw-semibold text-body">Font stack</span>
                  <code>"Plus Jakarta Sans", "Inter", sans-serif</code>
                </div>

                <div class="type-specimen pb-3 mb-3 border-bottom" style="font-family: 'Plus Jakarta Sans', sans-serif;">
                  Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 0123456789
                </div>

                <dl class="type-weights mb-0">
                  <dt>Display</dt>
                  <dd>
                    <span class="d-block fs-5 fw-bold text-body" style="font-family: 'Plus Jakarta Sans', sans-serif; line-height: 1.3;">
                      SwitchFiber Enterprise Fiber Network Management
                    </span>
                    <span class="d-block text-secondary mt-1">
                      Applied to page titles (H1–H6), dashboard summary figures, brand navigation titles, and elevated section headings.
                    </span>
                  </dd>
                </dl>
              </div>

              <!-- Monospace Font: SFMono / Menlo / Consolas -->
              <div class="p-4 rounded-3 border bg-body-tertiary typography-card">
                <div class="d-flex align-items-center justify-content-between flex-wrap gap-3 pb-3 mb-3 border-bottom">
                  <div class="d-flex align-items-center gap-3">
                    <span class="badge bg-secondary text-white px-3 py-2 rounded-2">Monospace Font</span>
                    <span class="fs-6 fw-bold text-body">SFMono / Menlo / Consolas</span>
                  </div>
                  <code class="type-token">font-monospace</code>
                </div>

                <div class="type-stack mb-3">
                  <span class="fw-semibold text-body">Font stack</span>
                  <code>"SFMono-Regular", Menlo, Monaco, Consolas, "Courier New", monospace</code>
                </div>

                <div class="type-specimen font-monospace pb-3 mb-3 border-bottom">
                  0123456789 :.-_/#?&=!$^*+@
                </div>

                <dl class="type-weights mb-0">
                  <dt>IP Address</dt>
                  <dd class="font-monospace">192.168.100.1 &bull; 10.200.4.254/24</dd>

                  <dt>Hardware MAC</dt>
                  <dd class="font-monospace">00:1A:2B:3C:4D:5E</dd>

                  <dt>Device Serial</dt>
                  <dd class="font-monospace">SF-89210-LCP-PORT-04</dd>

                  <dt>VLAN Tag</dt>
                  <dd class="font-monospace">VLAN-1042 [Primary Uplink]</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. Profile Information Section -->
        <div v-if="activeSection === 'profile'" class="card shadow-sm border-0 rounded-4 p-4 bg-body sfa-tracker-settings-panel-profile">
          <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
            <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
              <i class="pi pi-user fs-4"></i>
            </div>
            <div>
              <h5 class="fw-bold text-body mb-1">Profile Information</h5>
              <p class="small text-secondary mb-0">Update your account personal information and contact details.</p>
            </div>
          </div>

          <!-- Alert Notification Banner -->
          <div v-if="profileMsg.text" :class="['alert d-flex align-items-center rounded-3 p-3 mb-3 small', profileMsg.isError ? 'alert-danger' : 'alert-success']" role="alert">
            <i :class="['pi me-2 fs-5 flex-shrink-0', profileMsg.isError ? 'pi-exclamation-triangle' : 'pi-check-circle']"></i>
            <div>{{ profileMsg.text }}</div>
          </div>

          <form @submit.prevent="saveProfile">
            <div class="row g-3 mb-3">
              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold text-secondary">Username</label>
                <InputText v-model="profileForm.username" class="w-100 p-inputtext-sm" required />
              </div>
              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold text-secondary">Email Address</label>
                <InputText v-model="profileForm.email" type="email" class="w-100 p-inputtext-sm" required />
              </div>
            </div>

            <div class="row g-3 mb-3">
              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold text-secondary">First Name</label>
                <InputText v-model="profileForm.fname" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold text-secondary">Last Name</label>
                <InputText v-model="profileForm.lname" class="w-100 p-inputtext-sm" />
              </div>
            </div>

            <div class="mb-4">
              <label class="form-label small fw-semibold text-secondary">Contact Number</label>
              <InputText v-model="profileForm.contactnumber" class="w-100 p-inputtext-sm" />
            </div>

            <div class="d-flex justify-content-end gap-2">
              <button type="submit" class="btn btn-primary px-4 fw-bold shadow-sm d-flex align-items-center gap-2" :disabled="isSavingProfile">
                <span v-if="isSavingProfile" class="spinner-border spinner-border-sm" role="status"></span>
                <i v-else class="pi pi-check"></i>
                <span>{{ isSavingProfile ? 'Saving...' : 'Save Profile Changes' }}</span>
              </button>
            </div>
          </form>

          <!-- Gene - Dec, 19, 2026: fallback toggle for roles without Theme & Appearance access -->
          <div
            v-if="!canAccessTheme"
            class="p-3 rounded-4 border bg-body-tertiary mt-4 d-flex align-items-center justify-content-between flex-wrap gap-3 sfa-tracker-settings-mobile-apps-toggle"
          >
            <div class="d-flex align-items-center gap-3">
              <div
                class="rounded-3 bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center flex-shrink-0"
                style="width: 38px; height: 38px;"
              >
                <i class="pi pi-mobile fs-5" aria-hidden="true"></i>
              </div>
              <div>
                <div class="fw-bold small text-body">Home Welcome Banner: Mobile App QR</div>
                <div class="text-secondary small mt-0.5" style="font-size: 0.75rem;">
                  Show compact Switch Fiber Tech iOS and Android QR links beside Welcome back on the Home page.
                </div>
              </div>
            </div>
            <ToggleSwitch
              :modelValue="showHomeMobileApps"
              inputId="settings-show-home-mobile-apps-profile"
              aria-label="Show Mobile App QR on Home"
              @update:modelValue="handleToggleHomeMobileApps"
            />
          </div>
        </div>

        <!-- 3. Security Section -->
        <div v-else-if="activeSection === 'security'" class="card shadow-sm border-0 rounded-4 p-4 bg-body sfa-tracker-settings-panel-security">
          <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
            <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
              <i class="pi pi-lock fs-4"></i>
            </div>
            <div>
              <h5 class="fw-bold text-body mb-1">Security & Password</h5>
              <p class="small text-secondary mb-0">Ensure your account security by updating your account password.</p>
            </div>
          </div>

          <!-- Alert Notification Banner -->
          <div v-if="securityMsg.text" :class="['alert d-flex align-items-center rounded-3 p-3 mb-3 small', securityMsg.isError ? 'alert-danger' : 'alert-success']" role="alert">
            <i :class="['pi me-2 fs-5 flex-shrink-0', securityMsg.isError ? 'pi-exclamation-triangle' : 'pi-check-circle']"></i>
            <div>{{ securityMsg.text }}</div>
          </div>

          <form @submit.prevent="updatePassword">
            <div class="mb-3">
              <label class="form-label small fw-semibold text-secondary">Current Password</label>
              <Password v-model="securityForm.currentPassword" :toggleMask="true" :feedback="false" class="w-100 d-flex" inputClass="w-100 p-inputtext-sm" required />
            </div>

            <div class="row g-3 mb-4">
              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold text-secondary">New Password</label>
                <Password v-model="securityForm.newPassword" :toggleMask="true" :feedback="false" class="w-100 d-flex" inputClass="w-100 p-inputtext-sm" required />
              </div>
              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold text-secondary">Confirm New Password</label>
                <Password v-model="securityForm.confirmPassword" :toggleMask="true" :feedback="false" class="w-100 d-flex" inputClass="w-100 p-inputtext-sm" required />
              </div>
            </div>

            <div class="d-flex justify-content-end">
              <button type="submit" class="btn btn-primary px-4 fw-bold shadow-sm d-flex align-items-center gap-2" :disabled="isUpdatingPassword">
                <span v-if="isUpdatingPassword" class="spinner-border spinner-border-sm" role="status"></span>
                <i v-else class="pi pi-lock-open"></i>
                <span>{{ isUpdatingPassword ? 'Updating...' : 'Update Password' }}</span>
              </button>
            </div>
          </form>
        </div>

        <!-- Gene - Nov, 25, 2026: Centralized Application Configuration Management Panel -->
        <div v-else-if="activeSection === 'app-config'" class="card shadow-sm border-0 rounded-4 p-4 bg-body sfa-tracker-settings-panel-app-config">
          <div class="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4 pb-3 border-bottom">
            <div class="d-flex align-items-center gap-3">
              <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
                <i class="pi pi-sliders-h fs-4"></i>
              </div>
              <div>
                <h5 class="fw-bold text-body mb-1">Application Configuration</h5>
                <p class="small text-secondary mb-0">
                  Manage global key-value settings, theme colors, and runtime preferences stored in <code>/api/ApplicationConfiguration</code>.
                </p>
              </div>
            </div>
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <!-- Gene - Nov, 26, 2026: One-click Seed Default Setup button for missing canonical Setting Codes -->
              <button
                type="button"
                class="btn btn-outline-primary btn-sm rounded-3 px-3 d-inline-flex align-items-center gap-1.5 sfa-tracker-settings-seed-defaults"
                @click="handleSeedDefaultConfigs"
                :disabled="isSeedingDefaults || isSavingAppConfig || isApiDown"
              >
                <i class="pi" :class="isSeedingDefaults ? 'pi-spin pi-spinner' : 'pi-sparkles'"></i>
                <span>{{ isSeedingDefaults ? 'Seeding…' : 'Seed Default Setup' }}</span>
              </button>
              <button
                type="button"
                class="btn btn-outline-secondary btn-sm rounded-3 px-3 d-inline-flex align-items-center gap-1.5"
                @click="refreshAppConfigs"
                :disabled="isLoadingAppConfigs || isApiDown"
              >
                <i class="pi pi-refresh" :class="{ 'spin-icon': isLoadingAppConfigs }"></i>
                <span>Refresh</span>
              </button>
              <button
                type="button"
                class="btn btn-primary btn-sm rounded-3 px-3 fw-semibold d-inline-flex align-items-center gap-1.5"
                @click="openCreateConfigDialog()"
                :disabled="isApiDown"
              >
                <i class="pi pi-plus"></i>
                <span>Add Configuration</span>
              </button>
            </div>
          </div>

          <!-- Offline Notice -->
          <div v-if="isApiDown" class="alert alert-warning d-flex align-items-center gap-2 rounded-3 p-3 mb-3 small">
            <i class="pi pi-exclamation-triangle fs-5 flex-shrink-0"></i>
            <div>Backend API is currently offline. Connect to the server to view or modify Application Configuration records.</div>
          </div>

          <!-- Gene - Nov, 26, 2026: Dynamic Website Setup quick editor backed by short Setting Codes (TITLE1, BRAND1, etc.) -->
          <div class="p-3 p-md-4 rounded-4 border bg-body-tertiary mb-4 sfa-tracker-settings-site-setup">
            <div class="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
              <div>
                <h6 class="fw-bold text-body mb-0 d-flex align-items-center gap-2">
                  <i class="pi pi-globe text-primary"></i>
                  <span>Dynamic Website Setup</span>
                </h6>
                <p class="small text-secondary mb-0">
                  Customize live branding, titles, logos, and defaults stored as Setting Codes (<code>TITLE1</code>, <code>BRAND1</code>, <code>ROWS1</code>, etc.).
                </p>
              </div>
              <Button
                label="Save Website Setup"
                icon="pi pi-save"
                size="small"
                :loading="isSavingSiteSetup || isSavingAppConfig"
                :disabled="isApiDown"
                @click="handleSaveSiteSetup"
              />
            </div>

            <div class="row g-3">
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Page / Browser Title <code class="text-primary">TITLE1</code>
                </label>
                <InputText v-model="siteSetupForm.TITLE1" placeholder="SwitchFiber - Admin" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Brand / Portal Name <code class="text-primary">BRAND1</code>
                </label>
                <InputText v-model="siteSetupForm.BRAND1" placeholder="Switch Fiber" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Login Subtitle <code class="text-primary">SUBTITLE1</code>
                </label>
                <InputText v-model="siteSetupForm.SUBTITLE1" placeholder="Distributed Fiber Network Management" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Footer / Copyright Text <code class="text-primary">FOOTER1</code>
                </label>
                <InputText v-model="siteSetupForm.FOOTER1" placeholder="Switch Fiber Network Operations" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Landing Hero Subtitle <code class="text-primary">LANDING1</code>
                </label>
                <InputText v-model="siteSetupForm.LANDING1" placeholder="SwitchFiber Network Operations Hub..." class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Logo URL / Path <code class="text-primary">LOGO1</code>
                </label>
                <InputText v-model="siteSetupForm.LOGO1" placeholder="logo.png" class="w-100 p-inputtext-sm font-monospace" />
              </div>
              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Favicon URL / Path <code class="text-primary">FAVICON1</code>
                </label>
                <InputText v-model="siteSetupForm.FAVICON1" placeholder="favicon.ico" class="w-100 p-inputtext-sm font-monospace" />
              </div>
              <div class="col-12 col-sm-6 col-md-4">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Default Table Rows <code class="text-primary">ROWS1</code>
                </label>
                <Select
                  v-model="siteSetupForm.ROWS1"
                  :options="siteRowsOptions"
                  class="w-100"
                />
              </div>
              <div class="col-12 col-sm-6 col-md-4">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Default Theme Mode <code class="text-primary">MODE1</code>
                </label>
                <Select
                  v-model="siteSetupForm.MODE1"
                  :options="['light', 'dark']"
                  class="w-100"
                />
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold text-secondary mb-1">
                  Support Email <code class="text-primary">SUPPORT1</code>
                </label>
                <InputText v-model="siteSetupForm.SUPPORT1" placeholder="admin@switchfiber.com" class="w-100 p-inputtext-sm" />
              </div>
            </div>
          </div>

          <!-- Search + Filter Bar -->
          <div class="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-2 mb-3">
            <div class="position-relative flex-grow-1" style="max-width: 340px;">
              <i class="pi pi-search position-absolute top-50 translate-middle-y text-secondary" style="left: 0.75rem; font-size: 0.85rem;"></i>
              <InputText
                v-model="configSearchQuery"
                placeholder="Search by name, code, value, or description..."
                class="w-100 p-inputtext-sm"
                style="padding-left: 2.2rem;"
              />
            </div>
            <div class="d-flex align-items-center gap-1.5 flex-wrap">
              <button
                v-for="tab in configFilterTabs"
                :key="tab.key"
                type="button"
                class="btn btn-sm rounded-pill px-3 py-1"
                :class="configStatusFilter === tab.key ? 'btn-primary fw-semibold' : 'btn-outline-secondary'"
                @click="configStatusFilter = tab.key"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>

          <!-- Quick-Add Recommended Settings Strip -->
          <div v-if="availablePresetsToAdd.length > 0 && !isApiDown" class="p-3 rounded-3 bg-body-tertiary border mb-3">
            <div class="small fw-semibold text-secondary mb-2 d-flex align-items-center gap-1.5">
              <i class="pi pi-bolt text-primary"></i>
              <span>Quick-Add Recommended Settings</span>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button
                v-for="preset in availablePresetsToAdd"
                :key="preset.name"
                type="button"
                class="btn btn-sm btn-outline-primary rounded-pill px-2.5 py-1 d-inline-flex align-items-center gap-1.5"
                style="font-size: 0.75rem;"
                @click="openCreateConfigDialog(preset)"
              >
                <span
                  v-if="preset.valueType === 'color'"
                  class="rounded-circle border"
                  :style="{ width: '12px', height: '12px', backgroundColor: preset.defaultValue }"
                ></span>
                <i v-else class="pi pi-plus" style="font-size: 0.68rem;"></i>
                <span>{{ preset.name }}</span>
              </button>
            </div>
          </div>

          <!-- Loading State -->
          <div v-if="isLoadingAppConfigs && appConfigs.length === 0" class="text-center py-5 text-secondary">
            <i class="pi pi-spin pi-spinner fs-3 text-primary mb-2 d-block"></i>
            <span class="small">Loading Application Configuration settings…</span>
          </div>

          <!-- Empty State -->
          <div v-else-if="filteredAppConfigs.length === 0" class="text-center py-5 border rounded-4 bg-body-tertiary">
            <i class="pi pi-sliders-h fs-2 text-secondary opacity-50 mb-2 d-block"></i>
            <h6 class="fw-bold text-body mb-1">No matching configurations found</h6>
            <p class="small text-secondary mb-3">
              {{ appConfigs.length === 0 ? 'Create your first application setting or pick one of the recommended presets above.' : 'Try clearing your search query or switching filter tabs.' }}
            </p>
            <button
              v-if="!isApiDown"
              type="button"
              class="btn btn-primary btn-sm rounded-3 px-3"
              @click="openCreateConfigDialog()"
            >
              <i class="pi pi-plus me-1"></i> Create Setting
            </button>
          </div>

          <!-- Configurations Table -->
          <div v-else class="table-responsive border rounded-4">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light">
                <tr>
                  <!--
                  <th class="px-3 py-2.5">Setting Name</th>
                  <th class="px-3 py-2.5">Code</th>
                  -->
                  <!-- Gene - Nov, 26, 2026: Clarify Setting Code (name) vs server-generated Ref Code -->
                  <th class="px-3 py-2.5">Setting Code</th>
                  <th class="px-3 py-2.5">Server Ref</th>
                  <th class="px-3 py-2.5">Value</th>
                  <th class="px-3 py-2.5">Description</th>
                  <th class="px-3 py-2.5 text-center">Enabled</th>
                  <th class="px-3 py-2.5 text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in filteredAppConfigs" :key="item.id || item.code">
                  <td class="px-3 py-2.5">
                    <div class="fw-semibold text-body">{{ item.name }}</div>
                    <span
                      v-if="isKnownRuntimePreset(item.name)"
                      class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-2 py-0.5 mt-1"
                      style="font-size: 0.65rem;"
                    >
                      Live Setting
                    </span>
                  </td>
                  <td class="px-3 py-2.5">
                    <code class="small text-secondary">{{ item.code || '—' }}</code>
                  </td>
                  <td class="px-3 py-2.5">
                    <div class="d-inline-flex align-items-center gap-2">
                      <span
                        v-if="isHexValue(item.value)"
                        class="rounded-2 border shadow-xs flex-shrink-0"
                        :style="{ width: '20px', height: '20px', backgroundColor: item.value }"
                      ></span>
                      <span class="font-monospace text-body">{{ item.value }}</span>
                    </div>
                  </td>
                  <td class="px-3 py-2.5 text-secondary" style="max-width: 240px;">
                    <span class="text-truncate d-inline-block" style="max-width: 230px;" :title="item.description">
                      {{ item.description || '—' }}
                    </span>
                  </td>
                  <td class="px-3 py-2.5 text-center">
                    <ToggleSwitch
                      :modelValue="Boolean(item.isEnable)"
                      :disabled="isSavingAppConfig || isApiDown"
                      @update:modelValue="() => handleToggleConfig(item)"
                    />
                  </td>
                  <td class="px-3 py-2.5 text-end text-nowrap">
                    <button
                      type="button"
                      class="btn btn-sm btn-link text-secondary p-1 me-1"
                      title="View Details"
                      @click="openViewConfigDialog(item)"
                    >
                      <i class="pi pi-eye"></i>
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-link text-primary p-1 me-1"
                      title="Edit Configuration"
                      :disabled="isApiDown"
                      @click="openEditConfigDialog(item)"
                    >
                      <i class="pi pi-pencil"></i>
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-link text-danger p-1"
                      title="Delete Configuration"
                      :disabled="isApiDown"
                      @click="openDeleteConfigDialog(item)"
                    >
                      <i class="pi pi-trash"></i>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Menu Table Permissions & Field Visibility -->
        <div v-else-if="activeSection === 'menu-settings'" class="sfa-tracker-settings-panel-menu">
          <MenuSettingsPanel />
        </div>

        <!-- 4. System & API Info -->
        <div v-else-if="activeSection === 'system'" class="card shadow-sm border-0 rounded-4 p-4 bg-body sfa-tracker-settings-panel-system">
          <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
            <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
              <i class="pi pi-server fs-4"></i>
            </div>
            <div>
              <h5 class="fw-bold text-body mb-1">API & System Configuration</h5>
              <p class="small text-secondary mb-0">Backend environment parameters and system build information.</p>
            </div>
          </div>

          <!-- Connection Status Box -->
          <div v-if="isApiDown" class="alert alert-danger d-flex align-items-start gap-3 rounded-3 p-3 mb-4 small" role="alert">
            <i class="pi pi-exclamation-triangle mt-1 fs-5 flex-shrink-0 text-danger"></i>
            <div class="flex-grow-1">
              <div class="fw-bold">Connection Status: Backend Offline (HTTP Error {{ apiErrorDetails?.status || 500 }})</div>
              <div class="mt-1 text-break text-danger fw-semibold">{{ apiErrorDetails?.message || 'The server could not be reached.' }}</div>
              <div class="mt-2 text-secondary font-monospace" style="font-size: 0.75rem;">
                Endpoint: {{ apiUrl }} &bull; Route: {{ apiErrorDetails?.url || '/api/Menus' }}
              </div>
            </div>
            <button 
              type="button" 
              class="btn btn-sm btn-outline-danger d-flex align-items-center gap-1.5 flex-shrink-0" 
              :disabled="isRetrying"
              @click="handleRetryConnection"
            >
              <i class="pi pi-refresh" :class="{ 'spin-icon': isRetrying }"></i>
              <span>{{ isRetrying ? 'Checking…' : 'Retry' }}</span>
            </button>
          </div>
          <div v-else class="alert alert-success d-flex align-items-center gap-2 rounded-3 p-3 mb-4 small">
            <i class="pi pi-check-circle fs-5 flex-shrink-0 text-success"></i>
            <div><strong>Connection Status:</strong> Connected & Operational (Online)</div>
          </div>

          <!--
          <div class="mb-3">
            <label class="form-label small fw-semibold text-secondary">Target API Endpoint Host</label>
            <InputText :modelValue="apiUrl" readonly class="w-100 p-inputtext-sm bg-body-tertiary font-monospace" />
          </div>
          -->
          <!-- Gene - Dec, 11, 2026: show Live/Staging switch card for admin users -->
          <EnvironmentQuickSwitchCard
            v-if="canSwitchEnvironment"
            :envSwitch="envSwitch"
            @copied="handleServerInfoCopied"
          />
          <!-- Gene - Dec, 11, 2026: show server and database target details to Super Admin only -->
          <DeveloperServerInfoCard
            v-if="isSuperAdmin"
            :info="serverDbInfo"
            :isRefreshing="isRefreshingServerInfo"
            :isApiDown="isApiDown"
            @refresh="loadRuntimeServerInfo({ includeConfigs: true })"
            @copied="handleServerInfoCopied"
          />

          <div class="p-3 rounded-3 bg-body-tertiary border text-secondary small mb-3">
            <div class="row g-2">
              <!-- <div class="col-6"><strong>Application:</strong> Switch Fiber Management Platform</div> -->
              <!-- Gene - Nov, 26, 2026: Render dynamic brand name in System Info -->
              <div class="col-6"><strong>Application:</strong> {{ appConfigStore.brandName }} Management Platform</div>
              <!-- <div class="col-6"><strong>Version:</strong> v1.2.0-production</div> -->
              <!-- Gene - Dec, 2, 2026: Render live injected release version, build/commit, and build timestamp -->
              <div class="col-6"><strong>Version:</strong> <span class="font-monospace text-body">{{ appVersionInfo.fullDisplayVersion }}</span></div>
              <div class="col-6"><strong>Build / Commit:</strong> <span class="font-monospace">{{ appVersionInfo.buildBadge || 'Local dev build' }}</span></div>
              <div class="col-6"><strong>Built At:</strong> <span>{{ appVersionInfo.buildTimeFormatted || 'Development' }}</span></div>
            </div>
          </div>

          <!-- HarmonyITC Engineering & Trademark Card -->
          <div class="card border border-primary border-opacity-25 rounded-4 shadow-sm bg-body overflow-hidden">
            <div class="p-3 bg-primary bg-opacity-10 border-bottom border-primary border-opacity-15 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div class="d-flex align-items-center gap-2">
                <!--
                <span class="badge bg-primary text-white rounded-pill px-2.5 py-1" style="font-size: 0.72rem; letter-spacing: 0.5px;">
                  <i class="pi pi-bolt me-1"></i>HarmonyITC
                </span>
                -->
                <!-- Gene - Dec, 11, 2026: link HarmonyITC badge to harmonyitc.dev -->
                <a
                  href="https://harmonyitc.dev/"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="badge bg-primary text-white rounded-pill px-2.5 py-1 text-decoration-none d-inline-flex align-items-center gap-1 harmony-badge-link"
                  style="font-size: 0.72rem; letter-spacing: 0.5px;"
                  title="Visit HarmonyITC (https://harmonyitc.dev/)"
                >
                  <i class="pi pi-bolt" aria-hidden="true"></i>
                  <span>HarmonyITC</span>
                  <i class="pi pi-external-link" style="font-size: 0.62rem;" aria-hidden="true"></i>
                </a>
                <span class="fw-bold text-body small">Engineered with Harmony</span>
              </div>
              <span class="badge bg-body text-secondary border border-secondary border-opacity-25 rounded-pill px-2.5 py-1 font-monospace" style="font-size: 0.68rem;">
                Official Architecture &amp; Engineering
              </span>
            </div>

            <div class="p-3 p-md-4">
              <!-- Team Members Grid -->
              <div class="row g-3">
                <!-- Paulo (Green) -->
                <div class="col-12 col-md-4">
                  <div class="p-3 rounded-3 bg-body-tertiary border border-opacity-50 h-100 d-flex flex-column" style="border-left: 3.5px solid #198754 !important;">
                    <div class="d-flex align-items-center gap-2.5 mb-2">
                      <div class="rounded-circle d-flex align-items-center justify-content-center fw-bold flex-shrink-0" style="width: 34px; height: 34px; font-size: 0.85rem; background-color: rgba(25, 135, 84, 0.15) !important; color: #198754 !important; border: 1px solid rgba(25, 135, 84, 0.3) !important;">
                        P
                      </div>
                      <div>
                        <div class="d-flex align-items-center gap-1.5">
                          <span class="fw-bold text-body" style="font-size: 0.88rem;">Paulo</span>
                          <span class="badge rounded-pill px-2 py-0.5" style="font-size: 0.65rem; background-color: rgba(25, 135, 84, 0.15) !important; color: #198754 !important; border: 1px solid rgba(25, 135, 84, 0.25) !important;">Backend</span>
                        </div>
                        <div class="text-secondary" style="font-size: 0.75rem;">Backend & API Architecture</div>
                      </div>
                    </div>
                    <p class="small text-muted mb-0 mt-auto fst-italic" style="font-size: 0.75rem; line-height: 1.4;">
                      "Keeping endpoints robust, data models tight, and servers running with zero packet loss."
                    </p>
                  </div>
                </div>

                <!-- Gene (Blue) -->
                <div class="col-12 col-md-4">
                  <div class="p-3 rounded-3 bg-body-tertiary border border-opacity-50 h-100 d-flex flex-column" style="border-left: 3.5px solid #0d6efd !important;">
                    <div class="d-flex align-items-center gap-2.5 mb-2">
                      <div class="rounded-circle d-flex align-items-center justify-content-center fw-bold flex-shrink-0" style="width: 34px; height: 34px; font-size: 0.85rem; background-color: rgba(13, 110, 253, 0.15) !important; color: #0d6efd !important; border: 1px solid rgba(13, 110, 253, 0.3) !important;">
                        G
                      </div>
                      <div>
                        <div class="d-flex align-items-center gap-1.5">
                          <!-- <span class="fw-bold text-body" style="font-size: 0.88rem;">Gene</span> -->
                          <!-- Gene - Dec, 11, 2026: link Gene credit to genexis.dev -->
                          <a
                            href="https://genexis.dev/"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="fw-bold text-body text-decoration-none d-inline-flex align-items-center gap-1 harmony-credit-link"
                            style="font-size: 0.88rem;"
                            title="Visit Gene's website (https://genexis.dev/)"
                          >
                            <span>Gene</span>
                            <i class="pi pi-external-link text-secondary" style="font-size: 0.64rem;" aria-hidden="true"></i>
                          </a>
                          <span class="badge rounded-pill px-2 py-0.5" style="font-size: 0.65rem; background-color: rgba(13, 110, 253, 0.15) !important; color: #0d6efd !important; border: 1px solid rgba(13, 110, 253, 0.25) !important;">Frontend</span>
                        </div>
                        <div class="text-secondary" style="font-size: 0.75rem;">Frontend Craftsmanship & UI</div>
                      </div>
                    </div>
                    <p class="small text-muted mb-0 mt-auto fst-italic" style="font-size: 0.75rem; line-height: 1.4;">
                      "Splicing reactive pixels with purpose, intuitive flows, and sub-second feedback."
                    </p>
                    <div class="mt-2 pt-2 border-top border-opacity-50">
                      <a
                        href="https://genexis.dev/"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-secondary text-decoration-none d-inline-flex align-items-center gap-1 font-monospace harmony-credit-link"
                        style="font-size: 0.7rem;"
                        title="Visit Gene's website (https://genexis.dev/)"
                      >
                        <i class="pi pi-globe" style="font-size: 0.68rem;" aria-hidden="true"></i>
                        <span>genexis.dev</span>
                        <i class="pi pi-external-link" style="font-size: 0.6rem;" aria-hidden="true"></i>
                      </a>
                    </div>
                  </div>
                </div>

                <!-- Bry (Yellow) -->
                <div class="col-12 col-md-4">
                  <div class="p-3 rounded-3 bg-body-tertiary border border-opacity-50 h-100 d-flex flex-column" style="border-left: 3.5px solid #ffc107 !important;">
                    <div class="d-flex align-items-center gap-2.5 mb-2">
                      <div class="rounded-circle d-flex align-items-center justify-content-center fw-bold flex-shrink-0" style="width: 34px; height: 34px; font-size: 0.85rem; background-color: rgba(245, 158, 11, 0.18) !important; color: #d97706 !important; border: 1px solid rgba(245, 158, 11, 0.35) !important;">
                        B
                      </div>
                      <div>
                        <div class="d-flex align-items-center gap-1.5 flex-wrap">
                          <!-- <span class="fw-bold text-body" style="font-size: 0.88rem;">Bry</span> -->
                          <!-- Gene - Dec, 11, 2026: link Bry credit to bimwebsite.vercel.app -->
                          <a
                            href="https://bimwebsite.vercel.app/"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="fw-bold text-body text-decoration-none d-inline-flex align-items-center gap-1 harmony-credit-link"
                            style="font-size: 0.88rem;"
                            title="Visit Bry's website (https://bimwebsite.vercel.app/)"
                          >
                            <span>Bry</span>
                            <i class="pi pi-external-link text-secondary" style="font-size: 0.64rem;" aria-hidden="true"></i>
                          </a>
                          <span class="badge rounded-pill px-2 py-0.5 text-wrap text-start" style="font-size: 0.65rem; background-color: rgba(245, 158, 11, 0.18) !important; color: #d97706 !important; border: 1px solid rgba(245, 158, 11, 0.3) !important;">UX / Polish, Documentation</span>
                        </div>
                        <div class="text-secondary" style="font-size: 0.75rem;">Systems Polish, User Experience & Documentation</div>
                      </div>
                    </div>
                    <p class="small text-muted mb-0 mt-auto fst-italic" style="font-size: 0.75rem; line-height: 1.4;">
                      "Polishing every edge and ergonomic detail so the experience feels smooth as glass."
                    </p>
                    <div class="mt-2 pt-2 border-top border-opacity-50">
                      <a
                        href="https://bimwebsite.vercel.app/"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-secondary text-decoration-none d-inline-flex align-items-center gap-1 font-monospace harmony-credit-link"
                        style="font-size: 0.7rem;"
                        title="Visit Bry's website (https://bimwebsite.vercel.app/)"
                      >
                        <i class="pi pi-globe" style="font-size: 0.68rem;" aria-hidden="true"></i>
                        <span>bimwebsite.vercel.app</span>
                        <i class="pi pi-external-link" style="font-size: 0.6rem;" aria-hidden="true"></i>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Motto Banner -->
              <div class="mt-3 pt-3 border-top d-flex align-items-center justify-content-between flex-wrap gap-2 text-secondary" style="font-size: 0.78rem;">
                <div class="d-flex align-items-center gap-2">
                  <i class="pi pi-bolt text-primary"></i>
                  <!-- <span>Custom-crafted exclusively for <strong class="text-danger">SwitchFiber</strong> by <strong>HarmonyITC</strong>.</span> -->
                  <!-- Gene - Dec, 11, 2026: link HarmonyITC and member names in motto footer -->
                  <span>Custom-crafted exclusively for <strong class="text-danger">SwitchFiber</strong> by <a href="https://harmonyitc.dev/" target="_blank" rel="noopener noreferrer" class="fw-bold text-body text-decoration-none harmony-credit-link" title="Visit HarmonyITC (https://harmonyitc.dev/)">HarmonyITC</a>.</span>
                </div>
                <!--
                <span class="badge bg-body-secondary text-secondary border border-secondary border-opacity-25 rounded-pill px-2.5 py-1 font-monospace" style="font-size: 0.68rem;">
                  © 2026 HarmonyITC • Paulo &bull; Gene &bull; Bry
                </span>
                -->
                <span class="badge bg-body-secondary text-secondary border border-secondary border-opacity-25 rounded-pill px-2.5 py-1 font-monospace d-inline-flex align-items-center flex-wrap gap-1" style="font-size: 0.68rem;">
                  <span>© 2026</span>
                  <a href="https://harmonyitc.dev/" target="_blank" rel="noopener noreferrer" class="text-secondary text-decoration-none fw-semibold harmony-credit-link" title="Visit HarmonyITC (https://harmonyitc.dev/)">HarmonyITC</a>
                  <span>•</span>
                  <span>Paulo</span>
                  <span>&bull;</span>
                  <a href="https://genexis.dev/" target="_blank" rel="noopener noreferrer" class="text-secondary text-decoration-none fw-semibold harmony-credit-link" title="Visit Gene's website (https://genexis.dev/)">Gene</a>
                  <span>&bull;</span>
                  <a href="https://bimwebsite.vercel.app/" target="_blank" rel="noopener noreferrer" class="text-secondary text-decoration-none fw-semibold harmony-credit-link" title="Visit Bry's website (https://bimwebsite.vercel.app/)">Bry</a>
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 5. Email & Text / SMS Integrations (Super Admin & Admin only) -->
        <div v-else-if="(activeSection === 'integrations' || activeSection === 'sms-settings') && canManageIntegrations">
          <CommunicationSettingsPanel
            :initial-channel="activeSection === 'sms-settings' ? 'sms' : 'email'"
            @update:channel="onCommunicationChannelChange"
          />
        </div>

      </div>
    </div>

    <!-- Gene - Nov, 25, 2026: Create / Edit Application Configuration Dialog (audit fields hidden per project rules) -->
    <Dialog
      v-model:visible="showConfigDialog"
      modal
      :header="isEditingConfig ? 'Edit Application Configuration' : 'Add Application Configuration'"
      class="sfa-tracker-app-config-dialog"
      :style="{ width: '92vw', maxWidth: '560px' }"
    >
      <div class="d-flex flex-column gap-3 pt-1">
        <div v-if="!isEditingConfig">
          <label class="form-label small fw-semibold text-secondary">Preset Template (Optional)</label>
          <Select
            v-model="selectedPresetOption"
            :options="APPLICATION_CONFIG_PRESETS"
            optionLabel="label"
            placeholder="Choose a built-in setting preset..."
            showClear
            class="w-100"
            @update:modelValue="applyPresetToConfigForm"
          />
        </div>

        <div>
          <!--
          <label class="form-label small fw-semibold text-secondary">
            Setting Name / Key <span class="text-danger">*</span>
          </label>
          <InputText
            v-model="configForm.name"
            placeholder="e.g. THEME_PRIMARY_COLOR"
            class="w-100 p-inputtext-sm font-monospace"
          />
          -->
          <!-- Gene - Nov, 26, 2026: Guide users toward short Setting Codes (TITLE1, COLOR1, BRAND1) -->
          <label class="form-label small fw-semibold text-secondary">
            Setting Code (name) <span class="text-danger">*</span>
          </label>
          <InputText
            v-model="configForm.name"
            placeholder="e.g. TITLE1, COLOR1, BRAND1"
            class="w-100 p-inputtext-sm font-monospace"
          />
        </div>

        <div>
          <div class="d-flex align-items-center justify-content-between mb-1">
            <label class="form-label small fw-semibold text-secondary mb-0">
              Value <span class="text-danger">*</span>
            </label>
            <button
              type="button"
              class="btn btn-link btn-sm p-0 text-decoration-none small"
              @click="forceColorPicker = !forceColorPicker"
            >
              <i class="pi pi-palette me-1"></i>{{ isColorConfigForm ? 'Hide Color Picker' : 'Use Color Picker' }}
            </button>
          </div>
          <div class="d-flex align-items-center gap-2">
            <input
              v-if="isColorConfigForm"
              type="color"
              :value="configColorPickerValue"
              @input="(e) => { configForm.value = e.target.value }"
              class="form-control form-control-color p-1 rounded-3 border bg-body config-color-input flex-shrink-0"
              title="Pick color value"
            />
            <InputText
              v-model="configForm.value"
              placeholder="e.g. #e74c5a or SwitchFiber - Admin"
              class="w-100 p-inputtext-sm font-monospace"
            />
          </div>
          <div v-if="isModeConfigForm" class="d-flex align-items-center gap-2 mt-2">
            <button
              type="button"
              class="btn btn-sm rounded-pill px-3"
              :class="String(configForm.value).toLowerCase() === 'light' ? 'btn-primary' : 'btn-outline-secondary'"
              @click="configForm.value = 'light'"
            >
              <i class="pi pi-sun me-1"></i> Light
            </button>
            <button
              type="button"
              class="btn btn-sm rounded-pill px-3"
              :class="String(configForm.value).toLowerCase() === 'dark' ? 'btn-primary' : 'btn-outline-secondary'"
              @click="configForm.value = 'dark'"
            >
              <i class="pi pi-moon me-1"></i> Dark
            </button>
          </div>
        </div>

        <div>
          <label class="form-label small fw-semibold text-secondary">Description</label>
          <Textarea
            v-model="configForm.description"
            rows="2"
            autoResize
            placeholder="Describe what this configuration controls..."
            class="w-100 p-inputtext-sm"
          />
        </div>

        <div class="d-flex align-items-center justify-content-between p-3 rounded-3 bg-body-tertiary border">
          <div>
            <div class="fw-semibold small text-body">Enabled</div>
            <div class="text-secondary" style="font-size: 0.75rem;">Only enabled configurations take effect at runtime.</div>
          </div>
          <ToggleSwitch v-model="configForm.isEnable" />
        </div>
      </div>

      <template #footer>
        <div class="d-flex justify-content-end gap-2">
          <Button label="Cancel" severity="secondary" outlined size="small" @click="showConfigDialog = false" :disabled="isSavingAppConfig" />
          <Button
            :label="isEditingConfig ? 'Update Setting' : 'Create Setting'"
            icon="pi pi-check"
            size="small"
            :loading="isSavingAppConfig"
            @click="submitConfigForm"
          />
        </div>
      </template>
    </Dialog>

    <!-- Gene - Nov, 25, 2026: View Details Application Configuration Dialog with read-only System Audit & Timestamp Details -->
    <Dialog
      v-model:visible="showViewConfigDialog"
      modal
      header="Application Configuration Details"
      class="sfa-tracker-app-config-view-dialog"
      :style="{ width: '92vw', maxWidth: '560px' }"
    >
      <div v-if="viewingConfig" class="d-flex flex-column gap-3 pt-1">
        <div class="row g-3">
          <div class="col-12 col-sm-6">
            <!-- <label class="form-label small fw-semibold text-secondary">Setting Name</label> -->
            <label class="form-label small fw-semibold text-secondary">Setting Code (name)</label>
            <InputText :modelValue="viewingConfig.name || ''" readonly disabled class="w-100 p-inputtext-sm font-monospace" />
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label small fw-semibold text-secondary">Status</label>
            <InputText :modelValue="viewingConfig.isEnable ? 'Enabled' : 'Disabled'" readonly disabled class="w-100 p-inputtext-sm" />
          </div>
          <div class="col-12">
            <label class="form-label small fw-semibold text-secondary">Value</label>
            <div class="d-flex align-items-center gap-2">
              <span
                v-if="isHexValue(viewingConfig.value)"
                class="rounded-2 border flex-shrink-0"
                :style="{ width: '32px', height: '32px', backgroundColor: viewingConfig.value }"
              ></span>
              <InputText :modelValue="viewingConfig.value || ''" readonly disabled class="w-100 p-inputtext-sm font-monospace" />
            </div>
          </div>
          <div class="col-12">
            <label class="form-label small fw-semibold text-secondary">Description</label>
            <Textarea :modelValue="viewingConfig.description || ''" rows="2" readonly disabled class="w-100 p-inputtext-sm" />
          </div>
        </div>

        <div class="pt-3 mt-1 border-top">
          <div class="small fw-bold text-secondary text-uppercase mb-2" style="font-size: 0.72rem; letter-spacing: 0.5px;">
            System Audit &amp; Timestamp Details
          </div>
          <div class="row g-3">
            <div class="col-12 col-sm-4">
              <label class="form-label small text-secondary">ID</label>
              <InputText :modelValue="String(viewingConfig.id ?? '—')" readonly disabled class="w-100 p-inputtext-sm font-monospace" />
            </div>
            <div class="col-12 col-sm-4">
              <label class="form-label small text-secondary">Code</label>
              <InputText :modelValue="viewingConfig.code || '—'" readonly disabled class="w-100 p-inputtext-sm font-monospace" />
            </div>
            <div class="col-12 col-sm-4">
              <label class="form-label small text-secondary">Created Date</label>
              <InputText :modelValue="formatAuditDate(viewingConfig.createdDate)" readonly disabled class="w-100 p-inputtext-sm" />
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <Button label="Close" severity="secondary" outlined size="small" @click="showViewConfigDialog = false" />
      </template>
    </Dialog>

    <!-- Gene - Nov, 25, 2026: Delete Confirmation Dialog using record code -->
    <Dialog
      v-model:visible="showDeleteConfigDialog"
      modal
      header="Delete Application Configuration"
      class="sfa-tracker-app-config-delete-dialog"
      :style="{ width: '92vw', maxWidth: '440px' }"
    >
      <div class="d-flex align-items-start gap-3 pt-1">
        <div class="p-2.5 bg-danger bg-opacity-10 text-danger rounded-circle flex-shrink-0">
          <i class="pi pi-exclamation-triangle fs-5"></i>
        </div>
        <div>
          <p class="small text-body mb-1">
            Are you sure you want to delete <strong>{{ deletingConfig?.name }}</strong>?
          </p>
          <p class="small text-secondary mb-0">
            Code: <code>{{ deletingConfig?.code }}</code>. Removing this setting reverts dependent behavior to application defaults.
          </p>
        </div>
      </div>

      <template #footer>
        <div class="d-flex justify-content-end gap-2">
          <Button label="Cancel" severity="secondary" outlined size="small" @click="showDeleteConfigDialog = false" :disabled="isSavingAppConfig" />
          <Button
            label="Delete"
            icon="pi pi-trash"
            severity="danger"
            size="small"
            :loading="isSavingAppConfig"
            @click="confirmDeleteConfig"
          />
        </div>
      </template>
    </Dialog>
  </template>
</div>
</template>

<script setup>
/*
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useAuthStore } from '../stores/auth'
import { useTheme } from '../composables/useTheme'
import { usePermissions } from '../composables/usePermissions'
import apiClient from '../services/api'
import { useToast } from 'primevue/usetoast'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'

const authStore = useAuthStore()
const { isDark, toggleTheme } = useTheme()
const { canAccessTheme, canAccessSettings, isSuperAdmin, isApiDown, apiErrorDetails, retryConnection } = usePermissions()
const toast = useToast()
*/
// Gene - Nov, 25, 2026: Added ApplicationConfiguration store, theme customizer controls, and PrimeVue CRUD dialogs
// import { ref, computed, onMounted, watch, nextTick } from 'vue'
// Gene - Dec, 11, 2026: add onUnmounted and developer server/DB diagnostic imports
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useAppConfigStore } from '../stores/appConfig'
import { useTheme } from '../composables/useTheme'
import { usePermissions } from '../composables/usePermissions'
import apiClient from '../services/api'
import { UserService } from '../services/users'
import DeveloperServerInfoCard from '../components/DeveloperServerInfoCard.vue'
// Gene - Dec, 11, 2026: card and composable for admin Live/Staging quick switch
import EnvironmentQuickSwitchCard from '../components/EnvironmentQuickSwitchCard.vue'
import MenuSettingsPanel from '../components/MenuSettingsPanel.vue'
import CommunicationSettingsPanel from '../components/CommunicationSettingsPanel.vue'
import { useEnvironmentSwitch } from '../composables/useEnvironmentSwitch'
import {
  fetchRuntimeServerInfo,
  getCurrentClientServerEnv,
  getObservedApiMeta,
  onObservedApiMetaChange,
  resolveServerDatabaseInfo
} from '../utils/serverDatabaseInfo'
/*
import {
  APPLICATION_CONFIG_PRESETS,
  isValidHexColor,
  normalizeHexColor,
  normalizeConfigKey
} from '../services/applicationConfiguration'
*/
// Gene - Nov, 26, 2026: Import findPresetByCode for short Setting Code and alias matching
import {
  APPLICATION_CONFIG_PRESETS,
  findPresetByCode,
  isValidHexColor,
  normalizeHexColor,
  normalizeConfigKey
} from '../services/applicationConfiguration'
import { useToast } from 'primevue/usetoast'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import Select from 'primevue/select'
// Gene - Dec, 2, 2026: Import release version helper for Settings header & API System Info display
import { getAppVersionInfo } from '../utils/appVersion'
// Gene - Dec, 19, 2026: shared Home mobile app QR preference helpers
import { readShowMobileAppsPref, writeShowMobileAppsPref } from '../utils/mobileAppLinks.js'

const authStore = useAuthStore()
const appConfigStore = useAppConfigStore()
const appVersionInfo = computed(() => getAppVersionInfo())
// Gene - Dec, 19, 2026: toggle state for showing or hiding the compact mobile app QR widget on Home
const showHomeMobileApps = ref(readShowMobileAppsPref())
const {
  isDark,
  toggleTheme,
  activePrimaryHex,
  activePalette,
  semanticColorOverrides,
  setColorTheme,
  resetThemeColors,
  THEME_PALETTES,
  MASTER_THEME_COLOR
} = useTheme()
// const { canAccessTheme, canAccessSettings, isSuperAdmin, isApiDown, apiErrorDetails, retryConnection } = usePermissions()
// Gene - Dec, 11, 2026: include canSwitchEnvironment for admin quick-switch controls
const { canAccessTheme, canAccessSettings, isSuperAdmin, canManageIntegrations, canSwitchEnvironment, isApiDown, apiErrorDetails, retryConnection } = usePermissions()
const toast = useToast()

const handleToggleHomeMobileApps = (nextVal) => {
  showHomeMobileApps.value = writeShowMobileAppsPref(nextVal)
  toast.add({
    severity: 'info',
    summary: 'Home Banner Updated',
    detail: showHomeMobileApps.value
      ? 'Mobile app QR links are now shown in the Welcome banner on Home.'
      : 'Mobile app QR links are now hidden on Home.',
    life: 2500
  })
}

const isRetrying = ref(false)

const handleRetryConnection = async () => {
  isRetrying.value = true
  try {
    await retryConnection()
    if (!isApiDown.value) {
      toast.add({
        severity: 'success',
        summary: 'API Connected',
        detail: 'API connection restored! All menus and modules are now accessible.',
        life: 5000
      })
    } else {
      toast.add({
        severity: 'error',
        summary: 'Connection Failed',
        detail: apiErrorDetails.value?.message || 'API server is still unreachable.',
        life: 4500
      })
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Connection Error',
      detail: err.message || 'Could not connect to API server.',
      life: 4500
    })
  } finally {
    isRetrying.value = false
  }
}

const route = useRoute()
const resolveRequestedSettingsSection = (query) => {
  if (!canManageIntegrations.value) return null
  const sec = String(query?.section || '').trim().toLowerCase()
  const ch = String(query?.channel || '').trim().toLowerCase()
  if (sec === 'sms' || sec === 'sms-settings' || (sec === 'integrations' && ch === 'sms')) {
    return 'sms-settings'
  }
  if (sec === 'integrations' || sec === 'email' || sec === 'email-settings') {
    return 'integrations'
  }
  return null
}

const initialRequestedSection = resolveRequestedSettingsSection(route.query)
const activeSection = ref(initialRequestedSection || (canAccessTheme.value ? 'theme' : (isApiDown.value ? 'system' : 'profile')))

const onCommunicationChannelChange = (channel) => {
  if (!canManageIntegrations.value) return
  activeSection.value = channel === 'sms' ? 'sms-settings' : 'integrations'
}

watch(canAccessTheme, (allowed) => {
  if (!allowed && activeSection.value === 'theme') {
    activeSection.value = isApiDown.value ? 'system' : 'profile'
  }
})
watch(canManageIntegrations, (allowed) => {
  if (!allowed && (activeSection.value === 'integrations' || activeSection.value === 'sms-settings')) {
    activeSection.value = canAccessTheme.value ? 'theme' : (isApiDown.value ? 'system' : 'profile')
    return
  }
  const requested = resolveRequestedSettingsSection(route.query)
  if (requested) {
    activeSection.value = requested
  }
})
watch(
  () => route.query,
  (nextQuery) => {
    const requested = resolveRequestedSettingsSection(nextQuery)
    if (requested) {
      activeSection.value = requested
    }
  }
)
const user = computed(() => authStore.user)

// const apiUrl = ref(import.meta.env.VITE_API_URL || 'https://103.249.198.50:8090')
// Gene - Oct 5, 2026: Updated fallback API URL to https://admin.switchfiber.ph
// const apiUrl = ref(import.meta.env.VITE_API_URL || 'https://admin.switchfiber.ph')
// Gene - Dec, 7, 2026: default displayed API URL to api.switchfiber.ph
// const apiUrl = ref(import.meta.env.VITE_API_URL || 'https://api.switchfiber.ph')
// Gene - Dec, 11, 2026: resolve runtime server and database target for Super Admin diagnostics
const runtimeServerInfo = ref(null)
const isRefreshingServerInfo = ref(false)
const observedApiTick = ref(0)
const { envSwitch, showEnvQuickSwitch, switchTargets } = useEnvironmentSwitch({ runtimeInfo: runtimeServerInfo })

const loadRuntimeServerInfo = async ({ includeConfigs = false } = {}) => {
  if (!isSuperAdmin.value) return
  isRefreshingServerInfo.value = true
  try {
    runtimeServerInfo.value = await fetchRuntimeServerInfo()
    if (includeConfigs && !isApiDown.value) {
      await appConfigStore.loadConfigs({ force: true })
    }
  } finally {
    isRefreshingServerInfo.value = false
  }
}

watch(
  isSuperAdmin,
  (allowed) => {
    if (allowed) {
      loadRuntimeServerInfo()
    } else {
      runtimeServerInfo.value = null
    }
  },
  { immediate: true }
)

const serverDbInfo = computed(() => {
  void observedApiTick.value
  return resolveServerDatabaseInfo({
    runtimeInfo: runtimeServerInfo.value,
    observedHeaders: getObservedApiMeta(),
    appConfigs: appConfigStore.configs,
    ...getCurrentClientServerEnv(),
    clientBaseUrl: apiClient.defaults.baseURL
  })
})

const apiUrl = computed(() => serverDbInfo.value.apiServerUrl || 'https://api.switchfiber.ph')

const serverBadgeClass = computed(() => {
  const sev = serverDbInfo.value?.badgeSeverity
  if (sev === 'danger') {
    return 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'
  }
  if (sev === 'warning') {
    return 'bg-warning bg-opacity-10 text-warning-emphasis border-warning border-opacity-25'
  }
  return 'bg-info bg-opacity-10 text-info-emphasis border-info border-opacity-25'
})

const openSystemServerInfo = () => {
  activeSection.value = 'system'
}

const handleServerInfoCopied = ({ label, value }) => {
  toast.add({
    severity: 'info',
    summary: 'Copied to Clipboard',
    detail: `${label} (${value}) copied!`,
    life: 2500
  })
}

const isSavingProfile = ref(false)
const isUpdatingPassword = ref(false)
const profileMsg = ref({ text: '', isError: false })
const securityMsg = ref({ text: '', isError: false })

const copiedHex = ref('')
const copyHex = (hex) => {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(hex)
    copiedHex.value = hex
    toast.add({ severity: 'info', summary: 'Copied to Clipboard', detail: `${hex} copied!`, life: 2500 })
    setTimeout(() => {
      if (copiedHex.value === hex) copiedHex.value = ''
    }, 2000)
  }
}

// 1. Primary & Brand Colors
const primaryColors = ref([
  { name: 'Primary Rose Red', hex: '#E74C5A', token: '--bs-primary', usage: 'Primary buttons, active tabs, brand icons' },
  { name: 'Primary Dark (Hover)', hex: '#D63A48', token: '--bs-primary-hover', usage: 'Button hover and focused interactive states' },
  { name: 'Primary Active (Deep)', hex: '#C02E3C', token: '--bs-primary-active', usage: 'Button pressed states & deep highlights' },
  { name: 'Primary Subtle Tint', hex: '#FEF2F3', token: '--bs-primary-bg-subtle', usage: 'Subtle badge bg, paginator hover, soft pills' },
  { name: 'Primary Border Subtle', hex: '#FDCFD3', token: '--bs-primary-border-subtle', usage: 'Active tab borders & delicate card outlines' },
  { name: 'Primary White Contrast', hex: '#FFFFFF', token: '--p-primary-contrast-color', usage: 'Text on primary buttons & highlighted rows' }
])

// 2. Table & Interaction Highlights
const tableHighlightColors = ref([
  { name: 'Selected Row Highlight', hex: '#E74C5A', token: '--theme-row-highlight', usage: 'Active selected row with pure white text and buttons' },
  { name: 'Row Hover Solid', hex: '#FDF2F4', token: '--theme-row-hover-solid', usage: 'Solid background on hovered table rows' },
  { name: 'Row Hover Translucent', hex: 'rgba(231, 76, 90, 0.06)', previewColor: '#FDF2F4', token: '--theme-row-hover', usage: 'Subtle translucent table row hover layer' },
  { name: 'Paginator Active Page', hex: '#E74C5A', token: '.p-paginator-page-selected', usage: 'Current active page number pill in table paginator' },
  { name: 'Paginator Hover / Light Red', hex: '#FEF2F3', previewColor: '#FEF2F3', token: '.p-paginator-page:hover', usage: 'Hover state for pagination navigation buttons' },
  { name: 'Date Filter Active Preset', hex: '#E74C5A', token: '--theme-chip-active-bg', usage: 'Active state on Today, This Week, This Month buttons' },
  { name: 'Date Filter Hover Preset', hex: '#FEF2F3', previewColor: '#FEF2F3', token: '--theme-chip-hover-bg', usage: 'Soft hover on Today, This Week, This Month buttons' }
])

// 3. Status & Semantic Colors
const statusColors = ref([
  { name: 'Success / Green', hex: '#10B981', token: '--bs-success', usage: 'Active status, online status, systems operational' },
  { name: 'Warning / Amber', hex: '#F59E0B', token: '--bs-warning', usage: 'Pending status, caution alerts, theme switcher sun' },
  { name: 'Danger / Red', hex: '#EF4444', token: '--bs-danger', usage: 'Delete actions, error banners, system degraded' },
  { name: 'Info / Sky Blue', hex: '#0EA5E9', token: '--bs-info', usage: 'Informational badges, helper tips, filter summary' }
])

// 4. Surface & Neutral Canvas
const surfaceColors = ref([
  { name: 'Light App Body Canvas', hex: '#F8F9FA', token: '--bs-body-bg (Light)', usage: 'Default page background in light theme' },
  { name: 'Light Card & Modals', hex: '#FFFFFF', token: '--bs-card-bg (Light)', usage: 'Data table containers, cards, dialogs' },
  { name: 'Dark App Body Canvas', hex: '#212529', token: '--bs-body-bg (Dark)', usage: 'Main background canvas in dark theme' },
  { name: 'Dark Surface Card', hex: '#2B3035', token: '--bs-card-bg (Dark)', usage: 'Elevated cards & data tables in dark theme' },
  { name: 'Theme Tooltip Slate', hex: '#1E2227', token: '--theme-tooltip-bg', usage: 'Floating tooltips with theme border, omnibox footer hints' }
])

// Each reference card reads its swatch and hex from the resolved CSS custom
// property rather than the literal above, so this page documents what the app is
// actually rendering. The literals stay as the fallback for entries whose token is
// a selector (e.g. .p-paginator-page-selected) rather than a variable.
const resolvedTokens = ref({})

const refreshResolvedTokens = () => {
  if (typeof document === 'undefined') return
  const styles = getComputedStyle(document.documentElement)
  const out = {}
  const all = [
    ...primaryColors.value,
    ...tableHighlightColors.value,
    ...statusColors.value,
    ...surfaceColors.value
  ]
  all.forEach(c => {
    if (!c.token || !c.token.startsWith('--')) return
    const value = styles.getPropertyValue(c.token).trim()
    if (value) out[c.token] = value
  })
  resolvedTokens.value = out
}

const tokenValue = (c) => (c.token && resolvedTokens.value[c.token]) || ''
const displayHex = (c) => tokenValue(c) || c.hex
const swatchColor = (c) => tokenValue(c) || c.previewColor || c.hex

/*
onMounted(refreshResolvedTokens)
// Surface and tooltip tokens resolve differently per mode.
watch(isDark, () => nextTick(refreshResolvedTokens))
*/
// Gene - Nov, 25, 2026: Refresh resolved CSS token swatches on theme mode, primary hex, or semantic override changes
onMounted(refreshResolvedTokens)
watch([isDark, activePrimaryHex, semanticColorOverrides], () => nextTick(refreshResolvedTokens), { deep: true })

// Gene - Nov, 25, 2026: Brand Theme Color Customizer state and handlers
const customThemeHexInput = ref(activePrimaryHex.value || MASTER_THEME_COLOR)
const isSavingThemeColor = ref(false)

watch(activePrimaryHex, (nextHex) => {
  if (nextHex && normalizeHexColor(customThemeHexInput.value) !== normalizeHexColor(nextHex)) {
    customThemeHexInput.value = nextHex
  }
})

const activeThemeLabel = computed(() => activePalette.value?.name || 'SwitchFiber Warm Rose')
const isCustomThemeHexValid = computed(() => isValidHexColor(customThemeHexInput.value))
const themeColorPickerValue = computed(() =>
  normalizeHexColor(customThemeHexInput.value) || normalizeHexColor(activePrimaryHex.value) || MASTER_THEME_COLOR
)

const isThemePresetSelected = (presetHex) =>
  normalizeHexColor(activePrimaryHex.value) === normalizeHexColor(presetHex)

const selectPresetThemeColor = (hex) => {
  customThemeHexInput.value = hex
  setColorTheme(hex, { persist: true })
}

const onThemeColorPickerInput = (event) => {
  const hex = event?.target?.value
  if (isValidHexColor(hex)) {
    customThemeHexInput.value = hex
    setColorTheme(hex, { persist: true })
  }
}

const onCustomHexTyped = (val) => {
  const normalized = normalizeHexColor(val)
  if (normalized) {
    setColorTheme(normalized, { persist: true })
  }
}

/*
const handleSaveThemePrimaryColor = async () => {
  const hex = normalizeHexColor(customThemeHexInput.value)
  if (!hex) {
    toast.add({ severity: 'warn', summary: 'Invalid HEX Color', detail: 'Enter a valid 6-digit hex color like #e74c5a.', life: 3500 })
    return
  }
  isSavingThemeColor.value = true
  try {
    await appConfigStore.upsertSetting('THEME_PRIMARY_COLOR', {
      value: hex,
      description: 'Primary brand theme color applied across SwitchFiber Admin',
      isEnable: true
    })
    toast.add({ severity: 'success', summary: 'Theme Saved', detail: `Saved primary color ${hex} to Application Configuration.`, life: 3500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Save Failed', detail: err?.message || 'Unable to save theme color.', life: 4500 })
  } finally {
    isSavingThemeColor.value = false
  }
}

const handleResetDefaultThemeColor = async () => {
  customThemeHexInput.value = MASTER_THEME_COLOR
  resetThemeColors({ persist: true })
  if (!isApiDown.value && appConfigStore.findConfig('THEME_PRIMARY_COLOR')) {
    isSavingThemeColor.value = true
    try {
      await appConfigStore.upsertSetting('THEME_PRIMARY_COLOR', {
        value: MASTER_THEME_COLOR,
        description: 'Primary brand theme color applied across SwitchFiber Admin',
        isEnable: true
      })
      toast.add({ severity: 'info', summary: 'Theme Reset', detail: `Restored default color ${MASTER_THEME_COLOR} and updated Application Configuration.`, life: 3500 })
    } catch (err) {
      toast.add({ severity: 'warn', summary: 'Reset Locally', detail: err?.message || 'Theme reset locally; server update failed.', life: 4000 })
    } finally {
      isSavingThemeColor.value = false
    }
  } else {
    toast.add({ severity: 'info', summary: 'Theme Reset', detail: `Restored default color ${MASTER_THEME_COLOR}.`, life: 3000 })
  }
}
*/
// Gene - Nov, 26, 2026: Persist primary brand color under short Setting Code COLOR1 (updating legacy aliases transparently)
const handleSaveThemePrimaryColor = async () => {
  const hex = normalizeHexColor(customThemeHexInput.value)
  if (!hex) {
    toast.add({ severity: 'warn', summary: 'Invalid HEX Color', detail: 'Enter a valid 6-digit hex color like #e74c5a.', life: 3500 })
    return
  }
  isSavingThemeColor.value = true
  try {
    await appConfigStore.upsertSetting('COLOR1', {
      value: hex,
      description: 'Primary brand theme color applied across SwitchFiber Admin',
      isEnable: true
    })
    toast.add({ severity: 'success', summary: 'Theme Saved', detail: `Saved primary color ${hex} (COLOR1) to Application Configuration.`, life: 3500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Save Failed', detail: err?.message || 'Unable to save theme color.', life: 4500 })
  } finally {
    isSavingThemeColor.value = false
  }
}

const handleResetDefaultThemeColor = async () => {
  customThemeHexInput.value = MASTER_THEME_COLOR
  resetThemeColors({ persist: true })
  if (!isApiDown.value && appConfigStore.findConfig('COLOR1')) {
    isSavingThemeColor.value = true
    try {
      await appConfigStore.upsertSetting('COLOR1', {
        value: MASTER_THEME_COLOR,
        description: 'Primary brand theme color applied across SwitchFiber Admin',
        isEnable: true
      })
      toast.add({ severity: 'info', summary: 'Theme Reset', detail: `Restored default color ${MASTER_THEME_COLOR} (COLOR1) and updated Application Configuration.`, life: 3500 })
    } catch (err) {
      toast.add({ severity: 'warn', summary: 'Reset Locally', detail: err?.message || 'Theme reset locally; server update failed.', life: 4000 })
    } finally {
      isSavingThemeColor.value = false
    }
  } else {
    toast.add({ severity: 'info', summary: 'Theme Reset', detail: `Restored default color ${MASTER_THEME_COLOR}.`, life: 3000 })
  }
}

// Gene - Nov, 25, 2026: Application Configuration Manager state, filtering, and CRUD handlers
const appConfigs = computed(() => appConfigStore.configs || [])
const isLoadingAppConfigs = computed(() => appConfigStore.isLoading)
const isSavingAppConfig = computed(() => appConfigStore.isSaving)

const configSearchQuery = ref('')
const configStatusFilter = ref('all')
const configFilterTabs = [
  { key: 'all', label: 'All' },
  { key: 'enabled', label: 'Enabled' },
  { key: 'disabled', label: 'Disabled' },
  { key: 'colors', label: 'Colors' }
]

const isHexValue = (val) => isValidHexColor(val)
/*
const isKnownRuntimePreset = (name) => {
  const key = normalizeConfigKey(name)
  return APPLICATION_CONFIG_PRESETS.some(p => normalizeConfigKey(p.name) === key)
}

const availablePresetsToAdd = computed(() => {
  const existingKeys = new Set(appConfigs.value.map(c => normalizeConfigKey(c?.name)))
  return APPLICATION_CONFIG_PRESETS.filter(p => !existingKeys.has(normalizeConfigKey(p.name)))
})
*/
// Gene - Nov, 26, 2026: Match short Setting Codes and legacy aliases when detecting runtime presets and available presets
const isKnownRuntimePreset = (name) => Boolean(findPresetByCode(name))

const availablePresetsToAdd = computed(() => {
  const existingKeys = new Set()
  for (const row of appConfigs.value) {
    const n = normalizeConfigKey(row?.name)
    const c = normalizeConfigKey(row?.code)
    if (n) existingKeys.add(n)
    if (c) existingKeys.add(c)
  }
  return APPLICATION_CONFIG_PRESETS.filter((preset) => {
    const keys = [preset.name, ...(preset.aliases || [])].map(normalizeConfigKey).filter(Boolean)
    return !keys.some(k => existingKeys.has(k))
  })
})

// Gene - Nov, 26, 2026: Dynamic Website Setup form state, sync watcher, seed defaults & batch save handlers
const siteRowsOptions = ['10', '25', '50', '100']
const isSeedingDefaults = ref(false)
const isSavingSiteSetup = ref(false)
const siteSetupForm = ref({
  TITLE1: appConfigStore.appTitle,
  BRAND1: appConfigStore.brandName,
  SUBTITLE1: appConfigStore.loginSubtitle,
  LANDING1: appConfigStore.landingSubtitle,
  FOOTER1: appConfigStore.footerText,
  LOGO1: appConfigStore.logoPath,
  FAVICON1: appConfigStore.faviconPath,
  ROWS1: String(appConfigStore.defaultTableRows || 50),
  MODE1: appConfigStore.getFirstValue(['MODE1', 'THEME_DEFAULT_MODE', 'DEFAULT_THEME_MODE'], 'light'),
  SUPPORT1: appConfigStore.supportEmail
})

const syncSiteSetupForm = () => {
  siteSetupForm.value = {
    TITLE1: appConfigStore.appTitle,
    BRAND1: appConfigStore.brandName,
    SUBTITLE1: appConfigStore.loginSubtitle,
    LANDING1: appConfigStore.landingSubtitle,
    FOOTER1: appConfigStore.footerText,
    LOGO1: appConfigStore.logoPath,
    FAVICON1: appConfigStore.faviconPath,
    ROWS1: String(appConfigStore.defaultTableRows || 50),
    MODE1: appConfigStore.getFirstValue(['MODE1', 'THEME_DEFAULT_MODE', 'DEFAULT_THEME_MODE'], 'light'),
    SUPPORT1: appConfigStore.supportEmail
  }
}

watch(() => appConfigStore.configs, syncSiteSetupForm, { immediate: true, deep: true })

const handleSeedDefaultConfigs = async () => {
  isSeedingDefaults.value = true
  try {
    const { created, skipped, failed } = await appConfigStore.seedDefaults()
    if (failed.length > 0 && created.length === 0) {
      toast.add({
        severity: 'error',
        summary: 'Seed Failed',
        detail: `Could not create settings (${failed[0]?.error || 'API error'}).`,
        life: 4500
      })
    } else if (created.length === 0) {
      toast.add({
        severity: 'info',
        summary: 'Already Seeded',
        detail: `All ${skipped.length} standard Setting Codes are already configured.`,
        life: 3500
      })
    } else {
      toast.add({
        severity: 'success',
        summary: 'Default Setup Seeded',
        detail: `Created ${created.length} settings (${created.slice(0, 4).join(', ')}${created.length > 4 ? '…' : ''}); skipped ${skipped.length}.`,
        life: 4500
      })
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Seed Failed',
      detail: err?.message || 'Unable to seed default settings.',
      life: 4500
    })
  } finally {
    isSeedingDefaults.value = false
  }
}

const handleSaveSiteSetup = async () => {
  isSavingSiteSetup.value = true
  try {
    const saved = await appConfigStore.saveSiteSetup(siteSetupForm.value)
    toast.add({
      severity: 'success',
      summary: 'Website Setup Saved',
      detail: `Saved ${saved.length} dynamic settings (${saved.join(', ')}).`,
      life: 4000
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Save Failed',
      detail: err?.message || 'Unable to save Dynamic Website Setup.',
      life: 4500
    })
  } finally {
    isSavingSiteSetup.value = false
  }
}

const filteredAppConfigs = computed(() => {
  const q = configSearchQuery.value.trim().toLowerCase()
  return appConfigs.value.filter((item) => {
    if (configStatusFilter.value === 'enabled' && !item.isEnable) return false
    if (configStatusFilter.value === 'disabled' && item.isEnable) return false
    if (configStatusFilter.value === 'colors' && !isValidHexColor(item.value)) return false
    if (!q) return true
    return [item.name, item.code, item.value, item.description].some(
      field => String(field || '').toLowerCase().includes(q)
    )
  })
})

const showConfigDialog = ref(false)
const isEditingConfig = ref(false)
const editingConfigMeta = ref({ id: null, code: '' })
const selectedPresetOption = ref(null)
const forceColorPicker = ref(false)
const configForm = ref({
  name: '',
  value: '',
  description: '',
  isEnable: true
})

const isColorConfigForm = computed(() => {
  if (forceColorPicker.value) return true
  const preset = findPresetByCode(configForm.value.name)
  if (preset?.valueType === 'color') return true
  const nameUpper = String(configForm.value.name || '').toUpperCase()
  return nameUpper.includes('COLOR') || nameUpper.includes('HIGHLIGHT') || isValidHexColor(configForm.value.value)
})

const isModeConfigForm = computed(() => {
  const norm = normalizeConfigKey(configForm.value.name)
  return norm === 'MODE1' || norm.includes('MODE')
})

const configColorPickerValue = computed(() =>
  normalizeHexColor(configForm.value.value) || MASTER_THEME_COLOR
)

const applyPresetToConfigForm = (preset) => {
  if (!preset) return
  configForm.value.name = preset.name
  configForm.value.value = preset.defaultValue
  configForm.value.description = preset.description
  configForm.value.isEnable = true
  forceColorPicker.value = preset.valueType === 'color'
}

// Gene - Dec, 14, 2026: clear app config form state after save
const resetConfigForm = () => {
  isEditingConfig.value = false
  editingConfigMeta.value = { id: null, code: '' }
  selectedPresetOption.value = null
  forceColorPicker.value = false
  configForm.value = {
    name: '',
    value: '',
    description: '',
    isEnable: true
  }
}

const openCreateConfigDialog = (preset = null) => {
  isEditingConfig.value = false
  editingConfigMeta.value = { id: null, code: '' }
  selectedPresetOption.value = preset || null
  forceColorPicker.value = Boolean(preset?.valueType === 'color')
  configForm.value = {
    name: preset?.name || '',
    value: preset?.defaultValue || '',
    description: preset?.description || '',
    isEnable: true
  }
  showConfigDialog.value = true
}

const openEditConfigDialog = (item) => {
  isEditingConfig.value = true
  editingConfigMeta.value = { id: item.id, code: item.code }
  selectedPresetOption.value = null
  forceColorPicker.value = isValidHexColor(item.value)
  configForm.value = {
    name: item.name || '',
    value: item.value || '',
    description: item.description || '',
    isEnable: item.isEnable !== false
  }
  showConfigDialog.value = true
}

const submitConfigForm = async () => {
  const trimmedName = String(configForm.value.name || '').trim()
  const trimmedValue = String(configForm.value.value || '').trim()
  if (!trimmedName || !trimmedValue) {
    toast.add({ severity: 'warn', summary: 'Required Fields', detail: 'Setting Name and Value are required.', life: 3500 })
    return
  }
  try {
    if (isEditingConfig.value) {
      await appConfigStore.updateConfig(editingConfigMeta.value.id, editingConfigMeta.value.code, {
        name: trimmedName,
        accountNo: editingConfigMeta.value.code || trimmedName,
        value: trimmedValue,
        description: configForm.value.description,
        isEnable: configForm.value.isEnable
      })
      toast.add({ severity: 'success', summary: 'Updated', detail: `Updated "${trimmedName}".`, life: 3500 })
    } else {
      await appConfigStore.createConfig({
        name: trimmedName,
        accountNo: trimmedName,
        value: trimmedValue,
        description: configForm.value.description,
        isEnable: configForm.value.isEnable
      })
      toast.add({ severity: 'success', summary: 'Created', detail: `Created "${trimmedName}".`, life: 3500 })
    }
    // showConfigDialog.value = false
    // Gene - Dec, 14, 2026: close dialog and clear config form fields after save
    showConfigDialog.value = false
    resetConfigForm()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Save Failed', detail: err?.message || 'Unable to save configuration.', life: 4500 })
  }
}

const handleToggleConfig = async (item) => {
  try {
    await appConfigStore.toggleConfig(item)
    toast.add({
      severity: 'success',
      summary: item.isEnable ? 'Disabled' : 'Enabled',
      detail: `"${item.name}" is now ${item.isEnable ? 'disabled' : 'enabled'}.`,
      life: 3000
    })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Update Failed', detail: err?.message || 'Could not toggle configuration.', life: 4500 })
  }
}

const showViewConfigDialog = ref(false)
const viewingConfig = ref(null)
const openViewConfigDialog = (item) => {
  viewingConfig.value = item
  showViewConfigDialog.value = true
}

const formatAuditDate = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  return isNaN(d.getTime()) ? String(dateStr) : d.toLocaleString()
}

const showDeleteConfigDialog = ref(false)
const deletingConfig = ref(null)
const openDeleteConfigDialog = (item) => {
  deletingConfig.value = item
  showDeleteConfigDialog.value = true
}

const confirmDeleteConfig = async () => {
  if (!deletingConfig.value?.code) return
  const deletedName = deletingConfig.value.name
  try {
    await appConfigStore.deleteConfig(deletingConfig.value.code)
    showDeleteConfigDialog.value = false
    toast.add({ severity: 'success', summary: 'Deleted', detail: `Deleted "${deletedName}".`, life: 3500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Delete Failed', detail: err?.message || 'Unable to delete configuration.', life: 4500 })
  }
}

const refreshAppConfigs = async () => {
  await appConfigStore.loadConfigs({ force: true })
}

const userDisplayName = computed(() => {
  if (!user.value) return 'Admin User'
  if (user.value.fname || user.value.lname) return `${user.value.fname || ''} ${user.value.lname || ''}`.trim()
  if (user.value.username) return user.value.username
  return user.value.email || 'Admin User'
})

const userInitial = computed(() => {
  return (userDisplayName.value || 'A').charAt(0).toUpperCase()
})

const userRole = computed(() => {
  if (!user.value) return 'Super Admin'
  if (user.value.role) return user.value.role
  if (user.value.accessLevelName) return user.value.accessLevelName
  return isSuperAdmin.value ? 'Super Admin' : 'User'
})

const profileForm = ref({
  username: user.value?.username || '',
  email: user.value?.email || '',
  fname: user.value?.fname || '',
  lname: user.value?.lname || '',
  contactnumber: user.value?.contactnumber || ''
})

const securityForm = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: ''
})

// Load full user record from API on mount to sync profile details
const loadUserProfile = async () => {
  if (!user.value || !user.value.id) return
  try {
    const res = await apiClient.get(`/Users/${user.value.id}`).catch(() => null)
    if (res && (res.id || res.username)) {
      profileForm.value.username = res.username || user.value.username || ''
      profileForm.value.email = res.userEmail || res.email || user.value.email || ''
      profileForm.value.fname = res.fname || res.firstName || user.value.fname || ''
      profileForm.value.lname = res.lname || res.lastName || user.value.lname || ''
      profileForm.value.contactnumber = res.contactnumber || res.contactNumber || user.value.contactnumber || ''
    }
  } catch (err) {
    console.warn('Could not fetch latest user details:', err)
  }
}

/*
onMounted(() => {
  loadUserProfile()
})
*/
// Gene - Nov, 25, 2026: Ensure ApplicationConfiguration records are loaded when entering Settings
/*
onMounted(() => {
  loadUserProfile()
  if (!appConfigStore.isLoaded && !isApiDown.value) {
    appConfigStore.loadConfigs()
  }
})
*/
// Gene - Dec, 11, 2026: subscribe to passive API header updates while Settings is open
let stopObservedMeta = null

onMounted(() => {
  loadUserProfile()
  if (!appConfigStore.isLoaded && !isApiDown.value) {
    appConfigStore.loadConfigs()
  }
  stopObservedMeta = onObservedApiMetaChange(() => {
    observedApiTick.value += 1
  })
})

onUnmounted(() => {
  if (stopObservedMeta) {
    stopObservedMeta()
    stopObservedMeta = null
  }
})

const saveProfile = async () => {
  profileMsg.value = { text: '', isError: false }
  if (!profileForm.value.username.trim() || !profileForm.value.email.trim()) {
    profileMsg.value = { text: 'Username and Email address are required.', isError: true }
    return
  }

  isSavingProfile.value = true
  try {
    const userId = Number(user.value?.id || 1)
    const existingUser = await apiClient.get(`/Users/${userId}`).catch(() => null)

    const updatePayload = {
      ...(existingUser || {}),
      id: userId,
      username: profileForm.value.username.trim(),
      fname: profileForm.value.fname.trim(),
      lname: profileForm.value.lname.trim(),
      name: `${profileForm.value.fname.trim()} ${profileForm.value.lname.trim()}`.trim(),
      userEmail: profileForm.value.email.trim(),
      email: profileForm.value.email.trim(),
      contactNumber: profileForm.value.contactnumber.trim(),
      contactnumber: profileForm.value.contactnumber.trim()
      // modifiedBy: userId // Excluded for backend migration
    }

    delete updatePayload.password
    delete updatePayload.createdBy
    delete updatePayload.created_by
    delete updatePayload.createdDate
    delete updatePayload.createdAt
    delete updatePayload.created_at
    delete updatePayload.modifiedBy
    delete updatePayload.modified_by
    delete updatePayload.modifiedDate
    delete updatePayload.modified_at
    delete updatePayload.lastModified
    delete updatePayload.last_modified
    delete updatePayload.lastModifiedBy
    delete updatePayload.last_modified_by

    await apiClient.put(`/Users/${userId}`, updatePayload).catch(async () => {
      return await apiClient.put('/Users', updatePayload)
    })

    // Update authStore reactivity & storage for instant application UI refresh
    if (authStore.user) {
      authStore.user.username = updatePayload.username
      authStore.user.fname = updatePayload.fname
      authStore.user.lname = updatePayload.lname
      authStore.user.email = updatePayload.email
      authStore.user.contactnumber = updatePayload.contactnumber

      const storage = localStorage.getItem('token') ? localStorage : sessionStorage
      storage.setItem('user', JSON.stringify(authStore.user))
    }

    profileMsg.value = { text: 'Profile information updated successfully!', isError: false }
    toast.add({ severity: 'success', summary: 'Success', detail: 'Profile updated successfully!', life: 4000 })
  } catch (err) {
    console.error('Error saving profile:', err)
    profileMsg.value = { text: err.message || 'Failed to update profile. Please try again.', isError: true }
    toast.add({ severity: 'error', summary: 'Error', detail: err.message || 'Failed to update profile.', life: 4000 })
  } finally {
    isSavingProfile.value = false
  }
}

const updatePassword = async () => {
  securityMsg.value = { text: '', isError: false }

  if (!securityForm.value.currentPassword) {
    securityMsg.value = { text: 'Please enter your current password.', isError: true }
    return
  }
  if (!securityForm.value.newPassword) {
    securityMsg.value = { text: 'Please enter a new password.', isError: true }
    return
  }
  if (securityForm.value.newPassword.length < 6) {
    securityMsg.value = { text: 'New password must be at least 6 characters long.', isError: true }
    return
  }
  if (securityForm.value.newPassword !== securityForm.value.confirmPassword) {
    securityMsg.value = { text: 'New password and confirmation password do not match.', isError: true }
    return
  }

  isUpdatingPassword.value = true
  try {
    const userId = Number(user.value?.id || 1)
    let changedViaEndpoint = false
    try {
      await UserService.changePassword(userId, {
        currentPassword: securityForm.value.currentPassword,
        newPassword: securityForm.value.newPassword
      })
      changedViaEndpoint = true
    } catch (changeErr) {
      const status = changeErr?.response?.status
      if (status !== 404 && status !== 405) {
        const backendMsg =
          changeErr?.response?.data?.message ||
          (typeof changeErr?.response?.data === 'string' ? changeErr.response.data : '') ||
          changeErr?.message ||
          'Failed to update password. Please try again.'
        securityMsg.value = { text: backendMsg, isError: true }
        toast.add({ severity: 'error', summary: 'Error', detail: backendMsg, life: 4000 })
        return
      }
    }

    if (!changedViaEndpoint) {
      const existingUser = await apiClient.get(`/Users/${userId}`).catch(() => null)

      if (existingUser && existingUser.password && String(existingUser.password) !== String(securityForm.value.currentPassword)) {
        securityMsg.value = { text: 'Current password entered is incorrect.', isError: true }
        return
      }

      const passwordPayload = {
        ...(existingUser || {}),
        id: userId,
        password: securityForm.value.newPassword
        // modifiedBy: userId // Excluded for backend migration
      }

      delete passwordPayload.createdBy
      delete passwordPayload.created_by
      delete passwordPayload.createdDate
      delete passwordPayload.createdAt
      delete passwordPayload.created_at
      delete passwordPayload.modifiedBy
      delete passwordPayload.modified_by
      delete passwordPayload.modifiedDate
      delete passwordPayload.modified_at
      delete passwordPayload.lastModified
      delete passwordPayload.last_modified
      delete passwordPayload.lastModifiedBy
      delete passwordPayload.last_modified_by

      await apiClient.put(`/Users/${userId}`, passwordPayload).catch(async () => {
        return await apiClient.put('/Users', passwordPayload)
      })
    }

    securityForm.value.currentPassword = ''
    securityForm.value.newPassword = ''
    securityForm.value.confirmPassword = ''

    securityMsg.value = { text: 'Password updated successfully!', isError: false }
    toast.add({ severity: 'success', summary: 'Password Changed', detail: 'Password updated successfully!', life: 4000 })
  } catch (err) {
    console.error('Error updating password:', err)
    const errMsg =
      err?.response?.data?.message ||
      (typeof err?.response?.data === 'string' ? err.response.data : '') ||
      err?.message ||
      'Failed to update password. Please try again.'
    securityMsg.value = { text: errMsg, isError: true }
    toast.add({ severity: 'error', summary: 'Error', detail: errMsg, life: 4000 })
  } finally {
    isUpdatingPassword.value = false
  }
}
</script>

<style scoped>
.theme-card:hover,
.color-swatch-card:hover,
.theme-preset-pill:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  border-color: var(--bs-primary-border-subtle) !important;
}

/* Gene - Nov, 25, 2026: Sizing for native color picker input inside Theme Customizer and Config Dialog */
.config-color-input {
  width: 44px;
  height: 36px;
  cursor: pointer;
}

/* Long token names used to be clipped mid-word against the card edge. They now
   wrap on their own line, and the usage line reserves two rows so the footers of
   every card in a row line up instead of stepping. */
.min-w-0 {
  min-width: 0;
}

.swatch-name {
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.swatch-usage {
  font-size: 0.75rem;
  line-height: 1.5;
  min-height: 2.25rem;
  overflow-wrap: anywhere;
}

.swatch-token {
  overflow-wrap: anywhere;
  line-height: 1.4;
}

/* The card is a flex column, so pushing the token footer down keeps it pinned to
   the bottom edge regardless of how many lines the usage text takes. */
.color-swatch-card > .border-top {
  margin-top: auto !important;
}

/* Typography specimens.
   These previously nested a second bordered card inside the section card, which
   read as a stray grey panel next to the flat swatch cards above. They now use the
   same single p-4 / rounded-3 / bg-body-tertiary surface as the rest of the page. */
.type-token {
  font-size: 0.72rem;
  color: var(--bs-secondary-color);
  background-color: var(--bs-body-bg);
  border: 1px solid var(--bs-border-color);
  border-radius: var(--radius-sm, 6px);
  padding: 0.3rem 0.6rem;
  white-space: nowrap;
}

/* Laid out as a flex row rather than two inline elements: Vue's template compiler
   condenses whitespace and drops a whitespace-only node entirely when it spans a
   newline, so the space between the label and the stack disappeared. An explicit
   gap cannot be lost to reformatting. */
.type-stack {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.5rem;
  row-gap: 0.15rem;
  font-size: 0.78rem;
  line-height: 1.6;
  color: var(--bs-secondary-color);
  overflow-wrap: anywhere;
}

.type-stack code {
  color: var(--bs-secondary-color);
  min-width: 0;
}

.type-specimen {
  font-size: 0.95rem;
  line-height: 1.7;
  letter-spacing: 0.08em;
  color: var(--bs-secondary-color);
  overflow-wrap: anywhere;
}

/* A two-column grid so every sample starts on the same left edge instead of being
   pushed to a ragged start by an inline badge of varying width. */
.type-weights {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  column-gap: 1.25rem;
  row-gap: 0.85rem;
  align-items: baseline;
}

.type-weights dt {
  font-size: 0.68rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--bs-secondary-color);
  white-space: nowrap;
}

.type-weights dd {
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.65;
  color: var(--bs-body-color);
  overflow-wrap: anywhere;
}

/* Narrow viewports cannot afford the label column, so the label sits above its
   sample rather than squeezing the text into a sliver. */
@media (max-width: 575.98px) {
  .type-weights {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 0.35rem;
  }

  .type-weights dd {
    margin-bottom: 0.75rem;
  }

  .type-weights dd:last-child {
    margin-bottom: 0;
  }
}

.spin-icon {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  100% { transform: rotate(360deg); }
}

/* Gene - Dec, 11, 2026: hover styles for HarmonyITC and team website links */
.harmony-credit-link:hover {
  color: var(--bs-primary) !important;
  text-decoration: underline !important;
}
.harmony-badge-link:hover {
  filter: brightness(0.92);
}
</style>
