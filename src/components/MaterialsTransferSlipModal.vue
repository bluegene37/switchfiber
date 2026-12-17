<template>
  <Dialog
    :visible="visible"
    modal
    header="Materials Transfer Form (MTF)"
    :style="{ width: '920px', maxWidth: '94vw' }"
    @update:visible="val => emit('update:visible', val)"
  >
    <div v-if="loading" class="py-5 text-center text-secondary">
      Loading Materials Transfer Form...
    </div>

    <div v-else-if="form" class="d-flex flex-column gap-3">
      <!-- Status & Action Bar -->
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 bg-body-tertiary border rounded-3 px-3 py-2">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <Tag :value="statusMeta(form.status).label" :severity="statusMeta(form.status).severity" />
          <Tag :value="typeLabel(form.transferType)" severity="secondary" />
          <span class="small text-secondary" v-if="form.hasReceivedSignature && form.receivedByName">
            Signed digitally by <strong>{{ form.receivedByName }}</strong>
          </span>
        </div>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <Button
            type="button"
            icon="pi pi-print"
            label="Print / Save PDF"
            size="small"
            @click="printTransferForm"
          />
          <Button
            v-if="form.status === 'PENDING_RECEIPT'"
            type="button"
            icon="pi pi-check-circle"
            label="Confirm Receipt (In-Person)"
            severity="success"
            size="small"
            outlined
            @click="showAckPanel = !showAckPanel; showCancelPanel = false"
          />
          <Button
            v-if="form.status !== 'CANCELLED'"
            type="button"
            icon="pi pi-times-circle"
            label="Cancel & Reverse"
            severity="danger"
            size="small"
            outlined
            @click="showCancelPanel = !showCancelPanel; showAckPanel = false"
          />
        </div>
      </div>

      <!-- Inline In-Person Receipt Confirmation Panel -->
      <div v-if="showAckPanel && form.status === 'PENDING_RECEIPT'" class="border border-success-subtle rounded-3 p-3 bg-success-subtle bg-opacity-10">
        <h4 class="fs-6 fw-bold mb-2">Confirm In-Person / Paper Receipt</h4>
        <div class="row g-2 align-items-end">
          <div class="col-12 col-md-5">
            <label class="form-label small fw-medium mb-1">Received By (Name) *</label>
            <input v-model="ackForm.receivedByName" type="text" class="form-control form-control-sm" placeholder="Technician / Receiver Name" />
          </div>
          <div class="col-12 col-md-5">
            <label class="form-label small fw-medium mb-1">Receipt Remarks</label>
            <input v-model="ackForm.remarks" type="text" class="form-control form-control-sm" placeholder="Signed on printed slip / verified count" />
          </div>
          <div class="col-12 col-md-2 d-flex justify-content-end gap-2">
            <Button type="button" label="Confirm" severity="success" size="small" :loading="saving" @click="submitAcknowledge" />
          </div>
        </div>
      </div>

      <!-- Inline Cancellation Panel -->
      <div v-if="showCancelPanel && form.status !== 'CANCELLED'" class="border border-danger-subtle rounded-3 p-3 bg-danger-subtle bg-opacity-10">
        <h4 class="fs-6 fw-bold text-danger mb-2">Cancel MTF & Reverse Stock Balances</h4>
        <p class="small text-secondary mb-2">
          Cancelling restores all issued quantities back to source stock. Serialized ONTs already installed on an order cannot be cancelled here.
        </p>
        <div class="row g-2 align-items-end">
          <div class="col-12 col-md-9">
            <label class="form-label small fw-medium mb-1">Cancellation Reason *</label>
            <input v-model="cancelReason" type="text" class="form-control form-control-sm" placeholder="Reason for cancelling transfer" />
          </div>
          <div class="col-12 col-md-3 d-flex justify-content-end gap-2">
            <Button type="button" label="Cancel Transfer" severity="danger" size="small" :loading="saving" @click="submitCancel" />
          </div>
        </div>
      </div>

      <div v-if="form.status === 'CANCELLED'" class="alert alert-danger py-2 px-3 small mb-0">
        <strong>Cancelled</strong> by {{ form.cancelledBy || 'Admin' }} on {{ formatDateTime(form.cancelledAtUtc) }}
        <span v-if="form.cancelReason"> — {{ form.cancelReason }}</span>
      </div>

      <!-- Exact Switch Fiber Materials Transfer Form Sheet Preview -->
      <div class="mtf-paper border border-dark-subtle bg-white text-dark p-3 rounded-2">
        <!-- Top Header Grid -->
        <div class="mtf-header-grid">
          <div class="mtf-brand-cell">
            <img src="/logo.png" alt="Switch Fiber" class="mtf-logo" />
            <div class="mtf-brand-text">
              <div class="fw-bold fs-4 lh-1">Switch</div>
              <div class="fw-semibold fs-6 text-secondary">Fiber</div>
            </div>
          </div>
          <div class="mtf-meta-cell">
            <div class="mtf-title-row">MATERIALS TRANSFER FORM</div>
            <div class="mtf-meta-row">
              <div class="mtf-meta-label">REFERENCE #</div>
              <div class="mtf-meta-val font-monospace fw-bold">{{ form.referenceNo }}</div>
            </div>
            <div class="mtf-meta-row">
              <div class="mtf-meta-label">DATE:</div>
              <div class="mtf-meta-val fw-semibold">{{ formatDateOnly(form.transferDate) }}</div>
            </div>
            <div class="mtf-meta-row">
              <div class="mtf-meta-label">FROM / TO:</div>
              <div class="mtf-meta-val">
                <span>{{ form.fromLocationName }}</span>
                <span class="mx-1">→</span>
                <strong>{{ form.destinationLabel || form.toLocationName || '—' }}</strong>
              </div>
            </div>
          </div>
        </div>

        <!-- Numbered Materials Table (minimum 16 rows matching form) -->
        <table class="mtf-table w-100 mt-2">
          <thead>
            <tr>
              <th style="width: 68px;" class="text-center">ITEM NO.</th>
              <th>MATERIALS DESCRIPTION</th>
              <th style="width: 72px;" class="text-center">UOM</th>
              <th style="width: 112px;" class="text-center">REQUESTED QTY</th>
              <th style="width: 112px;" class="text-center">ACTUAL ISSUED</th>
              <th style="width: 210px;">REMARKS</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in displayRows" :key="row.lineNo">
              <td class="text-center">{{ row.lineNo }}</td>
              <td>
                <template v-if="row.item">
                  <span class="fw-semibold">{{ row.item.itemDisplayName }}</span>
                  <span v-if="row.item.itemSkuCode" class="text-muted ms-1" style="font-size: 0.72rem;">({{ row.item.itemSkuCode }})</span>
                </template>
              </td>
              <td class="text-center">{{ row.item ? row.item.uom : '' }}</td>
              <td class="text-center">{{ row.item ? formatQty(row.item.requestedQty) : '' }}</td>
              <td class="text-center fw-semibold">{{ row.item ? formatQty(row.item.actualIssuedQty) : '' }}</td>
              <td>{{ row.remarksText }}</td>
            </tr>
          </tbody>
        </table>

        <!-- Remarks bar if present -->
        <div v-if="form.remarks || form.receiptRemarks" class="mtf-notes-row mt-2 px-2 py-1 small">
          <span v-if="form.remarks"><strong>Notes:</strong> {{ form.remarks }}</span>
          <span v-if="form.receiptRemarks" class="ms-3"><strong>Receipt Notes:</strong> {{ form.receiptRemarks }}</span>
        </div>

        <!-- Custody Sign-Off Footer -->
        <div class="mtf-footer-grid mt-2">
          <div class="mtf-sign-cell">
            <div class="fw-bold small">RELEASED BY:</div>
            <div class="mtf-sig-area">
              <img
                v-if="isSafeImageUrl(form.releasedBySignature)"
                :src="form.releasedBySignature"
                alt="Released Signature"
                class="mtf-sig-img"
              />
            </div>
            <div class="small">
              <div><strong>NAME &amp; SIGNATURE:</strong> {{ form.releasedByName || '_________________________' }}</div>
              <div><strong>DATE:</strong> {{ formatDateTime(form.releasedAtUtc) }}</div>
            </div>
          </div>
          <div class="mtf-sign-cell">
            <div class="fw-bold small">RECEIVED BY:</div>
            <div class="mtf-sig-area">
              <img
                v-if="isSafeImageUrl(form.receivedBySignature)"
                :src="form.receivedBySignature"
                alt="Received Signature"
                class="mtf-sig-img"
              />
              <span v-else-if="form.status === 'PENDING_RECEIPT'" class="text-muted fst-italic" style="font-size: 0.72rem;">
                Awaiting Technician Sign-Off...
              </span>
            </div>
            <div class="small">
              <div><strong>NAME &amp; SIGNATURE:</strong> {{ form.receivedByName || '_________________________' }}</div>
              <div><strong>DATE:</strong> {{ form.receivedAtUtc ? formatDateTime(form.receivedAtUtc) : '_________________________' }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <Button type="button" label="Close" severity="secondary" text @click="emit('update:visible', false)" />
    </template>
  </Dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service, { TRANSFER_STATUS_META, TRANSFER_TYPE_OPTIONS } from '../services/inventory.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  transferId: { type: [Number, String], default: null }
})

const emit = defineEmits(['update:visible', 'updated'])
const toast = useToast()

const loading = ref(false)
const saving = ref(false)
const form = ref(null)
const showAckPanel = ref(false)
const showCancelPanel = ref(false)
const cancelReason = ref('')
const ackForm = ref({
  receivedByName: '',
  remarks: ''
})

const statusMeta = (status) => TRANSFER_STATUS_META[status] || { label: status || 'Unknown', severity: 'secondary' }
const typeLabel = (t) => TRANSFER_TYPE_OPTIONS.find(x => x.value === t)?.label || t
const formatDateOnly = (iso) => (iso ? String(iso).slice(0, 10) : '—')
const formatDateTime = (iso) => (iso ? new Date(iso).toLocaleString() : '—')
const formatQty = (val) => {
  const num = Number(val ?? 0)
  return Number.isInteger(num) ? num.toLocaleString() : num.toLocaleString(undefined, { maximumFractionDigits: 3 })
}

function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false
  const trimmed = url.trim()
  return trimmed.startsWith('data:image/') || trimmed.startsWith('https://') || trimmed.startsWith('/')
}

function formatItemRemarks(item) {
  if (!item) return ''
  const parts = []
  if (item.remarks) parts.push(item.remarks)
  if (Array.isArray(item.serialNumbers) && item.serialNumbers.length > 0) {
    parts.push(`SN: ${item.serialNumbers.join(', ')}`)
  }
  return parts.join(' | ')
}

const displayRows = computed(() => {
  const items = Array.isArray(form.value?.items) ? form.value.items : []
  const totalRows = Math.max(16, items.length)
  const rows = []
  for (let i = 0; i < totalRows; i += 1) {
    const item = items[i] || null
    rows.push({
      lineNo: item?.lineNo || i + 1,
      item,
      remarksText: formatItemRemarks(item)
    })
  }
  return rows
})

async function loadDetail() {
  if (!props.visible || !props.transferId) {
    form.value = null
    return
  }
  loading.value = true
  showAckPanel.value = false
  showCancelPanel.value = false
  cancelReason.value = ''
  try {
    const data = await InventoryV2Service.getTransferById(props.transferId)
    form.value = data
    ackForm.value = {
      receivedByName: data?.teamName ? `${data.teamName} Lead` : '',
      remarks: ''
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Load Failed',
      detail: err?.response?.data?.error || err?.message || 'Unable to load Materials Transfer Form',
      life: 4000
    })
  } finally {
    loading.value = false
  }
}

watch(() => [props.visible, props.transferId], () => {
  if (props.visible && props.transferId) {
    loadDetail()
  }
}, { immediate: true })

async function submitAcknowledge() {
  if (!form.value) return
  if (!ackForm.value.receivedByName.trim()) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Enter Receiver Name.', life: 3000 })
    return
  }
  saving.value = true
  try {
    form.value = await InventoryV2Service.acknowledgeTransfer(form.value.transferUid, {
      receivedByName: ackForm.value.receivedByName.trim(),
      remarks: ackForm.value.remarks.trim() || undefined
    })
    showAckPanel.value = false
    toast.add({ severity: 'success', summary: 'Receipt Confirmed', detail: `${form.value.referenceNo} marked RECEIVED.`, life: 3000 })
    emit('updated', form.value)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Acknowledge Failed', detail: err?.response?.data?.error || err?.message, life: 4000 })
  } finally {
    saving.value = false
  }
}

async function submitCancel() {
  if (!form.value) return
  if (!cancelReason.value.trim()) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Enter a cancellation reason.', life: 3000 })
    return
  }
  saving.value = true
  try {
    form.value = await InventoryV2Service.cancelTransfer(form.value.id, cancelReason.value.trim())
    showCancelPanel.value = false
    toast.add({ severity: 'info', summary: 'Transfer Cancelled', detail: `${form.value.referenceNo} reversed.`, life: 3500 })
    emit('updated', form.value)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Cancellation Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    saving.value = false
  }
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function printTransferForm() {
  if (!form.value) return
  const f = form.value
  const origin = window.location.origin
  const logoSrc = `${origin}/logo.png`
  const releasedSigImg = isSafeImageUrl(f.releasedBySignature)
    ? `<img src="${escapeHtml(f.releasedBySignature)}" alt="Released signature" style="max-height:54px;max-width:240px;object-fit:contain;" />`
    : ''
  const receivedSigImg = isSafeImageUrl(f.receivedBySignature)
    ? `<img src="${escapeHtml(f.receivedBySignature)}" alt="Received signature" style="max-height:54px;max-width:240px;object-fit:contain;" />`
    : ''

  const rowsHtml = displayRows.value.map(r => `
    <tr>
      <td class="c">${escapeHtml(r.lineNo)}</td>
      <td>${r.item ? `<strong>${escapeHtml(r.item.itemDisplayName)}</strong>${r.item.itemSkuCode ? ` <span class="sku">(${escapeHtml(r.item.itemSkuCode)})</span>` : ''}` : '&nbsp;'}</td>
      <td class="c">${r.item ? escapeHtml(r.item.uom) : ''}</td>
      <td class="c">${r.item ? escapeHtml(formatQty(r.item.requestedQty)) : ''}</td>
      <td class="c">${r.item ? escapeHtml(formatQty(r.item.actualIssuedQty)) : ''}</td>
      <td>${escapeHtml(r.remarksText)}</td>
    </tr>
  `).join('')

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Materials Transfer Form - ${escapeHtml(f.referenceNo)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; font-size: 11px; }
    .sheet { border: 2px solid #111827; padding: 10px; }
    .header { display: grid; grid-template-columns: 42% 58%; border: 1px solid #111827; }
    .brand { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 10px; border-right: 1px solid #111827; }
    .brand img { height: 52px; width: auto; }
    .brand-title { font-size: 24px; font-weight: 800; line-height: 1; }
    .brand-sub { font-size: 14px; font-weight: 600; color: #4b5563; }
    .meta-title { text-align: center; font-size: 18px; font-weight: 800; padding: 8px; border-bottom: 1px solid #111827; letter-spacing: 0.5px; }
    .meta-row { display: grid; grid-template-columns: 110px 1fr; border-bottom: 1px solid #111827; }
    .meta-row:last-child { border-bottom: none; }
    .meta-label { padding: 4px 8px; font-weight: 700; border-right: 1px solid #111827; font-size: 10px; }
    .meta-val { padding: 4px 8px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #111827; padding: 4px 6px; font-size: 10.5px; }
    th { font-weight: 700; background: #f8fafc; }
    td.c, th.c { text-align: center; }
    .sku { color: #6b7280; font-size: 9px; }
    .notes { border: 1px solid #111827; padding: 5px 8px; margin-top: 8px; font-size: 10px; }
    .footer { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #111827; margin-top: 8px; }
    .sig-box { padding: 8px 10px; display: flex; flex-direction: column; justify-content: space-between; min-height: 105px; }
    .sig-box:first-child { border-right: 1px solid #111827; }
    .sig-area { min-height: 48px; display: flex; align-items: center; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <img src="${escapeHtml(logoSrc)}" alt="Switch Fiber" />
        <div>
          <div class="brand-title">Switch</div>
          <div class="brand-sub">Fiber</div>
        </div>
      </div>
      <div>
        <div class="meta-title">MATERIALS TRANSFER FORM</div>
        <div class="meta-row"><div class="meta-label">REFERENCE #</div><div class="meta-val"><strong>${escapeHtml(f.referenceNo)}</strong></div></div>
        <div class="meta-row"><div class="meta-label">DATE:</div><div class="meta-val">${escapeHtml(formatDateOnly(f.transferDate))}</div></div>
        <div class="meta-row"><div class="meta-label">FROM / TO:</div><div class="meta-val">${escapeHtml(f.fromLocationName)} &rarr; <strong>${escapeHtml(f.destinationLabel || f.toLocationName || '')}</strong></div></div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th class="c" style="width:62px;">ITEM NO.</th>
          <th>MATERIALS DESCRIPTION</th>
          <th class="c" style="width:64px;">UOM</th>
          <th class="c" style="width:96px;">REQUESTED QTY</th>
          <th class="c" style="width:96px;">ACTUAL ISSUED</th>
          <th style="width:180px;">REMARKS</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    ${(f.remarks || f.receiptRemarks) ? `<div class="notes">${f.remarks ? `<strong>Notes:</strong> ${escapeHtml(f.remarks)} ` : ''}${f.receiptRemarks ? `<strong>Receipt Notes:</strong> ${escapeHtml(f.receiptRemarks)}` : ''}</div>` : ''}
    <div class="footer">
      <div class="sig-box">
        <div><strong>RELEASED BY:</strong></div>
        <div class="sig-area">${releasedSigImg}</div>
        <div>
          <div><strong>NAME &amp; SIGNATURE:</strong> ${escapeHtml(f.releasedByName || '')}</div>
          <div><strong>DATE:</strong> ${escapeHtml(formatDateTime(f.releasedAtUtc))}</div>
        </div>
      </div>
      <div class="sig-box">
        <div><strong>RECEIVED BY:</strong></div>
        <div class="sig-area">${receivedSigImg}</div>
        <div>
          <div><strong>NAME &amp; SIGNATURE:</strong> ${escapeHtml(f.receivedByName || '')}</div>
          <div><strong>DATE:</strong> ${escapeHtml(f.receivedAtUtc ? formatDateTime(f.receivedAtUtc) : '')}</div>
        </div>
      </div>
    </div>
  </div>
  <script>window.onload = function () { window.focus(); window.print(); };<\/script>
</body>
</html>`

  const win = window.open('', '_blank', 'width=960,height=900')
  if (!win) {
    toast.add({ severity: 'warn', summary: 'Pop-up Blocked', detail: 'Allow pop-ups to print the Materials Transfer Form.', life: 3500 })
    return
  }
  win.document.open()
  win.document.write(html)
  win.document.close()
}
</script>

<style scoped>
.mtf-paper {
  border: 2px solid #1e293b !important;
}
.mtf-header-grid {
  display: grid;
  grid-template-columns: 42% 58%;
  border: 1px solid #1e293b;
}
.mtf-brand-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px;
  border-right: 1px solid #1e293b;
}
.mtf-logo {
  height: 52px;
  width: auto;
  object-fit: contain;
}
.mtf-title-row {
  text-align: center;
  font-size: 1.15rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  padding: 8px 10px;
  border-bottom: 1px solid #1e293b;
}
.mtf-meta-row {
  display: grid;
  grid-template-columns: 120px 1fr;
  border-bottom: 1px solid #1e293b;
}
.mtf-meta-row:last-child {
  border-bottom: none;
}
.mtf-meta-label {
  padding: 4px 8px;
  font-size: 0.72rem;
  font-weight: 700;
  border-right: 1px solid #1e293b;
  display: flex;
  align-items: center;
}
.mtf-meta-val {
  padding: 4px 8px;
  font-size: 0.82rem;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.mtf-table {
  border-collapse: collapse;
}
.mtf-table th,
.mtf-table td {
  border: 1px solid #1e293b;
  padding: 4px 8px;
  font-size: 0.78rem;
  height: 25px;
}
.mtf-table thead th {
  background: #f8fafc;
  font-weight: 700;
  font-size: 0.74rem;
}
.mtf-notes-row {
  border: 1px solid #1e293b;
  background: #f8fafc;
}
.mtf-footer-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border: 1px solid #1e293b;
}
.mtf-sign-cell {
  padding: 8px 12px;
  min-height: 112px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.mtf-sign-cell:first-child {
  border-right: 1px solid #1e293b;
}
.mtf-sig-area {
  min-height: 46px;
  display: flex;
  align-items: center;
}
.mtf-sig-img {
  max-height: 48px;
  max-width: 240px;
  object-fit: contain;
}
</style>
