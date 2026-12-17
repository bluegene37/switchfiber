<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-gps-tracking-view pb-5">
    <!-- Top Header -->
    <div class="d-flex flex-column flex-xl-row align-items-xl-center justify-content-between gap-3 sfa-tracker-gps-tracking-header">
      <div>
        <div class="d-flex align-items-center gap-2 mb-1 flex-wrap">
          <span
            class="badge rounded-pill px-2.5 py-1 text-xs fw-semibold d-inline-flex align-items-center gap-1.5 border"
            :class="liveSchemaReady
              ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
              : 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'"
          >
            <span
              class="rounded-circle"
              :class="liveSchemaReady ? 'bg-success' : 'bg-warning'"
              style="width: 7px; height: 7px; display: inline-block;"
            ></span>
            <span>{{ liveFeedBadgeText }}</span>
          </span>
          <span v-if="lastUpdatedLabel" class="small text-secondary">
            Updated {{ lastUpdatedLabel }}
          </span>
        </div>
        <h1 class="fs-3 fw-bold text-body mb-0">GPS Tracking</h1>
        <p class="small text-secondary mt-1 mb-0">
          Live field technician fleet map, route replay with stop detection, and remote mobile GPS policy.
        </p>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="GPS Tracking mode">
          <button
            type="button"
            class="btn d-inline-flex align-items-center gap-1.5"
            :class="activeMode === 'live' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="switchMode('live')"
          >
            <i class="pi pi-map-marker" aria-hidden="true"></i>
            <span>Live Fleet</span>
          </button>
          <button
            type="button"
            class="btn d-inline-flex align-items-center gap-1.5"
            :class="activeMode === 'replay' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="switchMode('replay')"
          >
            <i class="pi pi-history" aria-hidden="true"></i>
            <span>Route Replay</span>
          </button>
        </div>

        <Select
          v-if="activeMode === 'live'"
          v-model="autoRefreshSeconds"
          :options="autoRefreshOptions"
          option-label="label"
          option-value="value"
          class="p-inputtext-sm"
          style="min-width: 125px;"
          aria-label="Live map auto refresh interval"
        />

        <Button
          type="button"
          icon="pi pi-sliders-h"
          label="Tracking Policy"
          severity="secondary"
          outlined
          size="small"
          @click="openPolicyDialog"
        />

        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="activeMode === 'live' ? loadingLive : loadingReplay"
          v-tooltip.top="activeMode === 'live' ? 'Refresh live locations' : 'Reload route'"
          aria-label="Refresh GPS data"
          @click="activeMode === 'live' ? loadLiveData({ fitBounds: false }) : loadReplayRoute()"
        />
      </div>
    </div>

    <!-- Schema Missing Alert -->
    <div
      v-if="!liveSchemaReady && !loadingLive"
      class="alert alert-warning py-2 px-3 mb-0 small d-flex align-items-start gap-2 rounded-3"
      role="alert"
    >
      <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
      <span>
        GPS tables are not initialized on this database yet. Apply <code>D:\Switch\SwitchReadApi\Sql\012_gps_tracking.sql</code> to enable live technician telemetry.
      </span>
    </div>

    <div v-if="liveError" class="alert alert-danger py-2 px-3 mb-0 small rounded-3" role="alert">
      {{ liveError }}
    </div>

    <!-- LIVE FLEET MODE -->
    <template v-if="activeMode === 'live'">
      <!-- KPI Filter Strip -->
      <div class="row g-3">
        <div
          v-for="card in kpiCards"
          :key="card.key"
          class="col-6 col-md-4 col-xl"
        >
          <button
            type="button"
            class="card w-100 text-start border shadow-sm rounded-4 bg-body p-3 h-100 sfa-gps-kpi-btn"
            :class="statusFilter === card.key ? 'border-primary ring-primary' : 'border-0'"
            @click="statusFilter = card.key"
          >
            <div class="d-flex align-items-center justify-content-between w-100">
              <span class="small fw-semibold text-secondary">{{ card.label }}</span>
              <i :class="['pi', card.icon, card.iconClass]" aria-hidden="true"></i>
            </div>
            <div class="fs-3 fw-bold text-body mt-1">{{ card.count }}</div>
          </button>
        </div>
      </div>

      <!-- Main Live Split Layout -->
      <div class="card border-0 shadow-sm rounded-4 bg-body p-3">
        <div class="row g-3 align-items-stretch">
          <!-- Left Technician Roster -->
          <div class="col-12 col-lg-4 d-flex flex-column gap-2.5">
            <search aria-label="Filter live technicians" class="d-flex flex-column gap-2">
              <div class="d-flex flex-wrap gap-2">
                <Select
                  v-model="teamFilter"
                  :options="teamFilterOptions"
                  option-label="label"
                  option-value="value"
                  placeholder="All Teams"
                  show-clear
                  class="p-inputtext-sm flex-grow-1"
                  aria-label="Filter technicians by team"
                />
              </div>

              <div class="input-group input-group-sm">
                <span class="input-group-text bg-body border-end-0 text-secondary">
                  <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
                </span>
                <input
                  v-model="liveSearch"
                  type="search"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  class="form-control border-start-0 shadow-none"
                  placeholder="Search technician or team..."
                  aria-label="Search live technicians"
                />
              </div>

              <div class="d-flex flex-wrap gap-1" role="group" aria-label="Filter by technician status">
                <button
                  v-for="pill in statusFilterPills"
                  :key="pill.value"
                  type="button"
                  class="btn btn-sm rounded-pill px-2.5 py-0.5"
                  style="font-size: 0.74rem;"
                  :class="statusFilter === pill.value ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
                  :aria-pressed="statusFilter === pill.value ? 'true' : 'false'"
                  @click="statusFilter = pill.value"
                >
                  {{ pill.label }}
                </button>
              </div>
            </search>

            <div class="sfa-gps-roster-list border rounded-3 p-2 d-flex flex-column gap-2 bg-body-tertiary">
              <div
                v-if="loadingLive && liveTechs.length === 0"
                class="text-center text-secondary small py-5"
              >
                Loading technician fleet...
              </div>

              <div
                v-else-if="filteredLiveTechs.length === 0"
                class="text-center text-secondary small py-5 px-3"
              >
                <i class="pi pi-map-marker fs-3 d-block mb-2 text-primary opacity-75" aria-hidden="true"></i>
                <p class="fw-semibold text-body mb-1">
                  {{ liveTechs.length === 0 ? 'No live technician GPS pings recorded yet' : 'No technicians match the active filters' }}
                </p>
                <p class="mb-0" style="font-size: 0.78rem;">
                  Mobile app pings pushed to <code>POST /api/v2/gps/pings/batch</code> will appear here automatically.
                </p>
              </div>

              <button
                v-for="tech in filteredLiveTechs"
                :key="tech.userId"
                type="button"
                class="btn text-start p-2.5 rounded-3 border bg-body sfa-gps-roster-item d-flex align-items-start gap-2.5"
                :class="selectedTech?.userId === tech.userId ? 'border-primary shadow-sm' : 'border-secondary-subtle'"
                @click="selectTechnician(tech, { fly: true })"
              >
                <span
                  class="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold text-white flex-shrink-0"
                  :style="{ width: '36px', height: '36px', fontSize: '0.78rem', backgroundColor: getGpsStatusMeta(tech.connectionStatus, tech.isMocked).color }"
                >
                  {{ getTechInitials(tech.fullName) }}
                </span>

                <div class="flex-grow-1 min-w-0">
                  <div class="d-flex align-items-center justify-content-between gap-2">
                    <span class="fw-semibold small text-body text-truncate">{{ tech.fullName }}</span>
                    <span
                      class="badge rounded-pill flex-shrink-0"
                      style="font-size: 0.66rem;"
                      :class="getGpsStatusMeta(tech.connectionStatus, tech.isMocked).badgeClass"
                    >
                      {{ getGpsStatusMeta(tech.connectionStatus, tech.isMocked).label }}
                    </span>
                  </div>

                  <div class="d-flex flex-wrap align-items-center gap-2 text-secondary mt-0.5" style="font-size: 0.72rem;">
                    <span v-if="tech.teamName" class="text-truncate">{{ tech.teamName }}</span>
                    <span>{{ formatSpeedKmh(tech.speedKmh) }}</span>
                    <span v-if="tech.batteryPct !== null && tech.batteryPct !== undefined">
                      <i class="pi pi-bolt" style="font-size: 0.66rem;" aria-hidden="true"></i>
                      {{ formatBatteryLevel(tech.batteryPct) }}
                    </span>
                    <span>{{ formatStaleAge(tech.staleSeconds) }}</span>
                  </div>

                  <div class="d-flex flex-wrap gap-1 mt-1" v-if="tech.activeEntityId || tech.isMocked">
                    <span
                      v-if="tech.activeEntityId"
                      class="badge bg-primary bg-opacity-10 text-primary"
                      style="font-size: 0.65rem;"
                    >
                      {{ tech.activeEntityType === 'SERVICE_ORDER' ? 'SO' : 'JO' }} #{{ tech.activeEntityId }}
                    </span>
                    <span
                      v-if="tech.isMocked"
                      class="badge bg-danger bg-opacity-10 text-danger"
                      style="font-size: 0.65rem;"
                    >
                      Mock GPS Flagged
                    </span>
                  </div>
                </div>
              </button>
            </div>
          </div>

          <!-- Right Leaflet Live Map + Detail Card -->
          <div class="col-12 col-lg-8 d-flex flex-column gap-2.5">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div class="d-inline-flex align-items-center gap-1.5">
                <button
                  type="button"
                  class="btn btn-sm rounded-3 px-3 py-1 fw-medium"
                  :class="baseLayerMode === 'street' ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
                  @click="setBaseLayer('street')"
                >
                  <i class="pi pi-map me-1" aria-hidden="true"></i>
                  Street
                </button>
                <button
                  type="button"
                  class="btn btn-sm rounded-3 px-3 py-1 fw-medium"
                  :class="baseLayerMode === 'satellite' ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
                  @click="setBaseLayer('satellite')"
                >
                  <i class="pi pi-globe me-1" aria-hidden="true"></i>
                  Satellite
                </button>
              </div>

              <div class="d-flex flex-wrap align-items-center gap-2">
                <Button
                  type="button"
                  :label="showLcpOverlay ? 'Hide LCP/NAP' : 'Show LCP/NAP'"
                  icon="pi pi-server"
                  size="small"
                  :severity="showLcpOverlay ? 'primary' : 'secondary'"
                  :outlined="!showLcpOverlay"
                  :loading="loadingLcpOverlay"
                  @click="toggleLcpOverlay"
                />
                <Button
                  type="button"
                  label="Fit Fleet"
                  icon="pi pi-expand"
                  size="small"
                  severity="secondary"
                  outlined
                  :disabled="filteredLiveTechs.length === 0"
                  @click="fitLiveBounds"
                />
              </div>
            </div>

            <div ref="liveMapContainer" class="sfa-gps-map-canvas rounded-3 border overflow-hidden"></div>

            <!-- Selected Tech Detail Strip -->
            <div
              v-if="selectedTech"
              class="p-3 rounded-3 border bg-body-tertiary d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3"
            >
              <div class="d-flex flex-column gap-1">
                <div class="d-flex flex-wrap align-items-center gap-2">
                  <strong class="text-body">{{ selectedTech.fullName }}</strong>
                  <span
                    class="badge rounded-pill"
                    :class="getGpsStatusMeta(selectedTech.connectionStatus, selectedTech.isMocked).badgeClass"
                  >
                    {{ getGpsStatusMeta(selectedTech.connectionStatus, selectedTech.isMocked).label }}
                  </span>
                  <span v-if="selectedTech.teamName" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">
                    {{ selectedTech.teamName }}
                  </span>
                  <span v-if="selectedTech.isMocked" class="badge rounded-pill bg-danger bg-opacity-10 text-danger">
                    Mock GPS Detected
                  </span>
                </div>

                <div class="d-flex flex-wrap align-items-center gap-3 small text-secondary">
                  <span>Speed: <strong class="text-body">{{ formatSpeedKmh(selectedTech.speedKmh) }}</strong></span>
                  <span>Accuracy: <strong class="text-body">{{ selectedTech.accuracyMeters ?? '-' }}m</strong></span>
                  <span>Battery: <strong class="text-body">{{ formatBatteryLevel(selectedTech.batteryPct) }}</strong></span>
                  <span>Ping: <strong class="text-body">{{ formatTimestamp(selectedTech.recordedAtUtc) }}</strong></span>
                  <span v-if="selectedTech.activeEntityId">
                    Active: <strong class="text-primary">{{ selectedTech.activeEntityType }} #{{ selectedTech.activeEntityId }}</strong>
                  </span>
                </div>
              </div>

              <div class="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                <a
                  class="btn btn-sm btn-outline-secondary rounded-3"
                  :href="`https://www.google.com/maps/dir/?api=1&destination=${selectedTech.latitude},${selectedTech.longitude}`"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <i class="pi pi-directions me-1" aria-hidden="true"></i>
                  Google Maps
                </a>
                <Button
                  type="button"
                  label="Replay Today's Route"
                  icon="pi pi-play"
                  size="small"
                  @click="openReplayForTech(selectedTech.userId)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- ROUTE REPLAY MODE -->
    <template v-else>
      <div class="card border-0 shadow-sm rounded-4 bg-body p-3 d-flex flex-column gap-3">
        <!-- Replay Controls -->
        <div class="d-flex flex-wrap align-items-end gap-3">
          <div class="flex-grow-1" style="min-width: 230px; max-width: 340px;">
            <label for="gps-replay-tech" class="form-label small fw-semibold mb-1">Technician</label>
            <Select
              input-id="gps-replay-tech"
              v-model="replayUserId"
              :options="replayTechOptions"
              option-label="label"
              option-value="value"
              filter
              placeholder="Select technician..."
              class="w-100 p-inputtext-sm"
            />
          </div>

          <div style="min-width: 170px;">
            <label for="gps-replay-date" class="form-label small fw-semibold mb-1">Date (Manila)</label>
            <input
              id="gps-replay-date"
              v-model="replayDate"
              type="date"
              class="form-control form-control-sm"
            />
          </div>

          <Button
            type="button"
            label="Load Route"
            icon="pi pi-search"
            size="small"
            :loading="loadingReplay"
            :disabled="!replayUserId"
            @click="loadReplayRoute"
          />

          <div class="ms-auto d-flex align-items-center gap-1.5">
            <button
              type="button"
              class="btn btn-sm rounded-3 px-3 py-1 fw-medium"
              :class="baseLayerMode === 'street' ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
              @click="setBaseLayer('street')"
            >
              Street
            </button>
            <button
              type="button"
              class="btn btn-sm rounded-3 px-3 py-1 fw-medium"
              :class="baseLayerMode === 'satellite' ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
              @click="setBaseLayer('satellite')"
            >
              Satellite
            </button>
          </div>
        </div>

        <div v-if="replayError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ replayError }}
        </div>

        <!-- Replay Metrics Strip -->
        <div v-if="replayRoute" class="row g-2">
          <div class="col-6 col-md-4 col-lg-2">
            <div class="p-2.5 rounded-3 border bg-body-tertiary">
              <div class="text-secondary" style="font-size: 0.72rem;">Distance</div>
              <div class="fw-bold text-body">{{ formatDistanceKm(replayRoute.totalDistanceKm) }}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-lg-2">
            <div class="p-2.5 rounded-3 border bg-body-tertiary">
              <div class="text-secondary" style="font-size: 0.72rem;">Moving Time</div>
              <div class="fw-bold text-body">{{ replayRoute.movingMinutes }} min</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-lg-2">
            <div class="p-2.5 rounded-3 border bg-body-tertiary">
              <div class="text-secondary" style="font-size: 0.72rem;">Idle Time</div>
              <div class="fw-bold text-body">{{ replayRoute.idleMinutes }} min</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-lg-2">
            <div class="p-2.5 rounded-3 border bg-body-tertiary">
              <div class="text-secondary" style="font-size: 0.72rem;">Detected Stops</div>
              <div class="fw-bold text-body">{{ replayRoute.stopsCount }}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-lg-2">
            <div class="p-2.5 rounded-3 border bg-body-tertiary">
              <div class="text-secondary" style="font-size: 0.72rem;">Points ({{ replayRoute.source }})</div>
              <div class="fw-bold text-body">{{ replayRoute.returnedPointCount }} / {{ replayRoute.rawPointCount }}</div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-lg-2">
            <div class="p-2.5 rounded-3 border bg-body-tertiary">
              <div class="text-secondary" style="font-size: 0.72rem;">Mock Alerts</div>
              <div class="fw-bold" :class="replayRoute.mockFlaggedCount > 0 ? 'text-danger' : 'text-body'">
                {{ replayRoute.mockFlaggedCount }}
              </div>
            </div>
          </div>
        </div>

        <div ref="replayMapContainer" class="sfa-gps-map-canvas rounded-3 border overflow-hidden"></div>

        <!-- Playback Scrubber -->
        <div
          v-if="replayPoints.length > 0"
          class="p-3 rounded-3 border bg-body-tertiary d-flex flex-column gap-2"
        >
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div class="d-flex align-items-center gap-2">
              <Button
                type="button"
                :icon="isPlayingReplay ? 'pi pi-pause' : 'pi pi-play'"
                :label="isPlayingReplay ? 'Pause' : 'Play'"
                size="small"
                @click="toggleReplayPlayback"
              />
              <Select
                v-model="playbackSpeed"
                :options="playbackSpeedOptions"
                option-label="label"
                option-value="value"
                class="p-inputtext-sm"
                style="width: 95px;"
                aria-label="Playback speed"
              />
            </div>

            <div v-if="activeReplayPoint" class="d-flex flex-wrap align-items-center gap-3 small text-secondary">
              <span>Time: <strong class="text-body">{{ formatTimestamp(activeReplayPoint.recordedAtUtc) }}</strong></span>
              <span>Speed: <strong class="text-body">{{ formatSpeedKmh(activeReplayPoint.speedKmh) }}</strong></span>
              <span>Battery: <strong class="text-body">{{ formatBatteryLevel(activeReplayPoint.batteryPct) }}</strong></span>
              <span v-if="activeReplayPoint.entityId">
                Context: <strong class="text-primary">{{ activeReplayPoint.entityType }} #{{ activeReplayPoint.entityId }}</strong>
              </span>
            </div>
          </div>

          <input
            v-model.number="replayPointIndex"
            type="range"
            class="form-range mb-0"
            min="0"
            :max="Math.max(0, replayPoints.length - 1)"
            aria-label="Scrub route timeline"
            @input="onScrubReplay"
          />
        </div>

        <div
          v-else-if="replayRoute && !loadingReplay"
          class="text-center text-secondary small py-3"
        >
          No GPS breadcrumbs recorded for this technician on {{ replayDate }}.
        </div>
      </div>
    </template>

    <!-- Tracking Policy Modal -->
    <Dialog
      v-model:visible="policyDialog.visible"
      modal
      header="Mobile GPS Tracking Policy"
      :closable="!savingPolicy && !unlockingAdmin"
      :style="{ width: '95vw', maxWidth: '640px' }"
    >
      <div class="d-flex flex-column gap-3 py-1">
        <div v-if="policyError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ policyError }}
        </div>

        <!-- Admin Sudo Unlock Banner / Form -->
        <form
          v-if="!hasSettingsToken"
          class="p-3 rounded-3 border bg-body-tertiary d-flex flex-column gap-2"
          novalidate
          @submit.prevent="unlockPolicyAdmin"
        >
          <div class="small fw-semibold text-body">
            <i class="pi pi-lock me-1 text-warning" aria-hidden="true"></i>
            Admin Sudo Unlock required to edit GPS policy
          </div>
          <div class="row g-2 align-items-end">
            <div class="col-12 col-sm-8">
              <label for="gps-sudo-pw" class="form-label small mb-1">Admin Password</label>
              <input
                id="gps-sudo-pw"
                v-model="adminPassword"
                type="password"
                autocomplete="current-password"
                class="form-control form-control-sm"
                :aria-invalid="unlockError ? 'true' : 'false'"
                :aria-describedby="unlockError ? 'gps-sudo-err' : undefined"
                placeholder="Enter Super Admin / Admin password"
                @input="unlockError = ''"
              />
              <small v-if="unlockError" id="gps-sudo-err" class="text-danger d-block mt-1">{{ unlockError }}</small>
            </div>
            <div class="col-12 col-sm-4">
              <Button
                type="submit"
                label="Unlock"
                icon="pi pi-unlock"
                size="small"
                class="w-100"
                :loading="unlockingAdmin"
              />
            </div>
          </div>
        </form>

        <form class="row g-3" novalidate @submit.prevent="savePolicy">
          <div class="col-12 d-flex flex-wrap gap-4">
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch
                v-model="policyForm.trackingEnabled"
                input-id="gps-pol-enabled"
                :disabled="!hasSettingsToken || savingPolicy"
              />
              <label for="gps-pol-enabled" class="small mb-0 fw-semibold">Enable Mobile GPS Tracking</label>
            </div>
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch
                v-model="policyForm.shiftOnly"
                input-id="gps-pol-shift"
                :disabled="!hasSettingsToken || savingPolicy"
              />
              <label for="gps-pol-shift" class="small mb-0 fw-semibold">Track Only While On Duty / Clocked In</label>
            </div>
          </div>

          <div class="col-12 col-sm-6">
            <label for="gps-pol-moving" class="form-label small fw-semibold">Moving Interval (sec)</label>
            <InputText
              id="gps-pol-moving"
              v-model="policyForm.movingIntervalSeconds"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 col-sm-6">
            <label for="gps-pol-dist" class="form-label small fw-semibold">Minimum Distance Filter (m)</label>
            <InputText
              id="gps-pol-dist"
              v-model="policyForm.minDistanceMeters"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 col-sm-6">
            <label for="gps-pol-hb" class="form-label small fw-semibold">Stationary Heartbeat (sec)</label>
            <InputText
              id="gps-pol-hb"
              v-model="policyForm.stationaryHeartbeatSeconds"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 col-sm-6">
            <label for="gps-pol-acc" class="form-label small fw-semibold">Max GPS Accuracy (m)</label>
            <InputText
              id="gps-pol-acc"
              v-model="policyForm.maxAccuracyMeters"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 col-sm-4">
            <label for="gps-pol-ret" class="form-label small fw-semibold">Raw Retention (days)</label>
            <InputText
              id="gps-pol-ret"
              v-model="policyForm.rawRetentionDays"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 col-sm-4">
            <label for="gps-pol-stale" class="form-label small fw-semibold">Stale Offline (min)</label>
            <InputText
              id="gps-pol-stale"
              v-model="policyForm.liveStaleMinutes"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 col-sm-4">
            <label for="gps-pol-batch" class="form-label small fw-semibold">Max Batch Size</label>
            <InputText
              id="gps-pol-batch"
              v-model="policyForm.maxBatchSize"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="!hasSettingsToken || savingPolicy"
            />
          </div>

          <div class="col-12 d-flex justify-content-end gap-2 pt-2 border-top">
            <Button
              type="button"
              label="Close"
              severity="secondary"
              text
              :disabled="savingPolicy"
              @click="policyDialog.visible = false"
            />
            <Button
              type="submit"
              label="Save Policy"
              :loading="savingPolicy"
              :disabled="!hasSettingsToken"
            />
          </div>
        </form>
      </div>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import { GpsService } from '../services/gps'
import { LcpNapLocationService, parseCoordinates } from '../services/lcpNapLocations'
import { SettingsService, getSettingsToken, setSettingsToken } from '../services/settings'
import { TeamsV2Service, AssignmentsV2Service } from '../services/teams'
import { useAuthStore } from '../stores/auth'
import { useTheme } from '../composables/useTheme'
import { unwrapApiPayload } from '../utils/emailHelpers'
import { formatDateTime } from '../utils/formatters'
import {
  FALLBACK_MAP_CENTER,
  applyLeafletBaseLayer,
  escapeHtml
} from '../utils/leafletMapHelpers'
import {
  buildTechMarkerHtml,
  decodeEncodedPolyline,
  formatBatteryLevel,
  formatDistanceKm,
  formatSpeedKmh,
  formatStaleAge,
  getGpsStatusMeta,
  getTechInitials,
  getTodayManilaDate
} from '../utils/gpsHelpers'

const toast = useToast()
const authStore = useAuthStore()
const { isDark } = useTheme()

const activeMode = ref('live')
const baseLayerMode = ref('street')

const loadingLive = ref(false)
const liveError = ref('')
const liveSchemaReady = ref(true)
const liveTechs = ref([])
const liveGeneratedAt = ref(null)
const selectedTech = ref(null)
const teamFilter = ref(null)
const statusFilter = ref('ALL')
const liveSearch = ref('')
const autoRefreshSeconds = ref(10)

const showLcpOverlay = ref(false)
const loadingLcpOverlay = ref(false)
const lcpSites = ref([])

const teamsList = ref([])
const allUsers = ref([])

const replayUserId = ref(null)
const replayDate = ref(getTodayManilaDate())
const loadingReplay = ref(false)
const replayError = ref('')
const replayRoute = ref(null)
const replayPointIndex = ref(0)
const isPlayingReplay = ref(false)
const playbackSpeed = ref(5)

const policyDialog = reactive({ visible: false })
const policyError = ref('')
const savingPolicy = ref(false)
const hasSettingsToken = ref(Boolean(getSettingsToken()))
const adminPassword = ref('')
const unlockingAdmin = ref(false)
const unlockError = ref('')
const policyForm = reactive({
  trackingEnabled: true,
  shiftOnly: true,
  movingIntervalSeconds: '20',
  minDistanceMeters: '35',
  stationaryHeartbeatSeconds: '240',
  maxAccuracyMeters: '100',
  rawRetentionDays: '60',
  liveStaleMinutes: '5',
  maxBatchSize: '250'
})

const liveMapContainer = ref(null)
const replayMapContainer = ref(null)

let liveMap = null
let liveBaseLayer = null
let liveClusterGroup = null
let lcpOverlayGroup = null
let liveResizeObserver = null

let replayMap = null
let replayBaseLayer = null
let replayLayerGroup = null
let replayCursorMarker = null
let replayResizeObserver = null

let autoRefreshTimer = null
let playbackTimer = null

const autoRefreshOptions = [
  { label: 'Refresh: Off', value: 0 },
  { label: 'Refresh: 5s', value: 5 },
  { label: 'Refresh: 10s', value: 10 },
  { label: 'Refresh: 30s', value: 30 }
]

const playbackSpeedOptions = [
  { label: '1x', value: 1 },
  { label: '5x', value: 5 },
  { label: '10x', value: 10 }
]

const statusFilterPills = [
  { value: 'ALL', label: 'All' },
  { value: 'MOVING', label: 'Moving' },
  { value: 'ON_SITE', label: 'On Site' },
  { value: 'IDLE', label: 'Idle' },
  { value: 'OFFLINE', label: 'Offline' }
]

const lastUpdatedLabel = computed(() =>
  liveGeneratedAt.value ? formatDateTime(liveGeneratedAt.value) : ''
)

const liveFeedBadgeText = computed(() => {
  if (!liveSchemaReady.value) return 'Schema Pending'
  return autoRefreshSeconds.value > 0
    ? `Live Feed (${autoRefreshSeconds.value}s)`
    : 'Live Feed (Manual)'
})

const kpiCards = computed(() => {
  const list = liveTechs.value
  return [
    { key: 'ALL', label: 'Total Tracked', count: list.length, icon: 'pi-users', iconClass: 'text-primary' },
    { key: 'MOVING', label: 'Moving', count: list.filter(t => t.connectionStatus === 'MOVING').length, icon: 'pi-directions', iconClass: 'text-success' },
    { key: 'ON_SITE', label: 'On Site', count: list.filter(t => t.connectionStatus === 'ON_SITE').length, icon: 'pi-wrench', iconClass: 'text-primary' },
    { key: 'IDLE', label: 'Idle', count: list.filter(t => t.connectionStatus === 'IDLE').length, icon: 'pi-pause-circle', iconClass: 'text-warning' },
    { key: 'OFFLINE', label: 'Offline / Stale', count: list.filter(t => t.connectionStatus === 'OFFLINE').length, icon: 'pi-circle-off', iconClass: 'text-secondary' }
  ]
})

const teamFilterOptions = computed(() => {
  const map = new Map()
  for (const t of teamsList.value) {
    if (t?.id) map.set(Number(t.id), t.name || t.code || `Team #${t.id}`)
  }
  for (const tech of liveTechs.value) {
    if (tech.teamId && !map.has(Number(tech.teamId))) {
      map.set(Number(tech.teamId), tech.teamName || `Team #${tech.teamId}`)
    }
  }
  return Array.from(map.entries()).map(([value, label]) => ({ value, label }))
})

const filteredLiveTechs = computed(() => {
  const q = liveSearch.value.trim().toLowerCase()
  return liveTechs.value.filter(t => {
    if (teamFilter.value && Number(t.teamId) !== Number(teamFilter.value)) return false
    if (statusFilter.value !== 'ALL' && String(t.connectionStatus).toUpperCase() !== statusFilter.value) {
      return false
    }
    if (!q) return true
    return [t.fullName, t.email, t.username, t.teamName, t.teamCode]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const replayTechOptions = computed(() => {
  const byId = new Map()
  for (const u of allUsers.value) {
    if (u?.id) {
      byId.set(Number(u.id), u.fullName || u.username || u.email || `User #${u.id}`)
    }
  }
  for (const t of liveTechs.value) {
    if (t?.userId && !byId.has(Number(t.userId))) {
      byId.set(Number(t.userId), t.fullName || t.username || `User #${t.userId}`)
    }
  }
  return Array.from(byId.entries())
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
})

const replayPoints = computed(() => {
  if (!replayRoute.value) return []
  if (Array.isArray(replayRoute.value.points) && replayRoute.value.points.length > 0) {
    return replayRoute.value.points
  }
  if (replayRoute.value.encodedPolyline) {
    return decodeEncodedPolyline(replayRoute.value.encodedPolyline).map(([latitude, longitude]) => ({
      latitude,
      longitude,
      recordedAtUtc: replayRoute.value.fromUtc
    }))
  }
  return []
})

const activeReplayPoint = computed(() => {
  const pts = replayPoints.value
  if (pts.length === 0) return null
  const idx = Math.max(0, Math.min(pts.length - 1, Number(replayPointIndex.value) || 0))
  return pts[idx]
})

const formatTimestamp = (val) => (val ? formatDateTime(val) : '-')

const ensureLiveMap = () => {
  if (liveMap || !liveMapContainer.value) return
  liveMap = L.map(liveMapContainer.value, {
    center: FALLBACK_MAP_CENTER,
    zoom: 12,
    zoomControl: true
  })
  liveBaseLayer = applyLeafletBaseLayer({
    L,
    map: liveMap,
    currentLayer: liveBaseLayer,
    mode: baseLayerMode.value,
    isDark: isDark.value
  })
  liveClusterGroup = L.markerClusterGroup({ maxClusterRadius: 42 })
  lcpOverlayGroup = L.layerGroup()
  liveMap.addLayer(liveClusterGroup)
  if (showLcpOverlay.value) {
    liveMap.addLayer(lcpOverlayGroup)
  }

  if (typeof ResizeObserver !== 'undefined') {
    liveResizeObserver = new ResizeObserver(() => {
      liveMap?.invalidateSize()
    })
    liveResizeObserver.observe(liveMapContainer.value)
  }
}

const ensureReplayMap = () => {
  if (replayMap || !replayMapContainer.value) return
  replayMap = L.map(replayMapContainer.value, {
    center: FALLBACK_MAP_CENTER,
    zoom: 13,
    zoomControl: true
  })
  replayBaseLayer = applyLeafletBaseLayer({
    L,
    map: replayMap,
    currentLayer: replayBaseLayer,
    mode: baseLayerMode.value,
    isDark: isDark.value
  })
  replayLayerGroup = L.layerGroup().addTo(replayMap)

  if (typeof ResizeObserver !== 'undefined') {
    replayResizeObserver = new ResizeObserver(() => {
      replayMap?.invalidateSize()
    })
    replayResizeObserver.observe(replayMapContainer.value)
  }
}

const setBaseLayer = (mode) => {
  baseLayerMode.value = mode
  if (liveMap) {
    liveBaseLayer = applyLeafletBaseLayer({
      L,
      map: liveMap,
      currentLayer: liveBaseLayer,
      mode: baseLayerMode.value,
      isDark: isDark.value
    })
  }
  if (replayMap) {
    replayBaseLayer = applyLeafletBaseLayer({
      L,
      map: replayMap,
      currentLayer: replayBaseLayer,
      mode: baseLayerMode.value,
      isDark: isDark.value
    })
  }
}

watch(isDark, () => {
  setBaseLayer(baseLayerMode.value)
})

const renderLiveMarkers = ({ fitBounds = false } = {}) => {
  if (!liveMap || !liveClusterGroup) return
  liveClusterGroup.clearLayers()

  const bounds = []
  for (const tech of filteredLiveTechs.value) {
    const lat = Number(tech.latitude)
    const lng = Number(tech.longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue

    bounds.push([lat, lng])
    const icon = L.divIcon({
      className: 'sfa-gps-marker-wrap',
      html: buildTechMarkerHtml(tech),
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    })

    const marker = L.marker([lat, lng], { icon })
    const meta = getGpsStatusMeta(tech.connectionStatus, tech.isMocked)
    marker.bindTooltip(
      `<strong>${escapeHtml(tech.fullName)}</strong><br/>${escapeHtml(meta.label)} · ${escapeHtml(formatSpeedKmh(tech.speedKmh))}`,
      { direction: 'top', offset: [0, -14] }
    )
    marker.on('click', () => {
      selectTechnician(tech, { fly: false })
    })
    liveClusterGroup.addLayer(marker)
  }

  if (fitBounds && bounds.length > 0) {
    if (bounds.length === 1) {
      liveMap.setView(bounds[0], 15)
    } else {
      liveMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 })
    }
  }
}

const fitLiveBounds = () => {
  renderLiveMarkers({ fitBounds: true })
}

const selectTechnician = (tech, { fly = true } = {}) => {
  selectedTech.value = tech
  if (fly && liveMap) {
    const lat = Number(tech.latitude)
    const lng = Number(tech.longitude)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      liveMap.flyTo([lat, lng], Math.max(liveMap.getZoom(), 15), { duration: 0.4 })
    }
  }
}

watch(filteredLiveTechs, () => {
  renderLiveMarkers({ fitBounds: false })
})

const toggleLcpOverlay = async () => {
  showLcpOverlay.value = !showLcpOverlay.value
  ensureLiveMap()
  if (!liveMap || !lcpOverlayGroup) return

  if (!showLcpOverlay.value) {
    liveMap.removeLayer(lcpOverlayGroup)
    return
  }

  if (lcpSites.value.length === 0) {
    loadingLcpOverlay.value = true
    try {
      const raw = await LcpNapLocationService.getLocations()
      const payload = unwrapApiPayload(raw)
      const list = Array.isArray(payload) ? payload : (Array.isArray(payload?.items) ? payload.items : [])
      lcpSites.value = list
        .map(row => {
          const coords = parseCoordinates(row.coordinates || row.Coordinates || row)
          if (!coords) return null
          return {
            name: row.lcpnap || row.LCPNAP || `${row.lcp || ''} ${row.nap || ''}`.trim() || `Site #${row.id}`,
            lat: coords.lat,
            lng: coords.lng
          }
        })
        .filter(Boolean)
    } catch {
      toast.add({ severity: 'warn', summary: 'LCP/NAP Overlay', detail: 'Unable to load LCP/NAP sites.', life: 3000 })
    } finally {
      loadingLcpOverlay.value = false
    }
  }

  lcpOverlayGroup.clearLayers()
  for (const site of lcpSites.value) {
    const m = L.circleMarker([site.lat, site.lng], {
      radius: 5,
      color: '#6366f1',
      fillColor: '#6366f1',
      fillOpacity: 0.7,
      weight: 1
    })
    m.bindTooltip(escapeHtml(site.name), { direction: 'top' })
    lcpOverlayGroup.addLayer(m)
  }
  liveMap.addLayer(lcpOverlayGroup)
}

const loadReferenceOptions = async () => {
  try {
    const [optRes, teamsRes] = await Promise.allSettled([
      AssignmentsV2Service.getOptions({ includeInactive: false }),
      TeamsV2Service.getTeamsPaged({ pageSize: 100, isActive: true })
    ])
    if (optRes.status === 'fulfilled') {
      const payload = unwrapApiPayload(optRes.value)
      if (Array.isArray(payload?.users)) allUsers.value = payload.users
      if (Array.isArray(payload?.teams)) teamsList.value = payload.teams
    }
    if (teamsRes.status === 'fulfilled' && teamsList.value.length === 0) {
      const tPayload = unwrapApiPayload(teamsRes.value)
      teamsList.value = Array.isArray(tPayload?.items) ? tPayload.items : (Array.isArray(tPayload) ? tPayload : [])
    }
  } catch {
    // Non-critical lookup failure
  }
}

const loadLiveData = async ({ fitBounds = false } = {}) => {
  loadingLive.value = true
  liveError.value = ''
  try {
    const raw = await GpsService.getLive()
    const payload = unwrapApiPayload(raw) || {}
    liveSchemaReady.value = payload.schemaReady !== false
    liveGeneratedAt.value = payload.generatedAtUtc || null
    liveTechs.value = Array.isArray(payload.items) ? payload.items : []

    if (selectedTech.value) {
      const updated = liveTechs.value.find(t => t.userId === selectedTech.value.userId)
      if (updated) selectedTech.value = updated
    }

    await nextTick()
    ensureLiveMap()
    renderLiveMarkers({ fitBounds })
  } catch (err) {
    liveError.value = err?.message || 'Unable to load live GPS locations.'
  } finally {
    loadingLive.value = false
  }
}

const restartAutoRefreshTimer = () => {
  clearInterval(autoRefreshTimer)
  autoRefreshTimer = null
  if (activeMode.value === 'live' && autoRefreshSeconds.value > 0) {
    autoRefreshTimer = setInterval(() => {
      if (activeMode.value === 'live' && !loadingLive.value) {
        loadLiveData({ fitBounds: false })
      }
    }, autoRefreshSeconds.value * 1000)
  }
}

watch(autoRefreshSeconds, restartAutoRefreshTimer)

const renderReplayMap = () => {
  if (!replayMap || !replayLayerGroup) return
  replayLayerGroup.clearLayers()
  replayCursorMarker = null

  const pts = replayPoints.value
  if (pts.length === 0) return

  const latLngs = pts.map(p => [Number(p.latitude), Number(p.longitude)]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
  if (latLngs.length === 0) return

  const polyline = L.polyline(latLngs, { color: '#2563eb', weight: 4, opacity: 0.85 })
  replayLayerGroup.addLayer(polyline)

  const startMarker = L.circleMarker(latLngs[0], {
    radius: 7,
    color: '#ffffff',
    fillColor: '#16a34a',
    fillOpacity: 1,
    weight: 2
  }).bindTooltip('Start', { direction: 'top' })
  replayLayerGroup.addLayer(startMarker)

  const endMarker = L.circleMarker(latLngs[latLngs.length - 1], {
    radius: 7,
    color: '#ffffff',
    fillColor: '#dc2626',
    fillOpacity: 1,
    weight: 2
  }).bindTooltip('End', { direction: 'top' })
  replayLayerGroup.addLayer(endMarker)

  const stops = Array.isArray(replayRoute.value?.stops) ? replayRoute.value.stops : []
  stops.forEach((stop, idx) => {
    const icon = L.divIcon({
      className: 'sfa-gps-stop-wrap',
      html: `<div class="sfa-gps-stop-pin">${idx + 1}</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    })
    const m = L.marker([stop.latitude, stop.longitude], { icon })
    m.bindPopup(
      `<strong>Stop #${idx + 1}</strong><br/>Duration: ${escapeHtml(stop.durationMinutes)} min<br/>From: ${escapeHtml(formatTimestamp(stop.startedAtUtc))}<br/>To: ${escapeHtml(formatTimestamp(stop.endedAtUtc))}`
    )
    replayLayerGroup.addLayer(m)
  })

  replayCursorMarker = L.circleMarker(latLngs[0], {
    radius: 8,
    color: '#ffffff',
    fillColor: '#f59e0b',
    fillOpacity: 1,
    weight: 3
  }).addTo(replayLayerGroup)

  replayMap.fitBounds(polyline.getBounds(), { padding: [36, 36], maxZoom: 16 })
}

const updateReplayCursor = () => {
  const pt = activeReplayPoint.value
  if (!pt || !replayCursorMarker) return
  replayCursorMarker.setLatLng([Number(pt.latitude), Number(pt.longitude)])
}

const stopPlayback = () => {
  isPlayingReplay.value = false
  clearInterval(playbackTimer)
  playbackTimer = null
}

const toggleReplayPlayback = () => {
  if (isPlayingReplay.value) {
    stopPlayback()
    return
  }
  if (replayPoints.value.length < 2) return
  if (replayPointIndex.value >= replayPoints.value.length - 1) {
    replayPointIndex.value = 0
    updateReplayCursor()
  }
  isPlayingReplay.value = true
  const tickMs = Math.max(80, Math.round(500 / (Number(playbackSpeed.value) || 1)))
  playbackTimer = setInterval(() => {
    if (replayPointIndex.value >= replayPoints.value.length - 1) {
      stopPlayback()
      return
    }
    replayPointIndex.value += 1
    updateReplayCursor()
  }, tickMs)
}

watch(playbackSpeed, () => {
  if (isPlayingReplay.value) {
    stopPlayback()
    toggleReplayPlayback()
  }
})

const onScrubReplay = () => {
  updateReplayCursor()
}

const loadReplayRoute = async () => {
  if (!replayUserId.value) return
  stopPlayback()
  loadingReplay.value = true
  replayError.value = ''
  try {
    const raw = await GpsService.getRoute(replayUserId.value, { date: replayDate.value })
    replayRoute.value = unwrapApiPayload(raw)
    replayPointIndex.value = 0
    await nextTick()
    ensureReplayMap()
    renderReplayMap()
  } catch (err) {
    replayError.value = err?.message || 'Unable to load route replay.'
  } finally {
    loadingReplay.value = false
  }
}

const switchMode = async (mode) => {
  activeMode.value = mode
  restartAutoRefreshTimer()
  await nextTick()
  if (mode === 'live') {
    ensureLiveMap()
    liveMap?.invalidateSize()
    renderLiveMarkers({ fitBounds: false })
  } else {
    stopPlayback()
    ensureReplayMap()
    replayMap?.invalidateSize()
    if (!replayUserId.value && replayTechOptions.value.length > 0) {
      replayUserId.value = selectedTech.value?.userId || replayTechOptions.value[0].value
    }
    if (replayUserId.value && !replayRoute.value) {
      loadReplayRoute()
    } else {
      renderReplayMap()
    }
  }
}

const openReplayForTech = async (userId) => {
  replayUserId.value = userId
  replayDate.value = getTodayManilaDate()
  await switchMode('replay')
  await loadReplayRoute()
}

const openPolicyDialog = async () => {
  policyError.value = ''
  unlockError.value = ''
  hasSettingsToken.value = Boolean(getSettingsToken())
  policyDialog.visible = true
  try {
    const raw = await GpsService.getConfig()
    const cfg = unwrapApiPayload(raw) || {}
    policyForm.trackingEnabled = cfg.trackingEnabled !== false
    policyForm.shiftOnly = cfg.shiftOnly !== false
    policyForm.movingIntervalSeconds = String(cfg.movingIntervalSeconds ?? 20)
    policyForm.minDistanceMeters = String(cfg.minDistanceMeters ?? 35)
    policyForm.stationaryHeartbeatSeconds = String(cfg.stationaryHeartbeatSeconds ?? 240)
    policyForm.maxAccuracyMeters = String(cfg.maxAccuracyMeters ?? 100)
    policyForm.rawRetentionDays = String(cfg.rawRetentionDays ?? 60)
    policyForm.liveStaleMinutes = String(cfg.liveStaleMinutes ?? 5)
    policyForm.maxBatchSize = String(cfg.maxBatchSize ?? 250)
  } catch (err) {
    policyError.value = err?.message || 'Unable to load current tracking policy.'
  }
}

const unlockPolicyAdmin = async () => {
  unlockError.value = ''
  if (!adminPassword.value.trim()) {
    unlockError.value = 'Enter your admin password to unlock.'
    return
  }
  const identifier = authStore.user?.email || authStore.user?.username || ''
  unlockingAdmin.value = true
  try {
    const raw = await SettingsService.unlock(identifier, adminPassword.value)
    const res = unwrapApiPayload(raw) || {}
    if (res.token) {
      setSettingsToken(res.token)
      hasSettingsToken.value = true
      adminPassword.value = ''
      toast.add({ severity: 'success', summary: 'Admin Unlocked', detail: 'GPS policy editing enabled.', life: 2500 })
    }
  } catch (err) {
    unlockError.value = err?.message || 'Admin password verification failed.'
  } finally {
    unlockingAdmin.value = false
  }
}

const savePolicy = async () => {
  policyError.value = ''
  savingPolicy.value = true
  try {
    await GpsService.updateConfig({
      trackingEnabled: Boolean(policyForm.trackingEnabled),
      shiftOnly: Boolean(policyForm.shiftOnly),
      movingIntervalSeconds: Number(policyForm.movingIntervalSeconds),
      minDistanceMeters: Number(policyForm.minDistanceMeters),
      stationaryHeartbeatSeconds: Number(policyForm.stationaryHeartbeatSeconds),
      maxAccuracyMeters: Number(policyForm.maxAccuracyMeters),
      rawRetentionDays: Number(policyForm.rawRetentionDays),
      liveStaleMinutes: Number(policyForm.liveStaleMinutes),
      maxBatchSize: Number(policyForm.maxBatchSize)
    })
    toast.add({ severity: 'success', summary: 'GPS Policy Updated', detail: 'Remote mobile tracking settings saved.', life: 3000 })
    policyDialog.visible = false
  } catch (err) {
    if (err?.status === 401) {
      hasSettingsToken.value = false
      policyError.value = 'Admin session expired. Unlock again to save changes.'
    } else {
      policyError.value = err?.message || 'Unable to save GPS tracking policy.'
    }
  } finally {
    savingPolicy.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadReferenceOptions(), loadLiveData({ fitBounds: true })])
  restartAutoRefreshTimer()
})

onBeforeUnmount(() => {
  clearInterval(autoRefreshTimer)
  stopPlayback()
  liveResizeObserver?.disconnect()
  replayResizeObserver?.disconnect()
  liveMap?.remove()
  replayMap?.remove()
  liveMap = null
  replayMap = null
})
</script>

<style scoped>
.sfa-gps-map-canvas {
  width: 100%;
  height: 520px;
  min-height: 360px;
  background-color: var(--bs-tertiary-bg);
}

.sfa-gps-roster-list {
  max-height: 560px;
  overflow-y: auto;
}

.sfa-gps-kpi-btn {
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.sfa-gps-kpi-btn:hover {
  transform: translateY(-1px);
}

.ring-primary {
  box-shadow: 0 0 0 2px rgba(var(--bs-primary-rgb), 0.25) !important;
}

:deep(.sfa-gps-marker) {
  position: relative;
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
}

:deep(.sfa-gps-marker-badge) {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background-color: var(--gps-color, #2563eb);
  border: 2.5px solid var(--gps-ring, #ffffff);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  z-index: 2;
}

:deep(.sfa-gps-marker-pulse) {
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  background-color: var(--gps-color, #10b981);
  opacity: 0.35;
  animation: sfaGpsPulse 1.8s ease-out infinite;
  z-index: 1;
}

:deep(.sfa-gps-mock-dot) {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #dc2626;
  color: #ffffff;
  font-size: 9px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1.5px solid #ffffff;
  z-index: 3;
}

:deep(.sfa-gps-stop-pin) {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #7c3aed;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #ffffff;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.3);
}

@keyframes sfaGpsPulse {
  0% {
    transform: scale(0.9);
    opacity: 0.45;
  }
  100% {
    transform: scale(1.6);
    opacity: 0;
  }
}
</style>
