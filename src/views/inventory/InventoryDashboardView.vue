<template>
  <div class="d-flex flex-column gap-4">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Inventory Overview & Alerts</h1>
        <p class="small text-secondary mt-1 mb-0">
          Warehouse stock health, 30-day field consumption, team van variances, pullouts, and borrowed tool alerts.
        </p>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <Button
          type="button"
          icon="pi pi-refresh"
          label="Refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="loading"
          @click="loadAll(true)"
        />
        <Button
          type="button"
          icon="pi pi-arrow-right-arrow-left"
          label="Warehouse Operations"
          size="small"
          @click="router.push('/inventory/operations')"
        />
      </div>
    </div>

    <!-- 6 KPI Cards -->
    <div class="row g-3">
      <div class="col-12 col-sm-6 col-xl-2" v-for="card in kpiCards" :key="card.title">
        <div class="h-100 cursor-pointer" @click="card.route && router.push(card.route)">
          <StatCard
            :title="card.title"
            :value="card.value"
            :icon="card.icon"
            :iconBgClass="card.bg"
            :iconColorClass="card.fg"
            :loading="loading"
          />
        </div>
      </div>
    </div>

    <!-- Charts Row -->
    <div class="row g-4">
      <div class="col-12 col-lg-7">
        <ChartCard title="14-Day Field Material Consumption & Drop Cable (m)" :option="dailyChartOption" />
      </div>
      <div class="col-12 col-lg-5">
        <ChartCard title="30-Day Consumption by Field Team" :option="teamChartOption" />
      </div>
    </div>

    <!-- Actionable Alerts Row -->
    <div class="row g-4">
      <!-- Low Stock & Out of Stock Table -->
      <div class="col-12 col-xl-6">
        <div class="card shadow-sm border-0 rounded-4 bg-body overflow-hidden h-100">
          <div class="card-header bg-transparent border-bottom px-4 py-3 d-flex align-items-center justify-content-between gap-2">
            <div>
              <h2 class="fs-6 fw-bold text-body mb-0">Low Stock Alerts</h2>
              <span class="small text-secondary">Items at or below reorder threshold</span>
            </div>
            <Button
              label="Open Catalog"
              icon="pi pi-arrow-right"
              iconPos="right"
              text
              size="small"
              @click="router.push('/inventory/items?lowStock=1')"
            />
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="bg-body-tertiary small text-secondary">
                <tr>
                  <th class="ps-4 py-2">Item</th>
                  <th class="py-2 text-end">Warehouse</th>
                  <th class="py-2 text-end">Vans</th>
                  <th class="py-2 text-end pe-4">Reorder Alert</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="loading">
                  <td colspan="4" class="text-center py-4 text-secondary small">Loading alerts...</td>
                </tr>
                <tr v-else-if="lowStockItems.length === 0">
                  <td colspan="4" class="text-center py-4 text-secondary small">
                    <i class="pi pi-check-circle text-success me-1"></i> All tracked items are above reorder threshold.
                  </td>
                </tr>
                <tr v-for="item in lowStockItems" :key="item.id">
                  <td class="ps-4 py-2">
                    <div class="fw-semibold small text-body">{{ item.displayName }}</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">{{ item.skuCode }} · {{ item.categoryName }}</div>
                  </td>
                  <td class="py-2 text-end small fw-medium">
                    <span :class="item.warehouseQtyBase <= 0 ? 'text-danger fw-bold' : 'text-body'">
                      {{ formatQty(item.warehouseQtyBase, item.consumeUnit) }}
                    </span>
                  </td>
                  <td class="py-2 text-end small text-secondary">{{ formatQty(item.teamVansQtyBase, item.consumeUnit) }}</td>
                  <td class="py-2 text-end pe-4">
                    <Tag
                      :value="formatQty(item.reorderLevelBase, item.consumeUnit)"
                      :severity="item.totalAvailableBase <= 0 ? 'danger' : 'warn'"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Recent Team Variances & Top Consumed -->
      <div class="col-12 col-xl-6">
        <div class="card shadow-sm border-0 rounded-4 bg-body overflow-hidden h-100">
          <div class="card-header bg-transparent border-bottom px-4 py-3 d-flex align-items-center justify-content-between gap-2">
            <div>
              <h2 class="fs-6 fw-bold text-body mb-0">Recent Van Variances & Overages</h2>
              <span class="small text-secondary">Unissued field usage or cycle-count discrepancies (30d)</span>
            </div>
            <Button
              label="Monitoring"
              icon="pi pi-arrow-right"
              iconPos="right"
              text
              size="small"
              @click="router.push('/inventory/monitoring')"
            />
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="bg-body-tertiary small text-secondary">
                <tr>
                  <th class="ps-4 py-2">Item</th>
                  <th class="py-2">Ref / Order</th>
                  <th class="py-2">Reason</th>
                  <th class="py-2 text-end pe-4">Qty</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="loading">
                  <td colspan="4" class="text-center py-4 text-secondary small">Loading variances...</td>
                </tr>
                <tr v-else-if="recentVariances.length === 0">
                  <td colspan="4" class="text-center py-4 text-secondary small">
                    <i class="pi pi-verified text-success me-1"></i> No unreconciled variances recorded in the last 30 days.
                  </td>
                </tr>
                <tr v-for="mv in recentVariances" :key="mv.id">
                  <td class="ps-4 py-2">
                    <div class="fw-semibold small text-body">{{ mv.itemDisplayName }}</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">{{ mv.fromLocationName || mv.toLocationName || '—' }}</div>
                  </td>
                  <td class="py-2 small">
                    <span class="badge bg-secondary-subtle text-body">{{ mv.referenceType || mv.movementType }} {{ mv.orderAccountNo || mv.referenceId || '' }}</span>
                  </td>
                  <td class="py-2 small text-secondary text-truncate" style="max-width: 210px;" :title="mv.varianceReason || mv.remarks">
                    {{ mv.varianceReason || mv.remarks || '—' }}
                  </td>
                  <td class="py-2 text-end pe-4 small fw-semibold text-danger">
                    {{ formatQty(mv.quantityBase, mv.consumeUnit) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import StatCard from '../../components/StatCard.vue'
import ChartCard from '../../components/ChartCard.vue'
import { useInventoryStore } from '../../stores/inventory.js'

const router = useRouter()
const toast = useToast()
const store = useInventoryStore()
const loading = ref(false)

const dash = computed(() => store.dashboard || {})
const lowStockItems = computed(() => dash.value.lowStockItems || [])
const recentVariances = computed(() => dash.value.recentVariances || [])

const formatQty = (qty, unit) => `${Number(qty || 0).toLocaleString()} ${unit || 'PCS'}`

const kpiCards = computed(() => [
  {
    title: 'Active SKUs / Low Stock',
    value: `${dash.value.totalActiveItems ?? 0} / ${dash.value.lowStockCount ?? 0}`,
    icon: 'pi-box',
    bg: 'bg-warning bg-opacity-10',
    fg: 'text-warning',
    route: '/inventory/items?lowStock=1'
  },
  {
    title: 'Out of Stock SKUs',
    value: dash.value.outOfStockCount ?? 0,
    icon: 'pi-exclamation-circle',
    bg: 'bg-danger bg-opacity-10',
    fg: 'text-danger',
    route: '/inventory/items'
  },
  {
    title: '30d Drop Cable Used',
    value: `${Number(dash.value.dropCable30dMeters ?? 0).toLocaleString()} m`,
    icon: 'pi-chart-line',
    bg: 'bg-primary bg-opacity-10',
    fg: 'text-primary',
    route: '/inventory/monitoring'
  },
  {
    title: 'Van Variances (30d)',
    value: dash.value.unreconciledVarianceCount ?? 0,
    icon: 'pi-exclamation-triangle',
    bg: 'bg-danger bg-opacity-10',
    fg: 'text-danger',
    route: '/inventory/monitoring'
  },
  {
    title: 'Pending Pullout ONTs',
    value: dash.value.pendingPulloutsCount ?? 0,
    icon: 'pi-replay',
    bg: 'bg-info bg-opacity-10',
    fg: 'text-info',
    route: '/inventory/operations'
  },
  {
    title: 'Overdue Tools / Defective',
    value: `${dash.value.overdueBorrowedCount ?? 0} / ${dash.value.pendingDefectiveCount ?? 0}`,
    icon: 'pi-wrench',
    bg: 'bg-secondary bg-opacity-10',
    fg: 'text-secondary',
    route: '/inventory/borrowed'
  }
])

const dailyChartOption = computed(() => {
  const rows = dash.value.dailyConsumption14d || []
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: 48, right: 48, top: 20, bottom: 42 },
    xAxis: { type: 'category', data: rows.map(r => r.day) },
    yAxis: [
      { type: 'value', name: 'Units' },
      { type: 'value', name: 'Orders' }
    ],
    series: [
      {
        name: 'Drop Cable (m)',
        type: 'bar',
        data: rows.map(r => Number(r.dropCableMeters || 0)),
        itemStyle: { borderRadius: [4, 4, 0, 0], color: '#3b82f6' }
      },
      {
        name: 'Total Units Logged',
        type: 'bar',
        data: rows.map(r => Number(r.totalQuantityBase || 0)),
        itemStyle: { borderRadius: [4, 4, 0, 0], color: '#10b981' }
      },
      {
        name: 'Orders',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        data: rows.map(r => Number(r.orderCount || 0)),
        itemStyle: { color: '#f59e0b' }
      }
    ]
  }
})

const teamChartOption = computed(() => {
  const rows = dash.value.teamConsumption30d || []
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0 },
    grid: { left: 95, right: 24, top: 16, bottom: 40 },
    xAxis: { type: 'value' },
    yAxis: { type: 'category', data: rows.map(r => r.teamName) },
    series: [
      {
        name: 'Drop Cable (m)',
        type: 'bar',
        data: rows.map(r => Number(r.dropCableMeters || 0)),
        itemStyle: { color: '#3b82f6', borderRadius: [0, 4, 4, 0] }
      },
      {
        name: 'Total Units',
        type: 'bar',
        data: rows.map(r => Number(r.totalConsumedBase || 0)),
        itemStyle: { color: '#8b5cf6', borderRadius: [0, 4, 4, 0] }
      }
    ]
  }
})

async function loadAll(fresh = false) {
  loading.value = true
  try {
    await store.loadDashboard(fresh)
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Inventory Dashboard Error',
      detail: err?.response?.data?.error || err?.message || 'Failed to load dashboard',
      life: 4000
    })
  } finally {
    loading.value = false
  }
}

onMounted(() => loadAll(true))
</script>
