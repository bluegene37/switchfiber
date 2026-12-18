<template>
  <div class="d-flex flex-column gap-4 sfa-email-templates-view pb-5">
    <!-- Header -->
    <div class="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Email Templates</h1>
        <p class="small text-secondary mt-1 mb-0">
          Manage reusable email templates for Subscribers, Job Orders, and Service Orders.
        </p>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="loadingAll"
          v-tooltip.top="'Reload email status & templates'"
          aria-label="Reload email templates"
          @click="reloadAll({ fresh: true })"
        />

        <div class="btn-group btn-group-sm" role="group" aria-label="Template channel switcher">
          <button
            type="button"
            class="btn btn-primary d-inline-flex align-items-center gap-1.5"
            aria-current="page"
          >
            <i class="pi pi-envelope" aria-hidden="true"></i>
            <span>Email Templates</span>
          </button>
          <button
            type="button"
            class="btn btn-outline-secondary d-inline-flex align-items-center gap-1.5"
            @click="router.push('/communications/sms-templates')"
          >
            <i class="pi pi-comment" aria-hidden="true"></i>
            <span>SMS / Text Templates</span>
          </button>
        </div>

        <Button
          type="button"
          icon="pi pi-plus"
          label="New Template"
          size="small"
          :disabled="Boolean(gatewayStatus && gatewayStatus.templatesSchemaReady === false)"
          @click="openCreateDialog"
        />
      </div>
    </div>

    <!-- Gateway Status Summary -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex flex-wrap align-items-center gap-2">
          <span
            v-if="gatewayStatus"
            class="badge rounded-pill border px-2.5 py-1.5 d-inline-flex align-items-center gap-1.5"
            :class="gatewayStatus.enabled
              ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
              : 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'"
          >
            <i class="pi pi-envelope" style="font-size: 0.72rem;" aria-hidden="true"></i>
            <span>{{ gatewayModeText }}</span>
          </span>
          <span
            v-if="gatewayStatus?.fromEmail"
            class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary px-2.5 py-1.5"
          >
            From: {{ gatewayStatus.fromEmail }}
          </span>
          <span
            v-if="gatewayStatus?.hasRedirectOverride"
            class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis px-2.5 py-1.5"
          >
            Email Redirect Active
          </span>
          <span
            v-else-if="gatewayStatus?.hasRecipientAllowlist"
            class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis px-2.5 py-1.5"
          >
            Allowlist Active
          </span>
          <span
            v-if="gatewayStatus"
            class="badge rounded-pill bg-primary bg-opacity-10 text-primary px-2.5 py-1.5"
          >
            Sent Today: {{ gatewayStatus.sentTodayCount ?? 0 }}
          </span>
        </div>

        <Button
          type="button"
          label="View Email History"
          icon="pi pi-history"
          severity="secondary"
          outlined
          size="small"
          @click="router.push('/communications/email-history')"
        />
      </div>

      <div
        v-if="gatewayStatus && gatewayStatus.templatesSchemaReady === false"
        class="alert alert-danger py-2 px-3 mt-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>
          Email templates table is missing. Apply <code>D:\Switch\SwitchReadApi\Sql\011_email_templates.sql</code> to your database before managing email templates.
        </span>
      </div>
    </div>

    <!-- Templates Table Card -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
      <search aria-label="Filter email templates">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-1.5" role="group" aria-label="Template scope filter">
            <button
              v-for="tab in scopeFilterTabs"
              :key="tab.value"
              type="button"
              class="btn btn-sm rounded-pill px-3 py-1"
              :class="scopeFilter === tab.value ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
              :aria-pressed="scopeFilter === tab.value ? 'true' : 'false'"
              @click="scopeFilter = tab.value"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-2">
            <Select
              v-model="categoryFilter"
              :options="categoryFilterOptions"
              option-label="label"
              option-value="value"
              placeholder="All Categories"
              show-clear
              class="p-inputtext-sm"
              style="min-width: 170px;"
              aria-label="Filter email templates by category"
            />

            <div class="form-check mb-0 mx-1">
              <input
                id="email-tpl-show-inactive"
                v-model="includeInactive"
                type="checkbox"
                class="form-check-input"
                @change="loadTemplates({ fresh: true })"
              />
              <label for="email-tpl-show-inactive" class="form-check-label small text-secondary">
                Show inactive
              </label>
            </div>

            <div class="input-group input-group-sm" style="width: 260px;">
              <span class="input-group-text bg-body border-end-0 text-secondary">
                <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
              </span>
              <input
                v-model="templateSearch"
                type="search"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                class="form-control border-start-0 shadow-none"
                placeholder="Search code, name, subject..."
                aria-label="Search email templates"
              />
            </div>
          </div>
        </div>
      </search>

      <div v-if="templatesError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
        {{ templatesError }}
      </div>

      <DataTable
        :value="filteredTemplates"
        :loading="loadingTemplates"
        striped-rows
        responsive-layout="scroll"
        class="p-datatable-sm"
        empty-message="No email templates match the current filters."
      >
        <Column header="Code & Name" style="min-width: 230px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-0.5">
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <span class="fw-semibold small text-body">{{ slotProps.data.name }}</span>
                <span
                  v-if="slotProps.data.isDefault"
                  class="badge rounded-pill bg-primary bg-opacity-10 text-primary"
                  style="font-size: 0.68rem;"
                >
                  Default
                </span>
              </div>
              <span class="font-monospace text-secondary" style="font-size: 0.74rem;">
                {{ slotProps.data.code }}
              </span>
              <span
                v-if="slotProps.data.description"
                class="text-secondary"
                style="font-size: 0.74rem;"
              >
                {{ slotProps.data.description }}
              </span>
            </div>
          </template>
        </Column>

        <Column header="Scope & Category" style="min-width: 175px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-1 align-items-start">
              <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">
                {{ formatScopeLabel(slotProps.data.scope) }}
              </span>
              <span class="badge rounded-pill bg-info bg-opacity-10 text-info-emphasis" style="font-size: 0.7rem;">
                {{ formatCategoryLabel(slotProps.data.category) }}
              </span>
              <span
                v-if="slotProps.data.attachContractDefault"
                class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis d-inline-flex align-items-center gap-1"
                style="font-size: 0.68rem;"
              >
                <i class="pi pi-paperclip" style="font-size: 0.65rem;" aria-hidden="true"></i>
                <span>Auto-Attach PDF</span>
              </span>
            </div>
          </template>
        </Column>

        <Column header="Subject & Body Preview" style="min-width: 340px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-1">
              <span class="fw-semibold small text-body">{{ slotProps.data.subjectTemplate }}</span>
              <span
                class="small text-secondary"
                style="white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;"
              >
                {{ slotProps.data.bodyTemplate }}
              </span>
              <span class="text-secondary" style="font-size: 0.72rem;">
                {{ String(slotProps.data.bodyTemplate || '').length.toLocaleString() }} chars
              </span>
            </div>
          </template>
        </Column>

        <Column header="Active" style="width: 90px;" class="text-center">
          <template #body="slotProps">
            <ToggleSwitch
              :model-value="slotProps.data.isActive"
              :disabled="togglingTemplateId === slotProps.data.id"
              :aria-label="`Toggle ${slotProps.data.name} active state`"
              @update:model-value="toggleTemplateActive(slotProps.data, $event)"
            />
          </template>
        </Column>

        <Column header="Actions" style="width: 110px;" class="text-center">
          <template #body="slotProps">
            <div class="d-flex justify-content-center gap-1">
              <Button
                type="button"
                icon="pi pi-pencil"
                class="p-button-text p-button-sm p-button-rounded p-button-secondary p-0 action-row-btn"
                v-tooltip.top="'Edit Template'"
                :aria-label="`Edit ${slotProps.data.name}`"
                @click="openEditDialog(slotProps.data)"
              />
              <Button
                type="button"
                icon="pi pi-trash"
                class="p-button-text p-button-sm p-button-rounded p-0 delete-btn action-row-btn"
                v-tooltip.top="'Delete Template'"
                :aria-label="`Delete ${slotProps.data.name}`"
                @click="openDeleteDialog(slotProps.data)"
              />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Create / Edit Template Dialog -->
    <Dialog
      :visible="editorDialog.visible"
      modal
      :header="editorDialog.editingId ? `Edit Email Template: ${editorForm.code}` : 'New Email Template'"
      :closable="!savingTemplate"
      :closeOnEscape="!savingTemplate"
      :style="{ width: '95vw', maxWidth: '780px' }"
      @update:visible="onEditorVisibleChange"
    >
      <form
        class="d-flex flex-column gap-3 py-1"
        novalidate
        :aria-label="editorDialog.editingId ? 'Edit Email Template Form' : 'New Email Template Form'"
        @submit.prevent="saveTemplate"
      >
        <div v-if="editorError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ editorError }}
        </div>

        <div class="visually-hidden" aria-live="polite">{{ liveAnnouncement }}</div>

        <div class="row g-3">
          <div class="col-12 col-md-5">
            <label :for="codeFieldId" class="form-label small fw-semibold">
              Template Code <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <InputText
              :id="codeFieldId"
              ref="codeInputRef"
              v-model="editorForm.code"
              name="code"
              required
              maxlength="64"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              placeholder="e.g. BILLING_NOTICE"
              class="w-100 p-inputtext-sm font-monospace"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.code)"
              :aria-invalid="fieldErrors.code ? 'true' : 'false'"
              :aria-describedby="fieldErrors.code ? `${codeHintId} ${codeErrorId}` : codeHintId"
              @input="onFieldInput('code')"
              @blur="validateFieldOnBlur('code')"
            />
            <span :id="codeHintId" class="text-secondary d-block mt-1" style="font-size: 0.72rem;">
              2-64 chars: letters, digits, underscores, hyphens, or dots.
            </span>
            <small v-if="fieldErrors.code" :id="codeErrorId" class="text-danger d-block mt-0.5">
              {{ fieldErrors.code }}
            </small>
          </div>

          <div class="col-12 col-md-7">
            <label :for="nameFieldId" class="form-label small fw-semibold">
              Template Name <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <InputText
              :id="nameFieldId"
              ref="nameInputRef"
              v-model="editorForm.name"
              name="name"
              required
              maxlength="120"
              placeholder="e.g. Monthly Billing Statement Reminder"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.name)"
              :aria-invalid="fieldErrors.name ? 'true' : 'false'"
              :aria-describedby="fieldErrors.name ? nameErrorId : undefined"
              @input="onFieldInput('name')"
              @blur="validateFieldOnBlur('name')"
            />
            <small v-if="fieldErrors.name" :id="nameErrorId" class="text-danger d-block mt-1">
              {{ fieldErrors.name }}
            </small>
          </div>

          <div class="col-12 col-md-4">
            <label :for="scopeFieldId" class="form-label small fw-semibold">
              Target Scope <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <Select
              :input-id="scopeFieldId"
              v-model="editorForm.scope"
              :options="scopeSelectOptions"
              option-label="label"
              option-value="value"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
            />
          </div>

          <div class="col-12 col-md-4">
            <label :for="categoryFieldId" class="form-label small fw-semibold">
              Category <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <Select
              :input-id="categoryFieldId"
              v-model="editorForm.category"
              :options="categorySelectOptions"
              option-label="label"
              option-value="value"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
            />
          </div>

          <div class="col-12 col-md-4">
            <label :for="sortFieldId" class="form-label small fw-semibold">Sort Order</label>
            <InputText
              :id="sortFieldId"
              ref="sortInputRef"
              v-model="editorForm.sortOrder"
              name="sortOrder"
              type="text"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.sortOrder)"
              :aria-invalid="fieldErrors.sortOrder ? 'true' : 'false'"
              :aria-describedby="fieldErrors.sortOrder ? sortErrorId : undefined"
              @input="onFieldInput('sortOrder')"
              @blur="validateFieldOnBlur('sortOrder')"
            />
            <small v-if="fieldErrors.sortOrder" :id="sortErrorId" class="text-danger d-block mt-1">
              {{ fieldErrors.sortOrder }}
            </small>
          </div>

          <div class="col-12">
            <label :for="descFieldId" class="form-label small fw-semibold">Description (Optional)</label>
            <InputText
              :id="descFieldId"
              v-model="editorForm.description"
              name="description"
              maxlength="300"
              placeholder="When should staff choose this email template?"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
            />
          </div>

          <!-- Placeholder Token Chips -->
          <div class="col-12 d-flex flex-column gap-1.5">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <span class="small fw-semibold text-body">
                Placeholder Variables
              </span>
              <span class="text-secondary" style="font-size: 0.72rem;">
                Inserting into: <strong class="text-body">{{ activeTokenTarget === 'subject' ? 'Subject Line' : 'Email Body' }}</strong>
              </span>
            </div>
            <div class="d-flex flex-wrap align-items-center gap-1">
              <button
                v-for="item in placeholderTokensForEditor"
                :key="item.key"
                type="button"
                class="btn btn-sm btn-outline-secondary py-0 px-2 rounded-pill font-monospace"
                style="font-size: 0.7rem;"
                :disabled="savingTemplate"
                :title="`Insert ${item.label} (${item.sample})`"
                @click="insertTokenIntoEditor(item.token)"
              >
                {{ item.token }}
              </button>
            </div>
          </div>

          <div class="col-12">
            <label :for="subjectFieldId" class="form-label small fw-semibold">
              Subject Template <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <InputText
              :id="subjectFieldId"
              ref="subjectInputRef"
              v-model="editorForm.subjectTemplate"
              name="subjectTemplate"
              required
              maxlength="250"
              placeholder="e.g. SwitchFiber Billing Reminder - Account {{accountNumber}}"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.subjectTemplate)"
              :aria-invalid="fieldErrors.subjectTemplate ? 'true' : 'false'"
              :aria-describedby="fieldErrors.subjectTemplate ? `${subjectHintId} ${subjectErrorId}` : subjectHintId"
              @focus="activeTokenTarget = 'subject'"
              @input="onFieldInput('subjectTemplate')"
              @blur="validateFieldOnBlur('subjectTemplate')"
            />
            <div class="d-flex align-items-center justify-content-between gap-2 mt-1" style="font-size: 0.72rem;">
              <span :id="subjectHintId" class="text-secondary">
                Single line, max 250 characters.
              </span>
              <span class="text-secondary">{{ editorForm.subjectTemplate.length }} / 250</span>
            </div>
            <small v-if="fieldErrors.subjectTemplate" :id="subjectErrorId" class="text-danger d-block mt-0.5">
              {{ fieldErrors.subjectTemplate }}
            </small>
          </div>

          <div class="col-12 d-flex flex-column gap-1">
            <label :for="bodyFieldId" class="form-label small fw-semibold mb-0">
              Body Template <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <Textarea
              :id="bodyFieldId"
              ref="bodyTextareaRef"
              v-model="editorForm.bodyTemplate"
              name="bodyTemplate"
              rows="7"
              auto-resize
              required
              maxlength="10000"
              placeholder="Dear {{fullName}},&#10;&#10;Write your reusable email message here..."
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.bodyTemplate)"
              :aria-invalid="fieldErrors.bodyTemplate ? 'true' : 'false'"
              :aria-describedby="fieldErrors.bodyTemplate ? `${bodyHintId} ${bodyErrorId}` : bodyHintId"
              @focus="activeTokenTarget = 'body'"
              @input="onFieldInput('bodyTemplate')"
              @blur="validateFieldOnBlur('bodyTemplate')"
            />
            <div class="d-flex align-items-center justify-content-between gap-2" style="font-size: 0.72rem;">
              <span :id="bodyHintId" class="text-secondary">
                Plain text with line breaks — wrapped in the SwitchFiber email layout when sent.
              </span>
              <span class="text-secondary">
                <strong class="text-body">{{ editorForm.bodyTemplate.length.toLocaleString() }}</strong> / 10,000 chars
              </span>
            </div>
            <small v-if="fieldErrors.bodyTemplate" :id="bodyErrorId" class="text-danger d-block">
              {{ fieldErrors.bodyTemplate }}
            </small>
          </div>

          <!-- SwitchFiber Branded Live Sample Preview -->
          <div class="col-12">
            <div class="rounded-3 border bg-body-tertiary overflow-hidden">
              <div class="px-3 py-2 border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
                <span class="small fw-semibold text-body">Sample Email Preview</span>
                <span
                  v-if="editorForm.attachContractDefault"
                  class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis d-inline-flex align-items-center gap-1"
                  style="font-size: 0.7rem;"
                >
                  <i class="pi pi-paperclip" style="font-size: 0.65rem;" aria-hidden="true"></i>
                  <span>Subscription Agreement PDF attached by default</span>
                </span>
              </div>

              <div class="p-3 bg-body d-flex flex-column gap-2">
                <div class="small">
                  <span class="text-secondary me-1">Subject:</span>
                  <strong class="text-body">{{ samplePreviewSubject || 'Enter a subject template above...' }}</strong>
                </div>

                <div class="rounded-3 border p-3 d-flex flex-column gap-2.5">
                  <div class="pb-2 d-flex align-items-baseline gap-2" style="border-bottom: 3px solid #D32F2F;">
                    <span class="fw-bold" style="color: #D32F2F; font-size: 1rem;">SwitchFiber</span>
                    <span class="text-secondary" style="font-size: 0.74rem;">Customer Support</span>
                  </div>

                  <div class="small text-body" style="white-space: pre-wrap; line-height: 1.55;">
                    {{ samplePreviewBody || 'Type a body template above to preview how it renders...' }}
                  </div>

                  <div class="pt-2 border-top text-secondary" style="font-size: 0.72rem;">
                    SwitchFiber Support &bull; 09154077565 / 09154077555 &bull; www.switchfiber.ph
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="col-12 d-flex flex-wrap align-items-center gap-4">
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch v-model="editorForm.isActive" input-id="email-tpl-active" :disabled="savingTemplate" />
              <label for="email-tpl-active" class="small mb-0">Active</label>
            </div>
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch v-model="editorForm.isDefault" input-id="email-tpl-default" :disabled="savingTemplate" />
              <label for="email-tpl-default" class="small mb-0">Default for this scope</label>
            </div>
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch v-model="editorForm.attachContractDefault" input-id="email-tpl-attach-pdf" :disabled="savingTemplate" />
              <label for="email-tpl-attach-pdf" class="small mb-0">Auto-attach Subscription Agreement PDF</label>
            </div>
          </div>
        </div>

        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button
            type="button"
            label="Cancel"
            severity="secondary"
            text
            :disabled="savingTemplate"
            @click="closeEditorDialog"
          />
          <Button
            type="submit"
            :label="editorDialog.editingId ? 'Save Changes' : 'Create Template'"
            :loading="savingTemplate"
          />
        </div>
      </form>
    </Dialog>

    <!-- Delete Confirmation Dialog -->
    <Dialog
      v-model:visible="deleteDialog.visible"
      modal
      header="Delete Email Template"
      :closable="!deletingTemplate"
      :style="{ width: '90vw', maxWidth: '450px' }"
    >
      <div class="d-flex align-items-start gap-3 py-2">
        <i class="pi pi-exclamation-triangle text-danger fs-4 flex-shrink-0" aria-hidden="true"></i>
        <div class="small text-body">
          Are you sure you want to delete email template <strong>{{ deleteDialog.template?.name }}</strong>
          (<span class="font-monospace">{{ deleteDialog.template?.code }}</span>)? This cannot be undone.
        </div>
      </div>
      <template #footer>
        <div class="d-flex justify-content-end gap-2 mt-2">
          <Button
            type="button"
            label="Cancel"
            severity="secondary"
            outlined
            size="small"
            :disabled="deletingTemplate"
            @click="deleteDialog.visible = false"
          />
          <Button
            type="button"
            label="Delete"
            icon="pi pi-trash"
            severity="danger"
            size="small"
            :loading="deletingTemplate"
            @click="confirmDeleteTemplate"
          />
        </div>
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, useId } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { EmailService } from '../services/email'
import {
  EMAIL_CATEGORY_LABELS,
  EMAIL_PLACEHOLDER_REFERENCE,
  EMAIL_TEMPLATE_SCOPE_LABELS,
  formatEmailProviderLabel,
  normalizeEmailTemplateRecord,
  renderEmailTemplate,
  unwrapApiPayload
} from '../utils/emailHelpers'

const router = useRouter()
const toast = useToast()

const codeFieldId = useId()
const codeHintId = useId()
const codeErrorId = useId()
const nameFieldId = useId()
const nameErrorId = useId()
const scopeFieldId = useId()
const categoryFieldId = useId()
const sortFieldId = useId()
const sortErrorId = useId()
const descFieldId = useId()
const subjectFieldId = useId()
const subjectHintId = useId()
const subjectErrorId = useId()
const bodyFieldId = useId()
const bodyHintId = useId()
const bodyErrorId = useId()

const codeInputRef = ref(null)
const nameInputRef = ref(null)
const sortInputRef = ref(null)
const subjectInputRef = ref(null)
const bodyTextareaRef = ref(null)

const loadingAll = ref(false)
const loadingTemplates = ref(false)
const savingTemplate = ref(false)
const deletingTemplate = ref(false)
const togglingTemplateId = ref(null)

const gatewayStatus = ref(null)
const templates = ref([])
const templatesError = ref('')
const scopeFilter = ref('ALL')
const categoryFilter = ref(null)
const includeInactive = ref(true)
const templateSearch = ref('')

const activeTokenTarget = ref('body')
const liveAnnouncement = ref('')

const editorDialog = reactive({
  visible: false,
  editingId: null
})
const editorError = ref('')
const fieldErrors = reactive({})
const fieldBlurred = reactive({})

const emptyEditorForm = () => ({
  code: '',
  name: '',
  scope: 'SUBSCRIBER',
  category: 'CUSTOMER',
  description: '',
  subjectTemplate: '',
  bodyTemplate: '',
  sortOrder: '100',
  isActive: true,
  isDefault: false,
  attachContractDefault: false
})
const editorForm = reactive(emptyEditorForm())

const deleteDialog = reactive({
  visible: false,
  template: null
})

const scopeFilterTabs = [
  { value: 'ALL', label: 'All Scopes' },
  { value: 'SUBSCRIBER', label: 'Subscribers' },
  { value: 'JOB_ORDER', label: 'Job Orders' },
  { value: 'SERVICE_ORDER', label: 'Service Orders' },
  { value: 'GENERAL', label: 'General' }
]

const scopeSelectOptions = [
  { value: 'SUBSCRIBER', label: 'Subscribers (SUBSCRIBER)' },
  { value: 'JOB_ORDER', label: 'Job Orders (JOB_ORDER)' },
  { value: 'SERVICE_ORDER', label: 'Service Orders (SERVICE_ORDER)' },
  { value: 'GENERAL', label: 'General (GENERAL)' }
]

const categoryFilterOptions = [
  { value: 'CUSTOMER', label: 'Customer Email' },
  { value: 'CONTRACT', label: 'Contract PDF' },
  { value: 'GENERAL', label: 'General Email' }
]

const categorySelectOptions = [
  { value: 'CUSTOMER', label: 'Customer Email (CUSTOMER)' },
  { value: 'CONTRACT', label: 'Contract PDF (CONTRACT)' },
  { value: 'GENERAL', label: 'General Email (GENERAL)' }
]

const gatewayModeText = computed(() => {
  if (!gatewayStatus.value) return ''
  const label = formatEmailProviderLabel(gatewayStatus.value.provider)
  if (!gatewayStatus.value.enabled) return `Email Disabled (${label})`
  return `Live (${label})`
})

const filteredTemplates = computed(() => {
  const q = templateSearch.value.trim().toLowerCase()
  return templates.value.filter(t => {
    if (scopeFilter.value !== 'ALL' && String(t.scope).toUpperCase() !== scopeFilter.value) {
      return false
    }
    if (categoryFilter.value && String(t.category).toUpperCase() !== categoryFilter.value) {
      return false
    }
    if (!q) return true
    return [t.code, t.name, t.subjectTemplate, t.bodyTemplate, t.description]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const placeholderTokensForEditor = computed(() =>
  EMAIL_PLACEHOLDER_REFERENCE.filter(item =>
    item.scope === 'ALL' || item.scope === editorForm.scope || editorForm.scope === 'GENERAL'
  )
)

const sampleVariablesMap = computed(() => {
  const map = {}
  EMAIL_PLACEHOLDER_REFERENCE.forEach(item => {
    map[item.key] = item.sample
  })
  return map
})

const samplePreviewSubject = computed(() =>
  renderEmailTemplate(editorForm.subjectTemplate, sampleVariablesMap.value)
)

const samplePreviewBody = computed(() =>
  renderEmailTemplate(editorForm.bodyTemplate, sampleVariablesMap.value)
)

const formatScopeLabel = (scope) => {
  const key = String(scope || '').toUpperCase()
  return EMAIL_TEMPLATE_SCOPE_LABELS[key] || scope || '-'
}

const formatCategoryLabel = (category) => {
  const key = String(category || '').toUpperCase()
  return EMAIL_CATEGORY_LABELS[key] || category || '-'
}

const loadStatus = async () => {
  try {
    const raw = await EmailService.getStatus()
    gatewayStatus.value = unwrapApiPayload(raw)
  } catch {
    gatewayStatus.value = null
  }
}

const loadTemplates = async ({ fresh = false } = {}) => {
  loadingTemplates.value = true
  templatesError.value = ''
  try {
    const raw = await EmailService.getTemplates({
      includeInactive: includeInactive.value,
      ...(fresh ? { fresh: true } : {})
    })
    const payload = unwrapApiPayload(raw)
    templates.value = Array.isArray(payload)
      ? payload.map(normalizeEmailTemplateRecord).filter(Boolean)
      : []
  } catch (err) {
    templates.value = []
    templatesError.value = err?.message || 'Unable to load email templates.'
  } finally {
    loadingTemplates.value = false
  }
}

const reloadAll = async ({ fresh = false } = {}) => {
  loadingAll.value = true
  try {
    await Promise.all([loadStatus(), loadTemplates({ fresh })])
  } finally {
    loadingAll.value = false
  }
}

const clearFieldError = (field) => {
  if (fieldErrors[field]) {
    delete fieldErrors[field]
  }
}

const resetEditorValidation = () => {
  editorError.value = ''
  liveAnnouncement.value = ''
  Object.keys(fieldErrors).forEach(k => delete fieldErrors[k])
  Object.keys(fieldBlurred).forEach(k => delete fieldBlurred[k])
}

const validateSingleField = (field) => {
  if (field === 'code') {
    const code = editorForm.code.trim().toUpperCase()
    if (!code) return 'Template code is required.'
    if (!/^[A-Za-z0-9][A-Za-z0-9_\-.]{1,63}$/.test(code)) {
      return 'Use 2-64 chars starting with a letter/digit (letters, digits, _, -, .).'
    }
    return ''
  }
  if (field === 'name') {
    const name = editorForm.name.trim()
    if (!name) return 'Template name is required.'
    if (name.length > 120) return 'Template name must not exceed 120 characters.'
    return ''
  }
  if (field === 'sortOrder') {
    const raw = String(editorForm.sortOrder ?? '').trim()
    if (!raw) return ''
    if (!/^\d+$/.test(raw)) return 'Sort order must be a whole number between 0 and 9999.'
    const num = Number(raw)
    if (num < 0 || num > 9999) return 'Sort order must be between 0 and 9999.'
    return ''
  }
  if (field === 'subjectTemplate') {
    const subject = editorForm.subjectTemplate.trim()
    if (!subject) return 'Subject template is required.'
    if (/[\r\n]/.test(subject)) return 'Subject template cannot contain line breaks.'
    if (subject.length > 250) return 'Subject template must not exceed 250 characters.'
    return ''
  }
  if (field === 'bodyTemplate') {
    const body = editorForm.bodyTemplate.trim()
    if (!body) return 'Email body template is required.'
    if (body.length > 10000) return 'Body template must not exceed 10,000 characters.'
    return ''
  }
  return ''
}

const validateFieldOnBlur = (field) => {
  fieldBlurred[field] = true
  const msg = validateSingleField(field)
  if (msg) {
    fieldErrors[field] = msg
    liveAnnouncement.value = msg
  } else {
    clearFieldError(field)
  }
}

const onFieldInput = (field) => {
  editorError.value = ''
  if (fieldErrors[field] && !validateSingleField(field)) {
    clearFieldError(field)
  }
}

const focusControl = (targetRef) => {
  const rootEl = targetRef.value?.$el || targetRef.value
  const inputEl = rootEl?.matches?.('input, textarea')
    ? rootEl
    : rootEl?.querySelector?.('input, textarea')
  if (inputEl && typeof inputEl.focus === 'function') {
    inputEl.focus()
  }
}

const openCreateDialog = () => {
  resetEditorValidation()
  Object.assign(editorForm, emptyEditorForm())
  activeTokenTarget.value = 'body'
  editorDialog.editingId = null
  editorDialog.visible = true
}

const openEditDialog = (tpl) => {
  resetEditorValidation()
  Object.assign(editorForm, {
    code: tpl.code || '',
    name: tpl.name || '',
    scope: tpl.scope || 'SUBSCRIBER',
    category: tpl.category || 'CUSTOMER',
    description: tpl.description || '',
    subjectTemplate: tpl.subjectTemplate || '',
    bodyTemplate: tpl.bodyTemplate || '',
    sortOrder: String(tpl.sortOrder ?? 100),
    isActive: tpl.isActive !== false,
    isDefault: Boolean(tpl.isDefault),
    attachContractDefault: Boolean(tpl.attachContractDefault)
  })
  activeTokenTarget.value = 'body'
  editorDialog.editingId = tpl.id
  editorDialog.visible = true
}

const closeEditorDialog = () => {
  editorDialog.visible = false
}

const onEditorVisibleChange = (nextVal) => {
  if (!savingTemplate.value) {
    editorDialog.visible = Boolean(nextVal)
  }
}

const insertTokenIntoEditor = async (token) => {
  const isSubject = activeTokenTarget.value === 'subject'
  const targetRef = isSubject ? subjectInputRef : bodyTextareaRef
  const fieldKey = isSubject ? 'subjectTemplate' : 'bodyTemplate'
  const rootEl = targetRef.value?.$el || targetRef.value
  const selector = isSubject ? 'input' : 'textarea'
  const controlEl = rootEl?.matches?.(selector) ? rootEl : rootEl?.querySelector?.(selector)

  if (controlEl && typeof controlEl.selectionStart === 'number') {
    const start = controlEl.selectionStart
    const end = controlEl.selectionEnd ?? start
    const cur = editorForm[fieldKey]
    editorForm[fieldKey] = `${cur.slice(0, start)}${token}${cur.slice(end)}`
    await nextTick()
    const pos = start + token.length
    controlEl.focus()
    controlEl.setSelectionRange(pos, pos)
  } else {
    editorForm[fieldKey] = `${editorForm[fieldKey]}${token}`
  }

  if (fieldErrors[fieldKey] && !validateSingleField(fieldKey)) {
    clearFieldError(fieldKey)
  }
}

const saveTemplate = async () => {
  editorError.value = ''
  const orderedFields = [
    { key: 'code', ref: codeInputRef },
    { key: 'name', ref: nameInputRef },
    { key: 'sortOrder', ref: sortInputRef },
    { key: 'subjectTemplate', ref: subjectInputRef },
    { key: 'bodyTemplate', ref: bodyTextareaRef }
  ]

  let firstInvalidRef = null
  for (const item of orderedFields) {
    const msg = validateSingleField(item.key)
    if (msg) {
      fieldErrors[item.key] = msg
      if (!firstInvalidRef) firstInvalidRef = item.ref
    } else {
      clearFieldError(item.key)
    }
  }

  if (firstInvalidRef) {
    liveAnnouncement.value = 'Please fix the highlighted email template fields.'
    await nextTick()
    focusControl(firstInvalidRef)
    return
  }

  const sortParsed = Number(editorForm.sortOrder)
  const payload = {
    code: editorForm.code.trim().toUpperCase(),
    name: editorForm.name.trim(),
    scope: editorForm.scope,
    category: editorForm.category,
    description: editorForm.description.trim() || null,
    subjectTemplate: editorForm.subjectTemplate.trim(),
    bodyTemplate: editorForm.bodyTemplate.trim(),
    sortOrder: Number.isFinite(sortParsed) ? Math.max(0, Math.min(9999, Math.trunc(sortParsed))) : 100,
    isActive: editorForm.isActive,
    isDefault: editorForm.isDefault,
    attachContractDefault: editorForm.attachContractDefault
  }

  savingTemplate.value = true
  try {
    if (editorDialog.editingId) {
      await EmailService.updateTemplate(editorDialog.editingId, payload)
      toast.add({ severity: 'success', summary: 'Template Updated', detail: `${payload.name} saved.`, life: 3000 })
    } else {
      await EmailService.createTemplate(payload)
      toast.add({ severity: 'success', summary: 'Template Created', detail: `${payload.name} created.`, life: 3000 })
    }
    editorDialog.visible = false
    await loadTemplates({ fresh: true })
  } catch (err) {
    editorError.value = err?.message || 'Unable to save email template.'
  } finally {
    savingTemplate.value = false
  }
}

const toggleTemplateActive = async (tpl, nextActive) => {
  const previousActive = Boolean(tpl.isActive)
  const targetActive = Boolean(nextActive)
  tpl.isActive = targetActive
  togglingTemplateId.value = tpl.id

  try {
    await EmailService.updateTemplate(tpl.id, {
      code: tpl.code,
      name: tpl.name,
      scope: tpl.scope,
      category: tpl.category,
      description: tpl.description || null,
      subjectTemplate: tpl.subjectTemplate,
      bodyTemplate: tpl.bodyTemplate,
      sortOrder: tpl.sortOrder,
      isActive: targetActive,
      isDefault: Boolean(tpl.isDefault),
      attachContractDefault: Boolean(tpl.attachContractDefault)
    })
    toast.add({
      severity: 'success',
      summary: targetActive ? 'Template Activated' : 'Template Deactivated',
      detail: tpl.name,
      life: 2500
    })
    await loadTemplates({ fresh: true })
  } catch (err) {
    tpl.isActive = previousActive
    toast.add({
      severity: 'error',
      summary: 'Update Failed',
      detail: err?.message || 'Unable to update email template status.',
      life: 4000
    })
  } finally {
    togglingTemplateId.value = null
  }
}

const openDeleteDialog = (tpl) => {
  deleteDialog.template = tpl
  deleteDialog.visible = true
}

const confirmDeleteTemplate = async () => {
  if (!deleteDialog.template) return
  deletingTemplate.value = true
  try {
    await EmailService.deleteTemplate(deleteDialog.template.id)
    toast.add({
      severity: 'success',
      summary: 'Template Deleted',
      detail: deleteDialog.template.name,
      life: 3000
    })
    deleteDialog.visible = false
    deleteDialog.template = null
    await loadTemplates({ fresh: true })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Delete Failed',
      detail: err?.message || 'Unable to delete email template.',
      life: 4000
    })
  } finally {
    deletingTemplate.value = false
  }
}

onMounted(() => {
  reloadAll()
})
</script>
