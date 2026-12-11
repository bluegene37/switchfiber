// Gene - Dec, 11, 2026: shared reactive state for Live/Staging quick-switch links across Navbar, Banner, and Settings
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAppConfigStore } from '../stores/appConfig.js'
import { canSwitchEnvironment } from './usePermissions.js'
import { resolveEnvironmentSwitchState } from '../utils/appEnvironment.js'
import { fetchRuntimeServerInfo } from '../utils/serverDatabaseInfo.js'

const sharedRuntimeInfo = ref(null)
let pendingRuntimeFetch = null

function ensureRuntimeInfoLoaded() {
  if (!canSwitchEnvironment.value) return
  if (sharedRuntimeInfo.value || pendingRuntimeFetch) return
  if (typeof window === 'undefined' || typeof fetch !== 'function') return

  pendingRuntimeFetch = fetchRuntimeServerInfo()
    .then((info) => {
      if (info && typeof info === 'object') {
        sharedRuntimeInfo.value = info
      }
    })
    .catch(() => {
      // Ignore optional /runtime-info errors so defaults still render
    })
    .finally(() => {
      pendingRuntimeFetch = null
    })
}

export function useEnvironmentSwitch({ runtimeInfo = null } = {}) {
  const appConfigStore = useAppConfigStore()
  let route = null
  try {
    route = useRoute()
  } catch {
    route = null
  }

  watch(
    canSwitchEnvironment,
    (allowed) => {
      if (allowed) ensureRuntimeInfoLoaded()
    },
    { immediate: true }
  )

  const effectiveRuntimeInfo = computed(() => {
    const provided = runtimeInfo && typeof runtimeInfo === 'object' && 'value' in runtimeInfo
      ? runtimeInfo.value
      : runtimeInfo
    return provided || sharedRuntimeInfo.value || null
  })

  const envSwitch = computed(() => {
    const envVars = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}
    const hostname = typeof window !== 'undefined' && window.location ? window.location.hostname : ''
    const routePath = route && route.path ? String(route.path) : ''

    return resolveEnvironmentSwitchState({
      explicitEnv: envVars.VITE_APP_ENV || '',
      runtimeAppEnv: effectiveRuntimeInfo.value?.appEnv || '',
      hostname,
      routePath,
      runtimeInfo: effectiveRuntimeInfo.value,
      appConfigs: appConfigStore.configs,
      envVars
    })
  })

  const showEnvQuickSwitch = computed(
    () => canSwitchEnvironment.value && envSwitch.value.switchTargets.length > 0
  )
  const liveEnv = computed(() => envSwitch.value.liveEnv)
  const stagingEnv = computed(() => envSwitch.value.stagingEnv)
  const switchTargets = computed(() => envSwitch.value.switchTargets)
  const primaryTarget = computed(() => envSwitch.value.primaryTarget)

  return {
    canSwitchEnvironment,
    envSwitch,
    showEnvQuickSwitch,
    liveEnv,
    stagingEnv,
    switchTargets,
    primaryTarget
  }
}
