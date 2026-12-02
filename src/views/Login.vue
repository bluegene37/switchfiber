<template>
  <div class="card shadow-lg border-0 rounded-4 p-4 p-sm-5 bg-body sfa-tracker-login-card" style="width: 100%; max-width: 420px;">
    <div class="text-center mb-4">
      <!--
      <div class="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary bg-opacity-10 mb-3 shadow-sm p-2" style="width: 64px; height: 64px;">
        <img src="/logo.png" alt="Switch Fiber Logo" style="width: 40px; height: 40px; object-fit: contain;" />
      </div>
      <h2 class="fw-bolder text-body mb-1">Switch Fiber</h2>
      <p class="small text-secondary fw-medium">Distributed Fiber Network Management</p>
      -->
      <!-- Gene - Nov, 26, 2026: Dynamic logo, brand name, and subtitle from ApplicationConfiguration -->
      <div class="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary bg-opacity-10 mb-3 shadow-sm p-2" style="width: 64px; height: 64px;">
        <img :src="appConfigStore.logoUrl" :alt="`${appConfigStore.brandName} Logo`" style="width: 40px; height: 40px; object-fit: contain;" />
      </div>
      <h2 class="fw-bolder text-body mb-1">{{ appConfigStore.brandName }}</h2>
      <p class="small text-secondary fw-medium">{{ appConfigStore.loginSubtitle }}</p>
    </div>

    <!-- Backend Unavailable Banner: the API host answered with a 5xx / IIS
         error page, timed out, or could not be reached at all. The credentials
         were never checked, so say so and tell the user who to report it to. -->
    <div v-if="backendError" class="alert alert-danger d-flex align-items-start rounded-3 p-3 mb-3 small sfa-tracker-login-backend-down" role="alert">
      <i class="pi pi-server me-2 fs-5 flex-shrink-0 mt-1"></i>
      <div class="flex-grow-1">
        <div class="fw-bold">Backend API is unavailable</div>
        <div class="mt-1">This is not a problem with your username or password.</div>
        <div class="mt-1 fw-semibold">Please report this to the Backend Team.</div>
        <div class="mt-2 text-break font-monospace opacity-75" style="font-size: 0.72rem;">
          {{ backendError.technical }}
        </div>
      </div>
    </div>

    <!-- Error Alert Banner -->
    <div v-else-if="errorMessage" class="alert alert-danger d-flex align-items-center rounded-3 p-2.5 mb-3 small sfa-tracker-login-error" role="alert">
      <i class="pi pi-exclamation-triangle me-2 fs-5 flex-shrink-0"></i>
      <div>{{ errorMessage }}</div>
    </div>

    <!-- Informational Banner (password reset feedback) -->
    <div v-if="infoMessage" class="alert alert-info d-flex align-items-center rounded-3 p-2.5 mb-3 small sfa-tracker-login-info" role="status">
      <i class="pi pi-info-circle me-2 fs-5 flex-shrink-0"></i>
      <div>{{ infoMessage }}</div>
    </div>

    <!-- novalidate: the browser's own bubble is transient, unstyled, and names only
         the first empty field. Handing the check to handleLogin puts the message in
         the same banner a rejected sign-in uses, so both failures read alike. -->
    <form class="sfa-tracker-login-form" novalidate @submit.prevent="handleLogin">
      <div class="mb-3">
        <label for="usernameOrEmail" class="form-label small fw-semibold text-secondary">Username or Email</label>
        <div class="login-field-group border rounded-3 bg-body d-flex align-items-center px-3">
          <i class="pi pi-user text-secondary flex-shrink-0 me-2" style="font-size: 0.95rem;"></i>
          <InputText 
            v-model="usernameOrEmail" 
            id="usernameOrEmail" 
            type="text" 
            required 
            class="form-control border-0 shadow-none bg-transparent ps-0 py-2 w-100" 
            placeholder="Enter username or email" 
          />
        </div>
      </div>

      <div class="mb-3">
        <label for="password" class="form-label small fw-semibold text-secondary">Password</label>
        <div class="login-field-group border rounded-3 bg-body d-flex align-items-center px-3">
          <i class="pi pi-lock text-secondary flex-shrink-0 me-2" style="font-size: 0.95rem;"></i>
          <!--
          <Password 
            v-model="password" 
            inputId="password"
            :toggleMask="true" 
            :feedback="false"
            required 
            class="flex-grow-1 border-0 shadow-none bg-transparent"
            inputClass="form-control border-0 shadow-none bg-transparent ps-0 py-2 w-100"
            placeholder="Enter password"
          />
          -->
            <!--
            :pt="{
              maskIcon: { role: 'button', tabindex: '0', 'aria-label': 'Show password' },
              unmaskIcon: { role: 'button', tabindex: '0', 'aria-label': 'Hide password' }
            }"
            -->
            <!-- Gene - Dec, 2, 2026: PrimeVue renders unmaskIcon while hidden and maskIcon while visible; clear aria-hidden so icon acts as accessible button -->
            <Password 
              v-model="password" 
              inputId="password"
              :toggleMask="true" 
              :feedback="false"
              required 
              class="flex-grow-1 border-0 shadow-none bg-transparent"
              inputClass="form-control border-0 shadow-none bg-transparent ps-0 py-2 w-100"
              placeholder="Enter password"
              :pt="{
                unmaskIcon: { role: 'button', tabindex: '0', 'aria-hidden': 'false', 'aria-label': 'Show password' },
                maskIcon: { role: 'button', tabindex: '0', 'aria-hidden': 'false', 'aria-label': 'Hide password' }
              }"
            />
        </div>
      </div>

      <div class="d-flex align-items-center justify-content-between mt-3 mb-4">
        <div class="d-flex align-items-center">
          <Checkbox v-model="rememberMe" inputId="remember-me" :binary="true" />
          <label for="remember-me" class="ms-2 small text-secondary" style="cursor: pointer;">
            Remember me
          </label>
        </div>
        <!-- Gene - Oct, 29, 2026: Hidden forgot password link pending backend API availability -->
        <!--
        <div class="small">
          <button type="button" @click="handleForgotPassword" :disabled="isResetting" class="btn btn-link p-0 border-0 shadow-none align-baseline fw-semibold text-primary text-decoration-none small">
            {{ isResetting ? 'Sending…' : 'Forgot password?' }}
          </button>
        </div>
        -->
      </div>

      <button 
        type="submit" 
        :disabled="isLoading" 
        class="btn btn-primary w-100 py-2.5 fw-bold shadow-sm sfa-tracker-login-submit-btn"
      >
        <span v-if="!isLoading">Sign in</span>
        <span v-else class="d-flex align-items-center justify-content-center gap-2">
          <i class="pi pi-spinner pi-spin"></i> Authenticating...
        </span>
      </button>
    </form>
    
    <div class="mt-4 text-center small text-muted">
      <!-- <p class="mb-0" style="font-size: 0.75rem;">Switch Fiber Network Operations &copy; 2026</p> -->
      <!-- Gene - Nov, 26, 2026: Dynamic footer text from ApplicationConfiguration -->
      <p class="mb-0" style="font-size: 0.75rem;">{{ appConfigStore.footerText }} &copy; 2026</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
// Gene - Nov, 26, 2026: Read dynamic logo, brand name, subtitle, and footer from ApplicationConfiguration store
import { useAppConfigStore } from '../stores/appConfig'

const appConfigStore = useAppConfigStore()
import { ensurePermissionsLoaded, canAccess, isApiDown } from '../composables/usePermissions'
import apiClient from '../services/api'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Checkbox from 'primevue/checkbox'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const usernameOrEmail = ref('')
const password = ref('')
const rememberMe = ref(true)
const isLoading = ref(false)
const isResetting = ref(false)
const errorMessage = ref(null)
const infoMessage = ref(null)
// { technical } when the failure is the backend itself rather than the credentials.
const backendError = ref(null)

// One monospace line for the Backend Team: the status code plus whatever the
// server said. IIS titles already lead with "HTTP Error 500.31", so the code
// is only prefixed when the message does not carry it.
const describeBackendFailure = (error) => {
  const detail = String(error.message || 'The API server did not respond.').trim()
  const status = Number(error.status) || 0
  if (!status || /^HTTP\b/i.test(detail)) return detail
  return `HTTP ${status} \u2022 ${detail}`
}

// A login attempt can only be "wrong credentials" if the API actually ran the
// check. A 5xx (including the IIS "HTTP Error 500.31 - Failed to load ASP.NET
// Core runtime" page), a timeout (408) or no response at all (status 0) means
// the backend never got that far.
const isBackendDown = (error) => {
  if (!error || typeof error !== 'object') return false
  if (error.isCanceled) return false
  if (error.isNetworkError) return true
  const status = Number(error.status)
  return status === 0 || status === 408 || status >= 500
}

const handleLogin = async () => {
  // Submitting an incomplete form used to return silently, leaving only a red border
  // on one field and no explanation — the button simply looked broken. Name what is
  // missing instead, in the same banner a failed sign-in uses.
  const missingUser = !usernameOrEmail.value.trim()
  const missingPassword = !password.value
  if (missingUser || missingPassword) {
    infoMessage.value = null
    backendError.value = null
    errorMessage.value = missingUser && missingPassword
      ? 'Enter your username or email and your password.'
      : missingUser
        ? 'Enter your username or email.'
        : 'Enter your password.'
    return
  }

  isLoading.value = true
  errorMessage.value = null
  backendError.value = null
  infoMessage.value = null
  try {
    await authStore.login({
      usernameOrEmail: usernameOrEmail.value,
      password: password.value,
      rememberMe: rememberMe.value
    })
    // Resolve the appropriate landing screen: Home (/landing) is the default screen.
    // When API is down, gracefully fallback to /settings.
    await ensurePermissionsLoaded()
    const defaultLanding = isApiDown.value ? '/settings' : '/landing'
    const redirect = typeof route.query.redirect === 'string' &&
                     route.query.redirect !== '/' &&
                     route.query.redirect !== '/login' &&
                     route.query.redirect !== '/landing' &&
                     route.query.redirect !== '/home'
      ? route.query.redirect
      : defaultLanding
    router.push(redirect.startsWith('/') ? redirect : defaultLanding)
  } catch (error) {
    if (isBackendDown(error)) {
      backendError.value = { technical: describeBackendFailure(error) }
    } else {
      errorMessage.value = error.message || 'Failed to authenticate. Please check your credentials.'
    }
  } finally {
    isLoading.value = false
  }
}

const handleForgotPassword = async () => {
  errorMessage.value = null
  backendError.value = null
  infoMessage.value = null

  const entered = usernameOrEmail.value.trim()
  if (!entered.includes('@')) {
    infoMessage.value = 'Enter your account email address above, then tap "Forgot password?" again.'
    return
  }

  isResetting.value = true
  try {
    await apiClient.post('/Auth/request-password-reset', { email: entered })
  } catch {
    // Deliberately not surfaced: a per-address error would reveal which
    // addresses have accounts.
  } finally {
    isResetting.value = false
    infoMessage.value = `If an account exists for ${entered}, a reset link is on its way. Check your inbox.`
  }
}
</script>

<style scoped>
.login-field-group {
  height: 44px;
  transition: border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out;
}

.login-field-group:focus-within {
  border-color: var(--bs-primary) !important;
  box-shadow: 0 0 0 3px rgba(var(--bs-primary-rgb, 231, 76, 90), 0.18) !important;
}

:deep(.login-field-group .p-password),
:deep(.login-field-group .p-password-input) {
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
  outline: none !important;
}

.login-field-group .form-control,
.login-field-group .form-control:focus,
.login-field-group .p-inputtext,
.login-field-group .p-inputtext:focus,
.login-field-group input,
.login-field-group input:focus {
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
  outline: none !important;
}
</style>
