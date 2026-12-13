<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-lcpnap-map">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-lcpnap-map-header">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">LCP NAP Locations</h1>
        <p class="small text-secondary mt-1 mb-0">
          Every LCP cabinet and NAP box on the plant, plotted where it stands in the field.
        </p>
      </div>
      <!-- Live stats derived from the plotted set & navigation -->
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <template v-if="sites.length">
          <span class="lnm-stat-chip"><i class="pi pi-server"></i>{{ lcpGroups.length }} LCP{{ lcpGroups.length === 1 ? '' : 's' }}</span>
          <span class="lnm-stat-chip"><i class="pi pi-box"></i>{{ locationFilteredSites.length }} NAP site{{ locationFilteredSites.length === 1 ? '' : 's' }}</span>
          <span class="lnm-stat-chip"><i class="pi pi-share-alt"></i>{{ totalPorts }} ports</span>
        </template>
        <router-link
          to="/lcp-nap-locations/records"
          class="btn btn-sm btn-outline-secondary rounded-3 d-inline-flex align-items-center gap-2 shadow-xs fw-medium text-decoration-none ms-sm-1"
        >
          <i class="pi pi-table" style="font-size: 0.8rem;"></i>
          <span>View Records</span>
        </router-link>
      </div>
    </div>

    <!-- Map Card -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3 sfa-tracker-lcpnap-map-card">
      <!-- Toolbar -->
      <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap sfa-tracker-lcpnap-map-controls">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <span class="small fw-semibold text-secondary text-uppercase tracking-wider">Map Controls</span>
          <!-- Gene - Dec, 13, 2026: filter LCP NAP map markers by City/Town -> Barangay -->
          <LocationFilterControls
            :city="selectedCity"
            :barangay="selectedBarangay"
            :extra-rows="sites"
            :navigator-open="navigatorOpen"
            compact
            @update:city="setCity"
            @update:barangay="setBarangay"
            @toggle-navigator="toggleNavigator"
            @clear="clearLocation"
          />
        </div>

        <div class="d-flex align-items-center gap-2 ms-auto">
          <!-- Base layer -->
          <div class="d-inline-flex align-items-center gap-1.5">
            <button
              type="button"
              class="btn btn-sm rounded-3 px-3 py-1 fw-medium text-nowrap d-inline-flex align-items-center gap-1.5 shadow-xs"
              :class="baseLayerMode === 'street' ? 'btn-primary text-white shadow-sm' : 'btn-light border text-secondary bg-body-tertiary'"
              @click="setBaseLayer('street')"
            >
              <i class="pi pi-map" style="font-size: 0.75rem;"></i>
              <span>Street</span>
            </button>
            <button
              type="button"
              class="btn btn-sm rounded-3 px-3 py-1 fw-medium text-nowrap d-inline-flex align-items-center gap-1.5 shadow-xs"
              :class="baseLayerMode === 'satellite' ? 'btn-primary text-white shadow-sm' : 'btn-light border text-secondary bg-body-tertiary'"
              @click="setBaseLayer('satellite')"
            >
              <i class="pi pi-globe" style="font-size: 0.75rem;"></i>
              <span>Satellite</span>
            </button>
          </div>

          <Button
            class="p-button-secondary p-button-sm p-button-outlined shadow-xs toolbar-icon-btn rounded-3"
            v-tooltip.bottom="'Reload locations'"
            :loading="isLoading"
            aria-label="Reload locations"
            @click="loadData"
          >
            <i v-if="!isLoading" class="pi pi-refresh"></i>
          </Button>
        </div>
      </div>

      <!-- Unplottable rows notice -->
      <div v-if="unmappedRows.length && showUnmappedNote" class="alert alert-warning d-flex align-items-start gap-2 py-2 px-3 mb-0 small rounded-3">
        <i class="pi pi-map-marker mt-1 text-warning"></i>
        <div class="flex-grow-1">
          <strong>{{ unmappedRows.length }} location{{ unmappedRows.length === 1 ? '' : 's' }}</strong> without valid coordinates cannot be plotted on the map:
          <span class="text-body fw-medium">{{ unmappedRows.map(r => r.lcpnap || `record #${r.id}`).slice(0, 5).join(', ') }}{{ unmappedRows.length > 5 ? ` and ${unmappedRows.length - 5} more` : '' }}</span>.
          <router-link to="/lcp-nap-locations/records" class="fw-semibold text-primary text-decoration-underline ms-1">Open records to add pin</router-link>
        </div>
        <button type="button" class="btn-close btn-sm mt-1" aria-label="Dismiss" @click="showUnmappedNote = false"></button>
      </div>

      <!-- Site list + map -->
      <!-- <div class="d-flex flex-column flex-md-row gap-3"> -->
      <!-- Gene - Dec, 13, 2026: dock Areas inline on tablet/desktop and resize Leaflet after sidebar collapse -->
      <div class="d-flex flex-column flex-md-row gap-3 align-items-start">
        <!--
        <LocationNavigatorPanel
          v-model:open="navigatorOpen"
          :city="selectedCity"
          :barangay="selectedBarangay"
          :extra-rows="sites"
          :drawer-only="true"
          @select="onSelectLocation"
          @clear="clearLocation"
        />
        -->
        <LocationNavigatorPanel
          v-model:open="navigatorOpen"
          :city="selectedCity"
          :barangay="selectedBarangay"
          :extra-rows="sites"
          @select="onSelectLocation"
          @clear="clearLocation"
        />
        <!-- Site list: every lcpnap, searchable; clicking one flies the map
             to it and opens the same detail drawer a marker click does -->
        <div class="lnm-site-list border rounded-3">
          <div class="lnm-site-list-head">
            <span class="lnm-legend-title p-0">
              <i class="pi pi-list" style="font-size: 0.7rem;"></i>
              Sites
              <span v-if="sites.length" class="lnm-legend-count">{{ listMode === 'group' ? filteredGroups.length : filteredListSites.length }}</span>
            </span>
            <!-- Two views of the same list: every site flat, or the LCP groups
                 with a site counter each -->
            <div class="lnm-group-tabs mt-2">
              <button
                type="button"
                class="lnm-group-tab"
                :class="{ active: listMode === 'all' }"
                @click="listMode = 'all'"
              >
                All
              </button>
              <button
                type="button"
                class="lnm-group-tab"
                :class="{ active: listMode === 'group' }"
                @click="listMode = 'group'"
              >
                Group
              </button>
            </div>
            <div class="position-relative mt-2">
              <i class="pi pi-search lnm-search-icon"></i>
              <input
                v-model="listQuery"
                type="text"
                class="form-control form-control-sm lnm-search-input"
                :placeholder="listMode === 'group' ? 'Search LCP group' : 'Search LCP, NAP, street...'"
                @keydown.esc="listQuery = ''"
              />
              <button
                v-if="listQuery.trim()"
                type="button"
                class="btn btn-sm position-absolute end-0 top-50 translate-middle-y p-1 me-1 text-secondary border-0 bg-transparent shadow-none"
                style="line-height: 1; z-index: 5;"
                @click="listQuery = ''"
                title="Clear search"
              >
                <i class="pi pi-times" style="font-size: 0.65rem;"></i>
              </button>
            </div>
          </div>
          <div ref="listBody" class="lnm-site-list-body">
            <!-- All: one row per site -->
            <template v-if="listMode === 'all'">
              <button
                v-for="site in filteredListSites"
                :key="site.key"
                :data-site-key="site.key"
                type="button"
                class="lnm-site-item"
                :class="{ active: selectedSite?.key === site.key }"
                :title="`Zoom to ${site.name}`"
                @click="selectSite(site, { fly: true })"
              >
                <span class="lnm-color-dot" :style="{ background: site.color }"></span>
                <span class="text-truncate">{{ site.name }}</span>
                <i v-if="selectedSite?.key === site.key" class="pi pi-map-marker ms-auto" style="font-size: 0.65rem;"></i>
              </button>
              <div v-if="!filteredListSites.length" class="small text-secondary text-center py-3 px-2">
                {{ sites.length ? `No site matches "${listQuery.trim()}"` : 'No sites yet' }}
              </div>
            </template>

            <!-- Group: one row per LCP, counter on the right; clicking zooms
                 the map to that group's spread -->
            <template v-else>
              <button
                v-for="group in filteredGroups"
                :key="group.name"
                type="button"
                class="lnm-site-item"
                :title="`Zoom to ${group.name}`"
                @click="zoomToGroup(group)"
              >
                <span class="lnm-color-dot" :style="{ background: group.color }"></span>
                <span class="text-truncate">{{ group.name }}</span>
                <span class="lnm-legend-count ms-auto">{{ group.count }}</span>
              </button>
              <div v-if="!filteredGroups.length" class="small text-secondary text-center py-3 px-2">
                {{ sites.length ? `No group matches "${listQuery.trim()}"` : 'No sites yet' }}
              </div>
            </template>
          </div>
        </div>

        <!-- Map area -->
        <!-- <div class="position-relative lnm-map-shell rounded-3 overflow-hidden flex-grow-1"> -->
        <div class="position-relative lnm-map-shell rounded-3 overflow-hidden flex-grow-1 min-w-0 w-100">
          <div ref="mapContainer" class="lnm-map"></div>

        <!-- Loading overlay -->
        <div v-if="isLoading" class="lnm-overlay">
          <div class="spinner-border text-primary" role="status" style="width: 2rem; height: 2rem;"></div>
          <div class="small text-secondary mt-2">Loading locations…</div>
        </div>

        <!-- Error state -->
        <div v-else-if="error" class="lnm-overlay">
          <i class="pi pi-exclamation-triangle text-warning fs-3"></i>
          <div class="small text-secondary mt-2 text-center px-4">{{ error }}</div>
          <button type="button" class="btn btn-sm btn-primary mt-3" @click="loadData">Try again</button>
        </div>

        <!-- Empty state -->
        <div v-else-if="!sites.length" class="lnm-overlay">
          <i class="pi pi-map-marker text-secondary fs-3"></i>
          <div class="small text-secondary mt-2 text-center px-4">
            No sites have coordinates yet. Add a location record with coordinates to see it plotted here.
          </div>
        </div>

        <!-- Site detail drawer -->
        <transition name="lnm-drawer">
          <div v-if="selectedSite" class="lnm-drawer shadow-lg" :style="{ '--site-accent': selectedSite.color }">
            <!-- Accent stripe at top -->
            <div class="lnm-drawer-accent-bar" :style="{ background: selectedSite.color }"></div>

            <!-- Drawer Header -->
            <div class="lnm-drawer-header">
              <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
                <div class="d-flex align-items-center gap-1.5 flex-wrap">
                  <span class="lnm-node-badge" :style="{ '--badge-color': selectedSite.color }">
                    <span class="lnm-color-dot" :style="{ background: selectedSite.color }"></span>
                    <span class="fw-bold">{{ selectedSite.lcp || 'LCP Node' }}</span>
                  </span>
                  <span v-if="selectedSite.nap" class="badge rounded-pill bg-body-secondary text-body border px-2 py-1 small fw-semibold">
                    <i class="pi pi-box me-1" style="font-size: 0.65rem;"></i>{{ selectedSite.nap }}
                  </span>
                </div>

                <div class="d-flex align-items-center gap-1">
                  <button
                    type="button"
                    class="btn btn-sm rounded-circle text-secondary p-1 lnm-header-btn"
                    v-tooltip.bottom="'Recenter on map'"
                    aria-label="Recenter on map"
                    @click="selectSite(selectedSite, { fly: true })"
                  >
                    <i class="pi pi-compass" style="font-size: 0.85rem;"></i>
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm rounded-circle text-secondary p-1 lnm-header-btn"
                    aria-label="Close details"
                    @click="clearSelection"
                  >
                    <i class="pi pi-times" style="font-size: 0.85rem;"></i>
                  </button>
                </div>
              </div>

              <!-- Main Title -->
              <h5 class="fw-bold text-body mb-1 lh-sm">{{ selectedSite.name }}</h5>
              <div class="d-flex align-items-start gap-1.5 small text-secondary">
                <i class="pi pi-map-marker mt-0.5 text-primary flex-shrink-0" style="font-size: 0.75rem;"></i>
                <span class="text-truncate-2">
                  {{ [selectedSite.street, selectedSite.barangay ? `Brgy. ${selectedSite.barangay}` : '', selectedSite.city, selectedSite.region].filter(Boolean).join(', ') || 'No address on record' }}
                </span>
              </div>
            </div>

            <!-- Scrollable Content Body -->
            <div class="lnm-drawer-body flex-grow-1 overflow-y-auto d-flex flex-column gap-3 py-3">
              
              <!-- Quick Stats Grid: Capacity & Coordinates -->
              <div class="row g-2">
                <!-- Port Capacity -->
                <div class="col-6">
                  <div class="lnm-metric-card h-100 p-2.5 rounded-3 border bg-body-tertiary d-flex flex-column justify-content-between">
                    <div class="d-flex align-items-center justify-content-between mb-1">
                      <span class="small text-secondary fw-semibold">Capacity</span>
                      <div class="lnm-metric-icon rounded-2 d-flex align-items-center justify-content-center bg-primary bg-opacity-10 text-primary">
                        <i class="pi pi-share-alt" style="font-size: 0.75rem;"></i>
                      </div>
                    </div>
                    <div class="d-flex align-items-baseline gap-1">
                      <span class="fs-5 fw-bold text-body">{{ selectedSite.portTotal ?? '—' }}</span>
                      <span class="small text-secondary">ports</span>
                    </div>
                  </div>
                </div>

                <!-- GPS Coordinates with 1-click copy -->
                <div class="col-6">
                  <div
                    class="lnm-metric-card h-100 p-2.5 rounded-3 border bg-body-tertiary d-flex flex-column justify-content-between cursor-pointer"
                    v-tooltip.bottom="copied ? 'Copied to clipboard!' : 'Click to copy coordinates'"
                    @click="copyCoordinates"
                  >
                    <div class="d-flex align-items-center justify-content-between mb-1">
                      <span class="small text-secondary fw-semibold">Coordinates</span>
                      <div class="lnm-metric-icon rounded-2 d-flex align-items-center justify-content-center" :class="copied ? 'bg-success bg-opacity-10 text-success' : 'bg-primary bg-opacity-10 text-primary'">
                        <i :class="copied ? 'pi pi-check' : 'pi pi-copy'" style="font-size: 0.75rem;"></i>
                      </div>
                    </div>
                    <div>
                      <div class="small fw-semibold font-monospace text-body text-truncate">
                        {{ selectedSite.lat.toFixed(5) }}, {{ selectedSite.lng.toFixed(5) }}
                      </div>
                      <span class="badge bg-opacity-10 p-0 text-success small fw-medium" v-if="copied">Copied!</span>
                      <span class="small text-secondary text-opacity-75" v-else>WGS84 Pin</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Master Entity Links -->
              <div class="d-flex flex-column gap-2">
                <div class="small fw-bold text-secondary text-uppercase tracking-wider" style="font-size: 0.7rem;">Plant Hierarchy</div>
                <div class="d-flex flex-column gap-1.5">
                  <!-- LCP Master Entity -->
                  <div class="lnm-entity-box p-2 rounded-3 border d-flex align-items-center justify-content-between gap-2">
                    <div class="d-flex align-items-center gap-2 overflow-hidden">
                      <div class="lnm-entity-icon rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" :style="{ background: selectedSite.color + '22', color: selectedSite.color }">
                        <i class="pi pi-server" style="font-size: 0.75rem;"></i>
                      </div>
                      <div class="overflow-hidden">
                        <div class="small text-secondary lh-1" style="font-size: 0.7rem;">LCP Cabinet</div>
                        <div class="fw-semibold text-body text-truncate small mt-0.5">{{ selectedSite.lcp || 'Unassigned' }}</div>
                      </div>
                    </div>
                    <span v-if="selectedSite.lcpRecord" class="badge rounded-pill bg-success bg-opacity-10 text-success flex-shrink-0" :title="selectedSite.lcpRecord.description || ''">
                      <i class="pi pi-link me-1" style="font-size: 0.6rem;"></i>#{{ selectedSite.lcpRecord.id }}
                    </span>
                    <span v-else class="badge rounded-pill bg-warning bg-opacity-10 text-warning flex-shrink-0" title="Not linked in LCP master list">
                      Unlinked
                    </span>
                  </div>

                  <!-- NAP Master Entity -->
                  <div class="lnm-entity-box p-2 rounded-3 border d-flex align-items-center justify-content-between gap-2">
                    <div class="d-flex align-items-center gap-2 overflow-hidden">
                      <div class="lnm-entity-icon rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 bg-secondary bg-opacity-10 text-secondary">
                        <i class="pi pi-box" style="font-size: 0.75rem;"></i>
                      </div>
                      <div class="overflow-hidden">
                        <div class="small text-secondary lh-1" style="font-size: 0.7rem;">NAP Enclosure</div>
                        <div class="fw-semibold text-body text-truncate small mt-0.5">{{ selectedSite.nap || 'Unassigned' }}</div>
                      </div>
                    </div>
                    <span v-if="selectedSite.napRecord" class="badge rounded-pill bg-success bg-opacity-10 text-success flex-shrink-0" :title="selectedSite.napRecord.description || ''">
                      <i class="pi pi-link me-1" style="font-size: 0.6rem;"></i>#{{ selectedSite.napRecord.id }}
                    </span>
                    <span v-else class="badge rounded-pill bg-warning bg-opacity-10 text-warning flex-shrink-0" title="Not linked in NAP master list">
                      Unlinked
                    </span>
                  </div>
                </div>
              </div>

              <!-- Structured Location Details -->
              <div class="lnm-address-card p-2.5 rounded-3 border bg-body-tertiary">
                <div class="d-flex align-items-center justify-content-between mb-1.5">
                  <span class="small fw-bold text-secondary text-uppercase tracking-wider" style="font-size: 0.7rem;">Physical Address</span>
                  <i class="pi pi-building text-secondary" style="font-size: 0.75rem;"></i>
                </div>
                <div class="d-flex flex-column gap-1 small">
                  <div v-if="selectedSite.street" class="d-flex align-items-start gap-2">
                    <span class="text-secondary flex-shrink-0" style="min-width: 62px;">Street:</span>
                    <span class="text-body fw-medium text-break">{{ selectedSite.street }}</span>
                  </div>
                  <div v-if="selectedSite.barangay" class="d-flex align-items-start gap-2">
                    <span class="text-secondary flex-shrink-0" style="min-width: 62px;">Barangay:</span>
                    <span class="text-body fw-medium">{{ selectedSite.barangay }}</span>
                  </div>
                  <div v-if="selectedSite.city" class="d-flex align-items-start gap-2">
                    <span class="text-secondary flex-shrink-0" style="min-width: 62px;">City/Mun:</span>
                    <span class="text-body fw-medium">{{ selectedSite.city }}</span>
                  </div>
                  <div v-if="selectedSite.region" class="d-flex align-items-start gap-2">
                    <span class="text-secondary flex-shrink-0" style="min-width: 62px;">Province:</span>
                    <span class="text-body fw-medium">{{ selectedSite.region }}</span>
                  </div>
                  <div v-if="!selectedSite.street && !selectedSite.barangay && !selectedSite.city && !selectedSite.region" class="text-secondary fst-italic">
                    No physical address registered.
                  </div>
                </div>
              </div>

              <!-- Photos Gallery -->
              <div>
                <div class="d-flex align-items-center justify-content-between mb-2">
                  <span class="small fw-bold text-secondary text-uppercase tracking-wider" style="font-size: 0.7rem;">Site Photos ({{ selectedSite.photos.length }})</span>
                  <span v-if="selectedSite.photos.length" class="small text-muted" style="font-size: 0.7rem;">Click to preview</span>
                </div>

                <div v-if="selectedSite.photos.length" class="row g-2">
                  <div v-for="photo in selectedSite.photos" :key="photo.label" class="col-4">
                    <div
                      v-if="photo.url"
                      class="lnm-photo-card rounded-3 overflow-hidden border position-relative cursor-pointer"
                      @click="openPhotoPreview(photo)"
                    >
                      <img :src="photo.url" :alt="photo.label" loading="lazy" class="w-100 h-100 object-fit-cover" />
                      <div class="lnm-photo-overlay d-flex align-items-center justify-content-center">
                        <i class="pi pi-eye text-white" style="font-size: 0.9rem;"></i>
                      </div>
                      <div class="lnm-photo-tag position-absolute bottom-0 start-0 end-0 px-1 py-0.5 text-center small text-white text-truncate">
                        {{ photo.label }}
                      </div>
                    </div>
                    <div v-else class="lnm-photo-card rounded-3 border border-dashed d-flex flex-column align-items-center justify-content-center p-1 text-center text-secondary bg-body-tertiary">
                      <i class="pi pi-image text-muted mb-1" style="font-size: 0.85rem;"></i>
                      <span class="small lh-1 text-truncate w-100" style="font-size: 0.65rem;" :title="photo.path">{{ photo.label }}</span>
                    </div>
                  </div>
                </div>
                <div v-else class="p-2.5 rounded-3 border border-dashed text-center text-secondary small bg-body-tertiary">
                  <i class="pi pi-camera me-1"></i> No photos attached
                </div>
              </div>

              <!-- Audit Trail Info -->
              <div class="d-flex align-items-center gap-1.5 text-secondary small pt-1 border-top" style="font-size: 0.72rem;">
                <i class="pi pi-history" style="font-size: 0.7rem;"></i>
                <span class="text-truncate">Updated {{ formatDate(selectedSite.modifiedDate) }}<span v-if="selectedSite.modifiedBy"> by {{ selectedSite.modifiedBy }}</span></span>
              </div>
            </div>

            <!-- Drawer Footer Actions -->
            <div class="lnm-drawer-footer d-flex flex-column gap-2 mt-auto">
              <!-- Primary Actions: Google Maps & Street View -->
              <div class="row g-2">
                <div class="col-6">
                  <a
                    class="btn btn-sm btn-primary rounded-3 w-100 d-inline-flex align-items-center justify-content-center gap-1.5 shadow-xs fw-semibold py-1.5"
                    :href="`https://www.google.com/maps/dir/?api=1&destination=${selectedSite.lat},${selectedSite.lng}`"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <i class="pi pi-directions" style="font-size: 0.8rem;"></i>
                    <span>Directions</span>
                  </a>
                </div>
                <div class="col-6">
                  <a
                    class="btn btn-sm btn-outline-secondary rounded-3 w-100 d-inline-flex align-items-center justify-content-center gap-1.5 shadow-xs fw-semibold py-1.5"
                    :href="`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${selectedSite.lat},${selectedSite.lng}`"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <i class="pi pi-eye" style="font-size: 0.8rem;"></i>
                    <span>Street View</span>
                  </a>
                </div>
              </div>

              <!-- Secondary Action: Open Table -->
              <router-link
                :to="{ path: '/lcp-nap-locations/records', query: { search: selectedSite.name } }"
                class="btn btn-sm btn-light border text-secondary bg-body-tertiary rounded-3 d-inline-flex align-items-center justify-content-center gap-1.5 shadow-xs text-decoration-none fw-medium py-1.5"
              >
                <i class="pi pi-table" style="font-size: 0.75rem;"></i>
                <span>Open in Records Table</span>
              </router-link>
            </div>
          </div>
        </transition>
        </div>
      </div>
    </div>

    <!-- Photo Lightbox Modal Dialog -->
    <Dialog
      v-model:visible="previewVisible"
      modal
      :header="activePreviewPhoto?.label || 'Site Photo Preview'"
      :style="{ width: '90vw', maxWidth: '720px' }"
      class="lnm-preview-dialog rounded-4"
    >
      <div class="d-flex flex-column gap-3 text-center">
        <!-- Photo Container -->
        <div class="position-relative bg-dark bg-opacity-10 rounded-3 overflow-hidden d-flex align-items-center justify-content-center p-1" style="min-height: 280px; max-height: 58vh;">
          <img
            v-if="activePreviewPhoto?.url"
            :src="activePreviewPhoto.url"
            :alt="activePreviewPhoto.label"
            class="img-fluid rounded-3 object-fit-contain w-100"
            style="max-height: 56vh;"
          />
        </div>

        <!-- Photo Selector if multiple photos -->
        <div v-if="selectedSite && selectedSite.photos.length > 1" class="d-flex align-items-center justify-content-center gap-2 flex-wrap">
          <button
            v-for="p in selectedSite.photos.filter(p => p.url)"
            :key="p.label"
            type="button"
            class="btn btn-sm rounded-pill px-3 py-1 fw-medium"
            :class="activePreviewPhoto?.label === p.label ? 'btn-primary text-white shadow-xs' : 'btn-outline-secondary'"
            @click="activePreviewPhoto = p"
          >
            {{ p.label }}
          </button>
        </div>

        <!-- EXIF metadata toggle & viewer -->
        <div v-if="activePreviewPhoto?.url" class="text-start">
          <div class="d-flex align-items-center justify-content-between border-top pt-2">
            <button
              type="button"
              class="btn btn-sm btn-link text-decoration-none p-0 text-secondary d-inline-flex align-items-center gap-1.5"
              @click="showExif = !showExif"
            >
              <i class="pi pi-camera" style="font-size: 0.8rem;"></i>
              <span>{{ showExif ? 'Hide Camera & GPS Info' : 'Inspect Camera & GPS Info (EXIF)' }}</span>
              <i :class="showExif ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" style="font-size: 0.65rem;"></i>
            </button>
            <!--
            <a
              :href="activePreviewPhoto.url"
              target="_blank"
              rel="noopener noreferrer"
              class="small text-primary text-decoration-none d-inline-flex align-items-center gap-1"
            >
              <span>Full Resolution</span>
              <i class="pi pi-external-link" style="font-size: 0.7rem;"></i>
            </a>
            -->
            <!-- Gene - Oct 23, 2026: Safe tab opening and download buttons using openImageInNewTab and downloadImage supporting base64 data URIs -->
            <div class="d-flex align-items-center gap-2">
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1 py-0.5 px-2"
                @click="downloadImage(activePreviewPhoto.url, activePreviewPhoto.label)"
              >
                <i class="pi pi-download" style="font-size: 0.7rem;"></i>
                <span>Download</span>
              </button>
              <button
                type="button"
                class="btn btn-sm btn-link text-decoration-none p-0 text-primary d-inline-flex align-items-center gap-1"
                @click="openImageInNewTab(activePreviewPhoto.url)"
              >
                <span>Full Resolution</span>
                <i class="pi pi-external-link" style="font-size: 0.7rem;"></i>
              </button>
            </div>
          </div>
          <ExifPanel v-if="showExif" :src="activePreviewPhoto.url" />
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import { LcpNapLocationService, parseCoordinates } from '../services/lcpNapLocations'
import { useTheme } from '../composables/useTheme'
import ExifPanel from '../components/ExifPanel.vue'
// Gene - Dec, 13, 2026: City/Town -> Barangay filter controls and Areas drawer for map view
import LocationFilterControls from '../components/LocationFilterControls.vue'
import LocationNavigatorPanel from '../components/LocationNavigatorPanel.vue'
import { useLocationFilter } from '../composables/useLocationFilter'
import { matchesLocationFilter } from '../utils/locationCatalog'
// Gene - Oct 23, 2026: Import image actions for LcpNapMap photo handling including blobToDataUrl
import { openImageInNewTab, downloadImage, unwrapApiPayload, fileResultToDataUrl, getDirectImageUrl, blobToDataUrl } from '../utils/imageActions'
// Gene - Nov, 27, 2026: Import shared Leaflet map helpers and dateTime formatter (Phase 1 modular refactor)
import {
  FALLBACK_MAP_CENTER,
  escapeHtml,
  applyLeafletBaseLayer,
  lcpHslColor
} from '../utils/leafletMapHelpers'
import { formatDateTime } from '../utils/formatters'

const { isDark } = useTheme()
const route = useRoute()
const router = useRouter()

// Gene - Dec, 13, 2026: City/Town -> Barangay filter and URL query sync for LCP NAP Map
const {
  selectedCity,
  selectedBarangay,
  navigatorOpen,
  hasLocationFilter,
  setCity,
  setBarangay,
  selectLocation,
  clearLocation,
  toggleNavigator
} = useLocationFilter({ route, router, syncUrl: true, defaultNavigatorOpen: false })

const onSelectLocation = ({ city, barangay }) => {
  selectLocation(city, barangay)
}

const mapContainer = ref(null)
const listBody = ref(null)
const isLoading = ref(true)
const error = ref(null)
const sites = ref([])
const unmappedRows = ref([])
const showUnmappedNote = ref(true)
const selectedSite = ref(null)
const baseLayerMode = ref('street')
const copied = ref(false)
const previewVisible = ref(false)
const activePreviewPhoto = ref(null)
const showExif = ref(false)

const openPhotoPreview = (photo) => {
  activePreviewPhoto.value = photo
  previewVisible.value = true
  showExif.value = false
}

let map = null
let clusterGroup = null
let activeBaseLayer = null
let resizeObserver = null
let mapResizeTimer = null

// Gene - Dec, 13, 2026: invalidate Leaflet size after sidebar/panel transition when Areas toggles
watch(navigatorOpen, () => {
  clearTimeout(mapResizeTimer)
  mapResizeTimer = setTimeout(() => {
    if (map) map.invalidateSize()
  }, 280)
})
const markersByKey = new Map()
const siteByKey = new Map()

// Binangonan, Rizal — the network's home turf; only shown before data arrives
// const FALLBACK_CENTER = [14.4655, 121.1922]
// Gene - Nov, 27, 2026: Use shared FALLBACK_MAP_CENTER, applyLeafletBaseLayer, lcpHslColor, and escapeHtml helpers
const FALLBACK_CENTER = FALLBACK_MAP_CENTER

// ---------------------------------------------------------------------------
// Base layers. All keyless: Carto for street (light + dark variants so the map
// follows the console theme), Esri World Imagery for the satellite view field
// techs use to find an actual pole or wall.
// ---------------------------------------------------------------------------
// const TILE_LAYERS = {
//   streetLight: { ... },
//   streetDark: { ... },
//   satellite: { ... }
// }
//
// const resolveTileLayer = () => {
//   if (baseLayerMode.value === 'satellite') return TILE_LAYERS.satellite
//   return isDark.value ? TILE_LAYERS.streetDark : TILE_LAYERS.streetLight
// }
//
// const applyBaseLayer = () => {
//   if (!map) return
//   const def = resolveTileLayer()
//   if (activeBaseLayer) map.removeLayer(activeBaseLayer)
//   activeBaseLayer = L.tileLayer(def.url, def.options).addTo(map)
// }
const applyBaseLayer = () => {
  activeBaseLayer = applyLeafletBaseLayer({
    L,
    map,
    currentLayer: activeBaseLayer,
    mode: baseLayerMode.value,
    isDark: isDark.value
  })
}

const setBaseLayer = (mode) => {
  baseLayerMode.value = mode
  applyBaseLayer()
}

watch(isDark, () => applyBaseLayer())

// ---------------------------------------------------------------------------
// Marker identity: each LCP gets a stable hue so every NAP hanging off the same
// cabinet reads as one family at a glance. Golden-angle spacing keeps ~250 LCPs
// visually distinct without a lookup table.
// ---------------------------------------------------------------------------
// const lcpHue = (lcpName) => {
//   const digits = String(lcpName || '').replace(/\D/g, '')
//   let seed = digits ? Number(digits) : 0
//   if (!seed) {
//     for (const ch of String(lcpName || '')) seed = (seed * 31 + ch.charCodeAt(0)) % 100000
//   }
//   return Math.round((seed * 137.508) % 360)
// }
// const lcpColor = (lcpName) => `hsl(${lcpHue(lcpName)}, 62%, 44%)`
const lcpColor = lcpHslColor

const napShortLabel = (napName) => {
  const digits = String(napName || '').replace(/\D/g, '')
  return digits ? String(Number(digits)) : '?'
}

// Marker HTML is built as a string, so anything coming from the API has to be
// escaped before it lands in it.
// const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({
//   '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
// }[ch]))

// The selected pin carries its own name tag and a pulsing halo — picking a row
// in the list has to point at one pin unambiguously, not just tint it.
const siteIcon = (site, selected = false) => L.divIcon({
  className: 'lnm-marker-wrap',
  html: `
    <div class="lnm-marker${selected ? ' lnm-marker-selected' : ''}" style="--mk:${site.color}">
      ${selected ? '<span class="lnm-marker-halo"></span>' : ''}
      <span class="lnm-marker-chip">${escapeHtml(napShortLabel(site.nap))}</span>
      <span class="lnm-marker-tip"></span>
      ${selected ? `<span class="lnm-marker-label">${escapeHtml(site.name)}</span>` : ''}
    </div>`,
  iconSize: [34, 42],
  iconAnchor: [17, 40],
  tooltipAnchor: [0, -40]
})

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------
const normalizeName = (name) => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ')

/*
const buildPhotos = (row) => {
  const entries = [
    { label: 'Enclosure', path: row.image },
    { label: 'Enclosure 2', path: row.image2 },
    { label: 'Reading', path: row.readingImage }
  ]
  return entries
    .filter(e => e.path && String(e.path).trim())
    .map(e => ({
      ...e,
      // Only absolute URLs are renderable; bare storage paths (SharePoint-style
      // attachment references) are shown as labeled references instead of
      // broken <img> tags.
      url: /^(https?:\/\/|data:)/i.test(String(e.path).trim()) ? String(e.path).trim() : null
    }))
}
*/
/*
// Gene - Oct 23, 2026: Safely extract photo paths and labels from row.image/image2/readingImage supporting objects and server strings
const buildPhotos = (row) => {
  const entries = [
    { label: 'Enclosure', path: (typeof row.image === 'object' && row.image ? (row.image.fileName || 'enclosure.jpg') : row.image) },
    { label: 'Enclosure 2', path: (typeof row.image2 === 'object' && row.image2 ? (row.image2.fileName || 'enclosure2.jpg') : row.image2) },
    { label: 'Reading', path: (typeof row.readingImage === 'object' && row.readingImage ? (row.readingImage.fileName || 'reading.jpg') : row.readingImage) }
  ]
  return entries
    .filter(e => e.path && typeof e.path === 'string' && e.path.trim())
    .map(e => ({
      ...e,
      url: /^(https?:\/\/|data:)/i.test(String(e.path).trim()) ? String(e.path).trim() : null
    }))
}
*/
// Gene - Oct 23, 2026: Enhanced buildPhotos to resolve Google Drive URLs via getDirectImageUrl and safely handle image metadata objects
const buildPhotos = (row) => {
  const entries = [
    { label: 'Enclosure', path: (typeof row.image === 'object' && row.image ? (row.image.fileName || 'enclosure.jpg') : row.image) },
    { label: 'Enclosure 2', path: (typeof row.image2 === 'object' && row.image2 ? (row.image2.fileName || 'enclosure2.jpg') : row.image2) },
    { label: 'Reading', path: (typeof row.readingImage === 'object' && row.readingImage ? (row.readingImage.fileName || 'reading.jpg') : row.readingImage) }
  ]
  return entries
    .filter(e => e.path && typeof e.path === 'string' && e.path.trim())
    .map(e => {
      const direct = getDirectImageUrl(e.path)
      return {
        ...e,
        url: direct || (/^(https?:\/\/|data:)/i.test(String(e.path).trim()) ? String(e.path).trim() : null)
      }
    })
}

const loadData = async () => {
  isLoading.value = true
  error.value = null
  try {
    const [locations, lcps, naps] = await Promise.all([
      LcpNapLocationService.getLocations(),
      LcpNapLocationService.getLcps().catch(() => []),
      LcpNapLocationService.getNaps().catch(() => [])
    ])

    const lcpByName = new Map((Array.isArray(lcps) ? lcps : []).map(r => [normalizeName(r.name), r]))
    const napByName = new Map((Array.isArray(naps) ? naps : []).map(r => [normalizeName(r.name), r]))

    const rows = Array.isArray(locations) ? locations : []
    const mapped = []
    const unmapped = []

    rows.forEach(row => {
      const coords = parseCoordinates(row.coordinates)
      if (!coords) {
        unmapped.push(row)
        return
      }
      // mapped.push({
      //   key: `loc-${row.id}`,
      //   id: row.id,
      //   name: row.lcpnap || `${row.lcp || ''} ${row.nap || ''}`.trim() || `Location #${row.id}`,
      //   lcp: row.lcp || '',
      //   nap: row.nap || '',
      //   lcpRecord: lcpByName.get(normalizeName(row.lcp)) || null,
      //   napRecord: napByName.get(normalizeName(row.nap)) || null,
      //   portTotal: row.portTotal ?? null,
      //   lat: coords.lat,
      //   lng: coords.lng,
      //   street: row.street || '',
      //   barangay: row.barangay || '',
      //   city: row.city || '',
      //   region: row.region || '',
      //   modifiedBy: row.modifiedBy || row.userEmail || '',
      //   modifiedDate: row.modifiedDate || null,
      //   photos: buildPhotos(row),
      //   color: lcpColor(row.lcp)
      // })
      // Gene - Dec, 12, 2026: track raw photo flags so photo-less sites do not fire 404 image requests
      mapped.push({
        key: `loc-${row.id}`,
        id: row.id,
        name: row.lcpnap || `${row.lcp || ''} ${row.nap || ''}`.trim() || `Location #${row.id}`,
        lcp: row.lcp || '',
        nap: row.nap || '',
        lcpRecord: lcpByName.get(normalizeName(row.lcp)) || null,
        napRecord: napByName.get(normalizeName(row.nap)) || null,
        portTotal: row.portTotal ?? null,
        lat: coords.lat,
        lng: coords.lng,
        street: row.street || '',
        barangay: row.barangay || '',
        city: row.city || '',
        region: row.region || '',
        modifiedBy: row.modifiedBy || row.userEmail || '',
        modifiedDate: row.modifiedDate || null,
        photos: buildPhotos(row),
        hasImage: Boolean(row.image && (typeof row.image === 'object' || String(row.image).trim())),
        hasImage2: Boolean(row.image2 && (typeof row.image2 === 'object' || String(row.image2).trim())),
        hasReadingImage: Boolean(row.readingImage && (typeof row.readingImage === 'object' || String(row.readingImage).trim())),
        color: lcpColor(row.lcp)
      })
    })

    sites.value = mapped
    unmappedRows.value = unmapped
    showUnmappedNote.value = unmapped.length > 0
    selectedSite.value = null
    renderMarkers()
  } catch (err) {
    error.value = err?.message || 'Could not load LCP NAP locations. Check the connection and try again.'
    sites.value = []
    unmappedRows.value = []
  } finally {
    isLoading.value = false
  }
}

// ---------------------------------------------------------------------------
// Derived views
// ---------------------------------------------------------------------------
// Gene - Dec, 13, 2026: filter plotted map sites, stats, and sidebar list by selected City/Town -> Barangay
const locationFilteredSites = computed(() => {
  if (!hasLocationFilter.value) return sites.value
  return sites.value.filter(s =>
    matchesLocationFilter(s, { city: selectedCity.value, barangay: selectedBarangay.value })
  )
})

// const totalPorts = computed(() => sites.value.reduce((sum, s) => sum + (Number(s.portTotal) || 0), 0))
const totalPorts = computed(() => locationFilteredSites.value.reduce((sum, s) => sum + (Number(s.portTotal) || 0), 0))

const lcpGroups = computed(() => {
  const groups = new Map()
  locationFilteredSites.value.forEach(site => {
    const name = site.lcp || 'Ungrouped'
    if (!groups.has(name)) groups.set(name, { name, color: site.color, count: 0, sites: [] })
    const g = groups.get(name)
    g.count += 1
    g.sites.push(site)
  })
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
})

const listQuery = ref('')
const listMode = ref('all') // 'all' = every site | 'group' = LCP groups with counts

const filteredListSites = computed(() => {
  const q = listQuery.value.trim().toLowerCase()
  const base = locationFilteredSites.value
  const list = q
    ? base.filter(s => [s.name, s.lcp, s.nap, s.street, s.barangay, s.city, s.region].some(v => String(v || '').toLowerCase().includes(q)))
    : base
  return [...list].sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }))
})

const filteredGroups = computed(() => {
  const q = listQuery.value.trim().toLowerCase()
  if (!q) return lcpGroups.value
  return lcpGroups.value.filter(g => String(g.name).toLowerCase().includes(q))
})

// ---------------------------------------------------------------------------
// Map lifecycle
// ---------------------------------------------------------------------------
const renderMarkers = () => {
  if (!map || !clusterGroup) return
  clusterGroup.clearLayers()
  markersByKey.clear()
  siteByKey.clear()
  styledKey = null

  const plotted = locationFilteredSites.value
  plotted.forEach(site => {
    siteByKey.set(site.key, site)
    const marker = L.marker([site.lat, site.lng], { icon: siteIcon(site) })
    marker.bindTooltip(
      `<strong>${escapeHtml(site.name)}</strong>${site.portTotal != null ? ` · ${escapeHtml(site.portTotal)} ports` : ''}`,
      { direction: 'top', opacity: 0.95 }
    )
    marker.on('click', () => selectSite(site))
    markersByKey.set(site.key, marker)
    clusterGroup.addLayer(marker)
  })

  if (plotted.length) {
    const bounds = L.latLngBounds(plotted.map(s => [s.lat, s.lng]))
    map.fitBounds(bounds.pad(0.25), { maxZoom: 17 })
  }
}

watch([selectedCity, selectedBarangay], () => {
  if (selectedSite.value && !locationFilteredSites.value.some(s => s.key === selectedSite.value.key)) {
    selectedSite.value = null
  }
  renderMarkers()
})

// Which pin currently wears the selected icon, so a selection change only
// repaints the two pins that changed instead of all 1500-odd of them.
let styledKey = null

const refreshMarkerIcons = () => {
  const nextKey = selectedSite.value?.key || null
  const touched = new Set([styledKey, nextKey].filter(Boolean))
  touched.forEach(key => {
    const marker = markersByKey.get(key)
    const site = siteByKey.get(key)
    if (!marker || !site) return
    const selected = key === nextKey
    marker.setIcon(siteIcon(site, selected))
    // Keep the selected pin (and its name tag) above its neighbours.
    marker.setZIndexOffset(selected ? 1000 : 0)
  })
  styledKey = nextKey
}

/**
 * Zoom a picked site settles on: close enough to read the street it stands on,
 * and the zoom from which clustering is switched off so the pin is on its own.
 */
const SELECT_ZOOM = 17

/**
 * The detail drawer covers the right edge of the map, so centring a pin
 * dead-centre can park it underneath the drawer. Shift the map centre instead,
 * which leaves the pin in the free space beside it.
 */
const drawerCenterOffset = () => {
  const size = map.getSize()
  // Narrow screens: the drawer docks along the bottom, so lift the pin instead.
  if (size.x < 576) return [0, Math.min(size.y * 0.2, 130)]
  return [Math.min(392, Math.max(size.x - 24, 0)) / 2, 0]
}

/**
 * Centre the map on one site and land at SELECT_ZOOM. The zoom matters as much
 * as the centring: a pin swallowed by a cluster is not drawn at all, so panning
 * alone would leave the view on a cluster bubble instead of the site that was
 * just picked. Clustering is off from SELECT_ZOOM on, so arriving there always
 * leaves the pin standing on its own.
 */
const focusSite = (site, { animate = true } = {}) => {
  if (!map) return
  const zoom = Math.max(map.getZoom(), SELECT_ZOOM)
  const [dx, dy] = drawerCenterOffset()
  const center = map.unproject(map.project([site.lat, site.lng], zoom).add([dx, dy]), zoom)
  // The flight runs on requestAnimationFrame, which a backgrounded tab pauses —
  // jump straight to the site when the map isn't on screen.
  if (animate && !document.hidden) map.flyTo(center, zoom, { duration: 0.7 })
  else map.setView(center, zoom, { animate: false })
}

/** Scroll the sidebar to the site so list and map always agree on what's selected. */
const scrollListToSelection = (site) => {
  nextTick(() => {
    listBody.value
      ?.querySelector(`[data-site-key="${site.key}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
}

/*
const selectSite = (site, { fly = false } = {}) => {
  selectedSite.value = site
  copied.value = false
  refreshMarkerIcons()
  scrollListToSelection(site)
  if (fly) focusSite(site)
  else if (map) map.panTo([site.lat, site.lng])
}
*/
/*
// Gene - Oct 23, 2026: Fetch real site photos from GET /api/LCPNapLocations/{id}/GetLCPNAPLocationImages when a site is selected
const selectSite = (site, { fly = false } = {}) => {
  selectedSite.value = site
  copied.value = false
  refreshMarkerIcons()
  scrollListToSelection(site)
  if (fly) focusSite(site)
  else if (map) map.panTo([site.lat, site.lng])

  if (site && site.id) {
    LcpNapLocationService.getLcpNapLocationImages(site.id).then(res => {
      if (res && res.data) {
        const imgs = res.data
        const updatedPhotos = []
        if (imgs.image && imgs.image.fileContents) {
          updatedPhotos.push({
            label: 'Enclosure',
            path: imgs.image.fileDownloadName || 'enclosure.jpg',
            url: `data:${imgs.image.contentType || 'image/jpeg'};base64,${imgs.image.fileContents}`
          })
        }
        if (imgs.image2 && imgs.image2.fileContents) {
          updatedPhotos.push({
            label: 'Enclosure 2',
            path: imgs.image2.fileDownloadName || 'enclosure2.jpg',
            url: `data:${imgs.image2.contentType || 'image/jpeg'};base64,${imgs.image2.fileContents}`
          })
        }
        if (imgs.readingImage && imgs.readingImage.fileContents) {
          updatedPhotos.push({
            label: 'Reading',
            path: imgs.readingImage.fileDownloadName || 'reading.jpg',
            url: `data:${imgs.readingImage.contentType || 'image/jpeg'};base64,${imgs.readingImage.fileContents}`
          })
        }
        if (updatedPhotos.length > 0) {
          site.photos = updatedPhotos
          if (selectedSite.value && selectedSite.value.id === site.id) {
            selectedSite.value.photos = updatedPhotos
          }
        }
      }
    }).catch((err) => {
      console.log(`[LcpNapMap] No uploaded photos found for site #${site.id}:`, err)
    })
  }
}
*/
// Gene - Oct 23, 2026: Unwrap API response with unwrapApiPayload, use fileResultToDataUrl, and cache loaded site photos to avoid redundant network requests
const isFetchingSitePhotos = ref(false)

/*
const selectSite = (site, { fly = false } = {}) => {
  selectedSite.value = site
  copied.value = false
  refreshMarkerIcons()
  scrollListToSelection(site)
  if (fly) focusSite(site)
  else if (map) map.panTo([site.lat, site.lng])

  if (site && site.id && !site._photosLoaded) {
    isFetchingSitePhotos.value = true
    LcpNapLocationService.getLcpNapLocationImages(site.id).then(res => {
      const imgs = unwrapApiPayload(res)
      if (imgs && typeof imgs === 'object') {
        const updatedPhotos = []
        const enc1Url = fileResultToDataUrl(imgs.image)
        if (enc1Url) {
          updatedPhotos.push({
            label: 'Enclosure',
            path: imgs.image?.fileDownloadName || 'enclosure.jpg',
            url: enc1Url
          })
        }
        const enc2Url = fileResultToDataUrl(imgs.image2)
        if (enc2Url) {
          updatedPhotos.push({
            label: 'Enclosure 2',
            path: imgs.image2?.fileDownloadName || 'enclosure2.jpg',
            url: enc2Url
          })
        }
        const readingUrl = fileResultToDataUrl(imgs.readingImage)
        if (readingUrl) {
          updatedPhotos.push({
            label: 'Reading',
            path: imgs.readingImage?.fileDownloadName || 'reading.jpg',
            url: readingUrl
          })
        }
        if (updatedPhotos.length > 0) {
          site.photos = updatedPhotos
          site._photosLoaded = true
          if (selectedSite.value && selectedSite.value.id === site.id) {
            selectedSite.value.photos = updatedPhotos
          }
        }
      }
    }).catch((err) => {
      console.log(`[LcpNapMap] No uploaded photos found for site #${site.id}:`, err)
    }).finally(() => {
      isFetchingSitePhotos.value = false
    })
  }
}
*/
// Gene - Oct 23, 2026: Fetch LCP NAP photos using both GetLCPNAPLocationImages and GetReadingImage endpoints with fallback support
// const selectSite = (site, { fly = false } = {}) => {
//   selectedSite.value = site
//   copied.value = false
//   refreshMarkerIcons()
//   scrollListToSelection(site)
//   if (fly) focusSite(site)
//   else if (map) map.panTo([site.lat, site.lng])
//
//   if (site && site.id && !site._photosLoaded) {
//     isFetchingSitePhotos.value = true
//     LcpNapLocationService.getLcpNapLocationImages(site.id).then(async res => {
//       const imgs = unwrapApiPayload(res)
//       const updatedPhotos = []
//       if (imgs && typeof imgs === 'object') {
//         const enc1Url = fileResultToDataUrl(imgs.image)
//         if (enc1Url) {
//           updatedPhotos.push({
//             label: 'Enclosure',
//             path: imgs.image?.fileDownloadName || 'enclosure.jpg',
//             url: enc1Url
//           })
//         }
//         const enc2Url = fileResultToDataUrl(imgs.image2)
//         if (enc2Url) {
//           updatedPhotos.push({
//             label: 'Enclosure 2',
//             path: imgs.image2?.fileDownloadName || 'enclosure2.jpg',
//             url: enc2Url
//           })
//         }
//         let readingUrl = fileResultToDataUrl(imgs.readingImage)
//         if (!readingUrl) {
//           try {
//             const readingBlobRes = await LcpNapLocationService.getReadingImage(site.id)
//             if (readingBlobRes && readingBlobRes.data) {
//               readingUrl = await blobToDataUrl(readingBlobRes.data)
//             }
//           } catch (_) {}
//         }
//         if (readingUrl) {
//           updatedPhotos.push({
//             label: 'Reading',
//             path: imgs.readingImage?.fileDownloadName || 'reading.jpg',
//             url: readingUrl
//           })
//         }
//       } else {
//         try {
//           const readingBlobRes = await LcpNapLocationService.getReadingImage(site.id)
//           if (readingBlobRes && readingBlobRes.data) {
//             const readingUrl = await blobToDataUrl(readingBlobRes.data)
//             if (readingUrl) {
//               updatedPhotos.push({
//                 label: 'Reading',
//                 path: 'reading.jpg',
//                 url: readingUrl
//               })
//             }
//           }
//         } catch (_) {}
//       }
//       if (updatedPhotos.length > 0) {
//         site.photos = updatedPhotos
//         site._photosLoaded = true
//         if (selectedSite.value && selectedSite.value.id === site.id) {
//           selectedSite.value.photos = updatedPhotos
//         }
//       }
//     }).catch(async (err) => {
//       console.log(`[LcpNapMap] GetLCPNAPLocationImages error for site #${site.id}:`, err)
//       try {
//         const readingBlobRes = await LcpNapLocationService.getReadingImage(site.id)
//         if (readingBlobRes && readingBlobRes.data) {
//           const readingUrl = await blobToDataUrl(readingBlobRes.data)
//           if (readingUrl) {
//             const updatedPhotos = [{
//               label: 'Reading',
//               path: 'reading.jpg',
//               url: readingUrl
//             }]
//             site.photos = updatedPhotos
//             site._photosLoaded = true
//             if (selectedSite.value && selectedSite.value.id === site.id) {
//               selectedSite.value.photos = updatedPhotos
//             }
//           }
//         }
//       } catch (_) {}
//     }).finally(() => {
//       isFetchingSitePhotos.value = false
//     })
//   }
// }
// Gene - Dec, 12, 2026: skip reading and location photo requests when a site has no image paths
const selectSite = (site, { fly = false } = {}) => {
  selectedSite.value = site
  copied.value = false
  refreshMarkerIcons()
  scrollListToSelection(site)
  if (fly) focusSite(site)
  else if (map) map.panTo([site.lat, site.lng])

  if (site && site.id && !site._photosLoaded) {
    // Gene - Dec, 12, 2026: still check GetLCPNAPLocationImages (200) for disk-backed photos; only skip GetReadingImage 404s when hasReadingImage is false
    // const hasAnyServerPhoto = site.hasImage !== false || site.hasImage2 !== false || site.hasReadingImage !== false
    // if (!hasAnyServerPhoto && (!Array.isArray(site.photos) || site.photos.length === 0)) {
    //   site._photosLoaded = true
    //   return
    // }

    isFetchingSitePhotos.value = true
    LcpNapLocationService.getLcpNapLocationImages(site.id).then(async res => {
      const imgs = unwrapApiPayload(res)
      const updatedPhotos = []
      if (imgs && typeof imgs === 'object') {
        const enc1Url = fileResultToDataUrl(imgs.image)
        if (enc1Url) {
          updatedPhotos.push({
            label: 'Enclosure',
            path: imgs.image?.fileDownloadName || 'enclosure.jpg',
            url: enc1Url
          })
        }
        const enc2Url = fileResultToDataUrl(imgs.image2)
        if (enc2Url) {
          updatedPhotos.push({
            label: 'Enclosure 2',
            path: imgs.image2?.fileDownloadName || 'enclosure2.jpg',
            url: enc2Url
          })
        }
        let readingUrl = fileResultToDataUrl(imgs.readingImage)
        if (!readingUrl && site.hasReadingImage !== false) {
          try {
            const readingBlobRes = await LcpNapLocationService.getReadingImage(site.id)
            if (readingBlobRes && readingBlobRes.data) {
              readingUrl = await blobToDataUrl(readingBlobRes.data)
            }
          } catch (_) {}
        }
        if (readingUrl) {
          updatedPhotos.push({
            label: 'Reading',
            path: imgs.readingImage?.fileDownloadName || 'reading.jpg',
            url: readingUrl
          })
        }
      } else if (site.hasReadingImage !== false) {
        try {
          const readingBlobRes = await LcpNapLocationService.getReadingImage(site.id)
          if (readingBlobRes && readingBlobRes.data) {
            const readingUrl = await blobToDataUrl(readingBlobRes.data)
            if (readingUrl) {
              updatedPhotos.push({
                label: 'Reading',
                path: 'reading.jpg',
                url: readingUrl
              })
            }
          }
        } catch (_) {}
      }
      site._photosLoaded = true
      if (updatedPhotos.length > 0) {
        site.photos = updatedPhotos
        if (selectedSite.value && selectedSite.value.id === site.id) {
          selectedSite.value.photos = updatedPhotos
        }
      }
    }).catch(async (err) => {
      console.log(`[LcpNapMap] GetLCPNAPLocationImages error for site #${site.id}:`, err)
      if (site.hasReadingImage !== false) {
        try {
          const readingBlobRes = await LcpNapLocationService.getReadingImage(site.id)
          if (readingBlobRes && readingBlobRes.data) {
            const readingUrl = await blobToDataUrl(readingBlobRes.data)
            if (readingUrl) {
              const updatedPhotos = [{
                label: 'Reading',
                path: 'reading.jpg',
                url: readingUrl
              }]
              site.photos = updatedPhotos
              if (selectedSite.value && selectedSite.value.id === site.id) {
                selectedSite.value.photos = updatedPhotos
              }
            }
          }
        } catch (_) {}
      }
      site._photosLoaded = true
    }).finally(() => {
      isFetchingSitePhotos.value = false
    })
  }
}

const clearSelection = () => {
  selectedSite.value = null
  refreshMarkerIcons()
}

const zoomToGroup = (group) => {
  if (!map || !group.sites.length) return
  clearSelection()
  const bounds = L.latLngBounds(group.sites.map(s => [s.lat, s.lng]))
  map.fitBounds(bounds.pad(0.4), { maxZoom: 17 })
}

const copyCoordinates = async () => {
  if (!selectedSite.value) return
  try {
    await navigator.clipboard.writeText(`${selectedSite.value.lat}, ${selectedSite.value.lng}`)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1600)
  } catch {
    copied.value = false
  }
}

// const formatDate = (value) => {
//   if (!value) return 'unknown date'
//   const d = new Date(value)
//   if (isNaN(d.getTime())) return String(value)
//   return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
// }
// Gene - Nov, 27, 2026: Delegate date-time formatting to shared formatDateTime helper
const formatDate = (value) => formatDateTime(value)

onMounted(() => {
  map = L.map(mapContainer.value, {
    center: FALLBACK_CENTER,
    zoom: 13,
    minZoom: 4,
    maxZoom: 19,
    zoomControl: true,
    attributionControl: true
  })
  map.zoomControl.setPosition('topright')
  applyBaseLayer()

  clusterGroup = L.markerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    maxClusterRadius: 48,
    // From street-level zoom on, every site draws as its own pin. Clusters are
    // useful for reading density from far out, but at the zoom a selected site
    // lands on they would hide the very pin that was just picked.
    disableClusteringAtZoom: SELECT_ZOOM,
    // Uniform cluster color regardless of the LCP hues inside — counts read
    // instantly and the per-LCP colors stay meaningful on the leaf markers
    iconCreateFunction: (cluster) => L.divIcon({
      className: 'lnm-cluster-wrap',
      html: `<div class="lnm-cluster">${cluster.getChildCount()}</div>`,
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    })
  })
  map.addLayer(clusterGroup)

  resizeObserver = new ResizeObserver(() => map && map.invalidateSize())
  resizeObserver.observe(mapContainer.value)

  loadData()
})

onBeforeUnmount(() => {
  clearTimeout(mapResizeTimer)
  if (resizeObserver) resizeObserver.disconnect()
  if (map) {
    map.remove()
    map = null
  }
})
</script>

<style scoped>
.lnm-map-shell {
  height: clamp(480px, calc(100vh - 320px), 900px);
  background: var(--bs-tertiary-bg);
}

/*
.lnm-site-list {
  width: 240px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  height: clamp(480px, calc(100vh - 320px), 900px);
  background: var(--bs-body-bg);
  overflow: hidden;
}
*/
.lnm-site-list {
  width: clamp(190px, 20vw, 240px);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  height: clamp(480px, calc(100vh - 320px), 900px);
  background: var(--bs-body-bg);
  overflow: hidden;
}
@media (max-width: 767.98px) {
  .lnm-site-list {
    width: 100%;
    height: 220px;
  }
}
.lnm-site-list-head {
  padding: 0.6rem 0.7rem 0.5rem;
  border-bottom: 1px solid var(--bs-border-color);
}
.lnm-group-tabs {
  display: flex;
  gap: 0.3rem;
  overflow-x: auto;
  padding-bottom: 0.2rem;
  scrollbar-width: thin;
}
.lnm-group-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  flex-shrink: 0;
  padding: 0.2rem 0.6rem;
  border: 1px solid var(--bs-border-color);
  border-radius: 999px;
  background: var(--bs-tertiary-bg);
  color: var(--bs-secondary-color);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
  transition: all 0.15s ease-in-out;
}
.lnm-group-tab:hover {
  border-color: var(--bs-primary-border-subtle, #fdcfd3);
  color: var(--bs-primary, #e74c5a);
}
.lnm-group-tab.active {
  background: var(--bs-primary, #e74c5a);
  border-color: var(--bs-primary, #e74c5a);
  color: #fff;
}
.lnm-group-tab.active .lnm-color-dot {
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.6);
}
.lnm-site-list-head .lnm-legend-title {
  padding: 0;
}
.lnm-site-list-body {
  overflow-y: auto;
  padding: 0.35rem;
  flex-grow: 1;
}
.lnm-site-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.4rem 0.5rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--bs-body-color);
  font-size: 0.8rem;
  text-align: left;
}
.lnm-site-item:hover {
  background: var(--bs-tertiary-bg);
}
.lnm-site-item.active {
  background: var(--bs-primary, #e74c5a);
  color: #fff;
}
.lnm-site-item.active .lnm-color-dot {
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.6);
}

.lnm-map {
  position: absolute;
  inset: 0;
}

.lnm-overlay {
  position: absolute;
  inset: 0;
  z-index: 1050;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--bs-body-bg) 78%, transparent);
  backdrop-filter: blur(2px);
}

.lnm-stat-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  background: var(--bs-tertiary-bg);
  border: 1px solid var(--bs-border-color);
  color: var(--bs-secondary-color);
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}
.lnm-stat-chip .pi {
  font-size: 0.7rem;
  color: var(--bs-primary);
}

.lnm-search-wrap {
  min-width: 260px;
  max-width: 340px;
  flex: 1 1 260px;
}
.lnm-search-icon {
  position: absolute;
  left: 0.65rem;
  top: 50%;
  transform: translateY(-50%);
  font-size: 0.75rem;
  color: var(--bs-secondary-color);
  pointer-events: none;
}
.lnm-search-input {
  padding-left: 2rem;
  border-radius: 8px;
}

.lnm-color-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--bs-body-bg) 80%, transparent);
}

.lnm-legend-title {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.5rem 0.75rem 0.35rem;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--bs-secondary-color);
}
.lnm-legend-count {
  margin-left: auto;
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--bs-secondary-color);
  background: var(--bs-tertiary-bg);
  border-radius: 999px;
  padding: 0.1rem 0.45rem;
}

.lnm-drawer {
  position: absolute;
  top: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 1045;
  width: min(380px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  background: color-mix(in srgb, var(--bs-body-bg) 95%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--bs-border-color);
  border-radius: 16px;
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.06);
}
@media (max-width: 575.98px) {
  .lnm-drawer {
    top: auto;
    left: 10px;
    right: 10px;
    bottom: 10px;
    width: auto;
    max-height: 82%;
  }
}
.lnm-drawer-accent-bar {
  height: 4px;
  width: 100%;
  flex-shrink: 0;
}
.lnm-drawer-header {
  padding: 0.9rem 1rem 0.75rem;
  border-bottom: 1px solid var(--bs-border-color);
  background: var(--bs-body-bg);
  flex-shrink: 0;
}
.lnm-drawer-body {
  padding: 0.85rem 1rem;
  overflow-y: auto;
  scrollbar-width: thin;
}
.lnm-drawer-footer {
  padding: 0.75rem 1rem 0.9rem;
  background: var(--bs-body-bg);
  border-top: 1px solid var(--bs-border-color);
  flex-shrink: 0;
}
.lnm-drawer-enter-active,
.lnm-drawer-leave-active {
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}
.lnm-drawer-enter-from,
.lnm-drawer-leave-to {
  transform: translateX(30px);
  opacity: 0;
}
@media (max-width: 575.98px) {
  .lnm-drawer-enter-from,
  .lnm-drawer-leave-to {
    transform: translateY(30px);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lnm-drawer-enter-active,
  .lnm-drawer-leave-active {
    transition: none;
  }
}

.lnm-node-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--badge-color, var(--bs-primary)) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--badge-color, var(--bs-primary)) 30%, transparent);
  color: var(--badge-color, var(--bs-primary));
  font-size: 0.75rem;
}
.lnm-header-btn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  transition: all 0.15s ease;
}
.lnm-header-btn:hover {
  background: var(--bs-tertiary-bg);
  color: var(--bs-body-color) !important;
}

.lnm-metric-card {
  transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.lnm-metric-card.cursor-pointer:hover {
  transform: translateY(-1px);
  border-color: var(--bs-primary-border-subtle, #fdcfd3);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
}
.lnm-metric-icon {
  width: 24px;
  height: 24px;
}

.lnm-entity-box {
  background: var(--bs-body-bg);
  transition: background-color 0.15s ease;
}
.lnm-entity-box:hover {
  background: var(--bs-tertiary-bg);
}
.lnm-entity-icon {
  width: 28px;
  height: 28px;
}

.lnm-photo-card {
  height: 72px;
  background: var(--bs-tertiary-bg);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}
.lnm-photo-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.14);
}
.lnm-photo-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  opacity: 0;
  transition: opacity 0.15s ease;
}
.lnm-photo-card:hover .lnm-photo-overlay {
  opacity: 1;
}
.lnm-photo-tag {
  background: linear-gradient(to top, rgba(0, 0, 0, 0.85), transparent);
  font-size: 0.65rem;
  font-weight: 600;
}

.text-truncate-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>

<!-- Leaflet renders marker HTML outside this component's scope, so marker and
     cluster styling has to be global. Everything is prefixed lnm- to stay
     contained to this view's markers. -->
<style>
.lnm-marker-wrap,
.lnm-cluster-wrap {
  background: transparent;
  border: 0;
}

.lnm-marker {
  position: relative;
  width: 34px;
  height: 42px;
  display: flex;
  justify-content: center;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35));
  transition: transform 0.15s ease;
  transform-origin: bottom center;
}
.lnm-marker:hover {
  transform: scale(1.12);
}
.lnm-marker-selected {
  transform: scale(1.18);
  animation: lnm-marker-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  z-index: 5;
}
.lnm-marker-selected .lnm-marker-chip {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--mk) 35%, transparent);
}

/* Selected-pin identifiers: a pulsing halo to catch the eye and a name tag so
   the pin reads as the exact row that was clicked in the list. */
.lnm-marker-halo {
  position: absolute;
  top: 2px;
  left: 50%;
  width: 32px;
  height: 32px;
  margin-left: -16px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--mk) 55%, transparent);
  animation: lnm-marker-halo 1.7s ease-out infinite;
  pointer-events: none;
}
.lnm-marker-label {
  position: absolute;
  top: 43px;
  left: 50%;
  transform: translateX(-50%);
  max-width: 180px;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--mk);
  border: 2px solid #fff;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.5;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.3);
  pointer-events: none;
}
@keyframes lnm-marker-halo {
  0% { transform: scale(0.55); opacity: 0.7; }
  100% { transform: scale(2.3); opacity: 0; }
}
@keyframes lnm-marker-pop {
  0% { transform: translateY(-16px) scale(1.35); }
  60% { transform: translateY(0) scale(1.05); }
  100% { transform: scale(1.18); }
}
@media (prefers-reduced-motion: reduce) {
  .lnm-marker-selected { animation: none; }
  .lnm-marker-halo { animation: none; opacity: 0.45; transform: scale(1.5); }
}

/* The signature mark: a NAP enclosure chip — rounded box, LCP family color,
   NAP number inside — instead of an anonymous teardrop pin. */
.lnm-marker-chip {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 30px;
  border-radius: 9px;
  background: var(--mk);
  border: 2px solid #fff;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
  user-select: none;
}
.lnm-marker-tip {
  position: absolute;
  bottom: 4px;
  width: 10px;
  height: 10px;
  background: var(--mk);
  border-right: 2px solid #fff;
  border-bottom: 2px solid #fff;
  transform: rotate(45deg);
}

.lnm-cluster {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--bs-primary, #e74c5a);
  border: 2px solid #fff;
  color: #fff;
  font-weight: 800;
  font-size: 13px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.3), 0 0 0 6px color-mix(in srgb, var(--bs-primary, #e74c5a) 25%, transparent);
}

[data-bs-theme='dark'] .lnm-marker-chip,
[data-bs-theme='dark'] .lnm-marker-tip,
[data-bs-theme='dark'] .lnm-marker-label,
[data-bs-theme='dark'] .lnm-cluster {
  border-color: #d8dbe0;
}

/* Leaflet controls follow the console theme */
[data-bs-theme='dark'] .leaflet-control-zoom a {
  background: #2b2f36;
  color: #d8dbe0;
  border-color: #3a3f47;
}
[data-bs-theme='dark'] .leaflet-control-attribution {
  background: rgba(30, 33, 38, 0.8);
  color: #9aa0a8;
}
[data-bs-theme='dark'] .leaflet-control-attribution a {
  color: #c2c7cf;
}

.osm-dark-tiles {
  filter: brightness(0.6) invert(1) contrast(3) hue-rotate(200deg) saturate(0.3) brightness(0.7);
}
</style>
