<!-- Gene - Dec, 11, 2026: admin card in Settings for opening Live or Staging in a new tab -->
<template>
  <div class="rounded-4 border bg-body-tertiary p-3 p-md-4 mb-4 sfa-tracker-settings-env-switch-card">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 pb-3 mb-3 border-bottom">
      <div>
        <div class="d-flex align-items-center flex-wrap gap-2">
          <h6 class="fw-bold text-body mb-0 d-flex align-items-center gap-2">
            <i class="pi pi-arrow-right-arrow-left text-primary"></i>
            <span>Environment Quick Switch</span>
          </h6>
          <span class="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 rounded-pill px-2.5 py-1 d-inline-flex align-items-center gap-1" style="font-size: 0.68rem;">
            <i class="pi pi-shield" style="font-size: 0.65rem;"></i>
            <span>Admin Only</span>
          </span>
        </div>
        <p class="small text-secondary mb-0 mt-1">
          Open Live or Staging in another browser tab. Each environment keeps its own login session and database.
        </p>
      </div>

      <span
        class="badge rounded-pill px-2.5 py-1 border fw-semibold font-monospace align-self-start align-self-sm-center"
        :class="currentEnvBadgeClass"
        style="font-size: 0.7rem;"
      >
        {{ envSwitch.currentShortTag }}
      </span>
    </div>

    <div class="row g-3">
      <div
        v-for="env in envSwitch.environments"
        :key="env.key"
        class="col-12 col-md-6"
      >
        <div
          class="p-3 rounded-3 bg-body border h-100 d-flex flex-column justify-content-between gap-2"
          :class="env.isCurrent ? (env.tone === 'warning' ? 'border-warning border-opacity-50' : 'border-success border-opacity-50') : ''"
        >
          <div>
            <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
              <span class="small fw-semibold text-body d-flex align-items-center gap-1.5">
                <i
                  :class="['pi', env.icon, env.tone === 'warning' ? 'text-warning-emphasis' : 'text-success']"
                  style="font-size: 0.85rem;"
                ></i>
                <span>{{ env.fullName }}</span>
              </span>
              <span
                v-if="env.isCurrent"
                class="badge rounded-pill px-2 py-0.5 border"
                :class="env.tone === 'warning' ? 'bg-warning bg-opacity-10 text-warning-emphasis border-warning border-opacity-25' : 'bg-success bg-opacity-10 text-success border-success border-opacity-25'"
                style="font-size: 0.66rem;"
              >
                Current
              </span>
            </div>

            <div class="d-flex align-items-center justify-content-between gap-2 mb-1.5">
              <code class="fw-bold text-body text-break" style="font-size: 0.84rem;">
                {{ env.baseUrl }}
              </code>
              <button
                type="button"
                class="btn btn-sm btn-link text-secondary p-1 flex-shrink-0"
                :title="`Copy ${env.fullName} URL`"
                @click="copyUrl(env)"
              >
                <i :class="copiedKey === env.key ? 'pi pi-check text-success' : 'pi pi-copy'"></i>
              </button>
            </div>

            <p class="text-secondary mb-0" style="font-size: 0.74rem; line-height: 1.4;">
              {{ env.description }}
            </p>
          </div>

          <div class="pt-2 border-top d-flex align-items-center justify-content-between gap-2">
            <span v-if="env.isCurrent" class="small text-secondary fw-medium">
              Current Environment
            </span>
            <a
              v-else
              :href="env.url"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-sm rounded-3 px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 text-decoration-none"
              :class="env.tone === 'warning' ? 'btn-outline-warning text-warning-emphasis' : 'btn-outline-success'"
            >
              <span>{{ env.actionLabel }} in New Tab</span>
              <i class="pi pi-external-link" style="font-size: 0.74rem;" aria-hidden="true"></i>
            </a>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  envSwitch: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['copied'])

const copiedKey = ref('')

const currentEnvBadgeClass = computed(() => {
  const tone = props.envSwitch?.currentBadgeTone
  if (tone === 'warning') {
    return 'bg-warning bg-opacity-10 text-warning-emphasis border-warning border-opacity-25'
  }
  if (tone === 'info') {
    return 'bg-info bg-opacity-10 text-info-emphasis border-info border-opacity-25'
  }
  return 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
})

const copyUrl = async (env) => {
  if (!env?.baseUrl || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(String(env.baseUrl))
    copiedKey.value = env.key
    emit('copied', { label: `${env.fullName} URL`, value: String(env.baseUrl) })
    setTimeout(() => {
      if (copiedKey.value === env.key) copiedKey.value = ''
    }, 2000)
  } catch {
    // Ignore clipboard permission errors
  }
}
</script>
