<!-- Gene - Dec, 15, 2026: In Progress placeholder screen for technician GPS tracking under Field Operations -->
<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-gps-tracking-view pb-5">
    <!-- Top Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-gps-tracking-header">
      <div>
        <div class="d-flex align-items-center gap-2 mb-1 flex-wrap">
          <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle rounded-pill px-2.5 py-1 text-xs fw-semibold d-inline-flex align-items-center gap-1.5">
            <span class="bg-warning rounded-circle" style="width: 7px; height: 7px; display: inline-block;"></span>
            In Progress
          </span>
        </div>
        <h1 class="fs-3 fw-bold text-body mb-0">GPS Tracking</h1>
        <p class="small text-secondary mt-1 mb-0">
          Live technician GPS tracking and route visibility under Field Operations.
        </p>
      </div>
    </div>

    <!-- Empty / In Progress Placeholder Card -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden bg-body p-4 p-md-5 text-center sfa-tracker-gps-tracking-empty">
      <div class="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary mb-3 mx-auto shadow-xs" style="width: 76px; height: 76px;">
        <i class="pi pi-map-marker" style="font-size: 2.25rem;"></i>
      </div>

      <h2 class="fs-4 fw-bolder text-body mb-2 tracking-tight">GPS Tracking In Progress</h2>
      <p class="text-secondary mx-auto mb-4" style="max-width: 560px; font-size: 0.95rem; line-height: 1.6;">
        This module is currently in progress. Technician location feeds and live map views will appear here once ready.
      </p>

      <div class="d-inline-flex align-items-center gap-2 bg-body-tertiary px-3 py-2 rounded-pill border border-secondary-subtle mx-auto text-xs text-secondary">
        <i class="pi pi-clock text-warning"></i>
        <span>Status: <strong class="text-body">In Progress</strong></span>
      </div>
    </div>
  </div>
</template>
