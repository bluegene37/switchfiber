<template>
  <aside 
    class="sidebar-wrapper d-flex flex-column flex-shrink-0 shadow-sm border-end bg-body sfa-tracker-sidebar"
    :inert="isOffscreen"
    :aria-hidden="isOffscreen ? 'true' : null"
    :style="{ zIndex: 1050, transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), width 0.25s cubic-bezier(0.4, 0, 0.2, 1)' }"
    :class="[
      isOpen ? 'transform-none' : 'transform-offcanvas',
      { 'is-collapsed': isCollapsed }
    ]"
  >
    <!-- Branding Header -->
    <div 
      class="d-flex align-items-center justify-content-between border-bottom overflow-hidden px-3 sfa-tracker-sidebar-brand" 
      style="height: 60px; min-height: 60px; max-height: 60px; flex-shrink: 0; box-sizing: border-box;"
    >
      <router-link 
        :to="defaultLandingRoute" 
        class="d-flex align-items-center gap-2.5 overflow-hidden text-decoration-none" 
        :class="{ 'justify-content-center w-100 px-0': isCollapsed }"
      >
        <!--
        <img src="/logo.png" alt="Switch Fiber Logo" class="flex-shrink-0" style="width: 45px; height: 45px; object-fit: contain;" />
        <div v-if="!isCollapsed" class="d-flex align-items-center gap-2 overflow-hidden">
          <span class="text-body fs-5 fw-bold tracking-wide text-nowrap">Switch Fiber</span>
        </div>
        -->
        <!-- Gene - Nov, 26, 2026: Render dynamic logo and brand name from ApplicationConfiguration store -->
        <img :src="appConfigStore.logoUrl" :alt="`${appConfigStore.brandName} Logo`" class="flex-shrink-0" style="width: 45px; height: 45px; object-fit: contain;" />
        <div v-if="!isCollapsed" class="d-flex align-items-center gap-2 overflow-hidden">
          <span class="text-body fs-5 fw-bold tracking-wide text-nowrap">{{ appConfigStore.brandName }}</span>
        </div>
      </router-link>
      <button 
        type="button" 
        class="btn btn-sm btn-link text-secondary p-1 d-md-none border-0 shadow-none text-decoration-none" 
        @click="$emit('close')"
        aria-label="Close sidebar"
      >
        <i class="pi pi-times fs-5"></i>
      </button>
    </div>

    <!-- Menu Search (hidden while collapsed or when API is offline) -->
    <div v-if="!isCollapsed && !isApiDown" class="px-2 pt-3 pb-0 sfa-tracker-sidebar-search">
      <div class="position-relative">
        <i class="pi pi-search position-absolute top-50 translate-middle-y text-secondary pointer-events-none" style="left: 0.65rem; font-size: 0.8rem; z-index: 2;"></i>
        <input
          v-model="menuSearch"
          type="text"
          class="form-control form-control-sm bg-body-tertiary border-0 shadow-none rounded-3"
          placeholder="Search menu..."
          aria-label="Search menu"
          style="padding-left: 2rem; padding-right: 2rem; height: 32px; font-size: 0.8125rem;"
        />
        <button
          v-if="menuSearch"
          type="button"
          class="btn btn-link position-absolute end-0 top-50 translate-middle-y me-1 p-1 text-secondary text-decoration-none shadow-none border-0"
          title="Clear search"
          aria-label="Clear menu search"
          style="line-height: 1; z-index: 3;"
          @click="menuSearch = ''"
        >
          <i class="pi pi-times" style="font-size: 0.7rem;"></i>
        </button>
      </div>
    </div>

    <!-- Navigation List -->
    <nav class="flex-grow-1 overflow-y-auto py-3 px-2 sfa-tracker-sidebar-nav">
      <!-- Fallback-menu warning (super admins only): the menu below is the
           built-in full set, not the stored access level configuration. -->
      <div
        v-if="showFallbackWarning"
        class="alert alert-warning d-flex align-items-start rounded-3 p-2 mb-2 border-warning"
        :class="isCollapsed ? 'justify-content-center' : 'gap-2'"
        role="alert"
        v-tooltip.right="isCollapsed ? fallbackWarningText : null"
      >
        <i class="pi pi-exclamation-triangle flex-shrink-0" :class="{ 'mt-1': !isCollapsed }" style="font-size: 0.85rem;"></i>
        <span v-if="!isCollapsed" style="font-size: 0.72rem; line-height: 1.35;">{{ fallbackWarningText }}</span>
      </div>

      <!-- Loading State (Modern Skeleton Shimmer) -->
      <div v-if="showSkeleton" class="d-flex flex-column gap-2 px-1">
        <div 
          v-for="n in 5" 
          :key="n" 
          class="d-flex align-items-center py-2 px-2.5 rounded opacity-75"
          :class="isCollapsed ? 'justify-content-center px-0' : 'gap-3'"
        >
          <div class="skeleton-box rounded-2 flex-shrink-0" style="width: 22px; height: 22px;"></div>
          <div v-if="!isCollapsed" class="skeleton-box rounded-2 flex-grow-1" :style="{ height: '16px', maxWidth: `${70 + ((n * 9) % 25)}%` }"></div>
        </div>
      </div>

      <!-- Navigation List -->
      <ul v-else-if="visibleMenuItems.length > 0" class="nav flex-column gap-1 p-0 m-0 sfa-tracker-sidebar-menu">
        <li class="nav-item" v-for="item in visibleMenuItems" :key="item.code || item.name">
          <!-- Item with NO children -->
          <router-link 
            v-if="!item.children"
            :to="item.path" 
            class="nav-link d-flex align-items-center rounded text-body opacity-75 sidebar-link text-decoration-none py-2"
            :class="isCollapsed ? 'justify-content-center px-0' : 'px-2.5'"
            active-class="bg-primary text-white opacity-100 active-link"
            exact-active-class="bg-primary text-white opacity-100 active-link"
            v-tooltip.right="isCollapsed ? item.name : null"
            @click="$emit('close')"
          >
            <i :class="['pi', item.icon, 'text-center', isCollapsed ? 'fs-5 me-0' : 'me-3']" style="width: 24px;"></i>
            <span v-if="!isCollapsed" class="small fw-semibold text-nowrap">{{ item.name }}</span>
          </router-link>

          <!-- Item WITH children -->
          <div v-else>
            <div 
              class="nav-link d-flex align-items-center rounded sidebar-link text-decoration-none py-2"
              :class="[
                isExpanded(item) && !isCollapsed ? 'text-primary fw-bold bg-body-tertiary' : 'text-body opacity-75 fw-semibold',
                isCollapsed ? 'justify-content-center px-0' : 'justify-content-between px-2.5'
              ]"
              style="cursor: pointer; user-select: none;"
              v-tooltip.right="isCollapsed ? item.name : null"
              @click="handleParentClick(item)"
            >
              <div class="d-flex align-items-center" :class="{ 'justify-content-center w-100': isCollapsed }">
                <i :class="['pi', item.icon, 'text-center', isCollapsed ? 'fs-5 me-0' : 'me-3']" style="width: 24px;"></i>
                <span v-if="!isCollapsed" class="small fw-semibold text-nowrap">{{ item.name }}</span>
              </div>
              <i v-if="!isCollapsed" :class="['pi', isExpanded(item) ? 'pi-chevron-down' : 'pi-chevron-right']" style="font-size: 0.75rem;"></i>
            </div>
            
            <!-- Submenu Items (visible only when expanded and not collapsed) -->
            <ul v-show="isExpanded(item) && !isCollapsed" class="nav flex-column ps-3 ms-3 mt-1 mb-2 gap-1 border-start">
              <li class="nav-item" v-for="child in item.children" :key="child.code || child.name">
                <router-link 
                  :to="child.path" 
                  class="nav-link d-flex align-items-center rounded text-body opacity-75 sidebar-link text-decoration-none py-1.5 px-2"
                  active-class="bg-primary text-white opacity-100 active-link"
                  exact-active-class="bg-primary text-white opacity-100 active-link"
                  @click="$emit('close')"
                >
                  <i :class="['pi', child.icon, 'text-center me-1']" style="width: 20px; font-size: 0.85rem;"></i>
                  <span class="small fw-semibold text-nowrap">{{ child.name }}</span>
                </router-link>
              </li>
            </ul>
          </div>
        </li>
      </ul>

      <!-- No search hits: distinct from having no menu access at all -->
      <div v-else-if="isSearchingMenu" class="text-center text-muted py-4 small sfa-tracker-sidebar-menu-no-match">
        <i class="pi pi-search-minus fs-4 mb-2 d-block opacity-50"></i>
        <span v-if="!isCollapsed">No menu matching "{{ menuSearch }}"</span>
      </div>

      <!-- Fallback Empty State (only once permissions have actually resolved) -->
      <div v-else class="text-center text-muted py-4 small sfa-tracker-sidebar-menu-empty">
        <i :class="isApiDown ? 'pi pi-cloud text-danger opacity-75' : 'pi pi-inbox opacity-50'" class="fs-4 mb-2 d-block"></i>
        <span v-if="!isCollapsed">{{ isApiDown ? 'API Offline · Settings Mode' : 'No menu access' }}</span>
      </div>
    </nav>
    
    <!-- Footer / Collapse Toggle, Settings & Logout -->
    <div class="p-2 border-top bg-body d-flex flex-column gap-1 sfa-tracker-sidebar-footer">
      <!-- Desktop Collapse Toggle Button -->
      <button 
        type="button"
        @click="$emit('toggle-collapse')" 
        class="nav-link w-100 d-none d-md-flex align-items-center rounded-3 text-body opacity-75 sidebar-link text-decoration-none py-2 text-start bg-transparent shadow-none border border-transparent sfa-tracker-sidebar-collapse-btn"
        :class="isCollapsed ? 'justify-content-center px-0' : 'px-2.5'"
        v-tooltip.right="isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'"
      >
        <div class="d-inline-flex align-items-center justify-content-center" :class="isCollapsed ? 'me-0' : 'me-3'" style="width: 24px; min-width: 24px; flex-shrink: 0;">
          <i :class="['pi', isCollapsed ? 'pi-angle-right' : 'pi-angle-left']" style="font-size: 1rem;"></i>
        </div>
        <span v-if="!isCollapsed" class="small fw-semibold text-nowrap">Collapse Sidebar</span>
      </button>

      <router-link 
        v-if="canAccessSettings"
        to="/settings" 
        class="nav-link d-flex align-items-center rounded-3 text-body opacity-75 sidebar-link text-decoration-none py-2 text-start border border-transparent sfa-tracker-sidebar-settings-link"
        :class="isCollapsed ? 'justify-content-center px-0' : 'px-2.5'"
        active-class="bg-primary text-white opacity-100 active-link"
        exact-active-class="bg-primary text-white opacity-100 active-link"
        v-tooltip.right="isCollapsed ? 'System Settings' : null"
        @click="$emit('close')"
      >
        <div class="d-inline-flex align-items-center justify-content-center" :class="isCollapsed ? 'me-0' : 'me-3'" style="width: 24px; min-width: 24px; flex-shrink: 0;">
          <i class="pi pi-cog" style="font-size: 1rem;"></i>
        </div>
        <span v-if="!isCollapsed" class="small fw-semibold text-nowrap">Settings</span>
      </router-link>

      <button 
        type="button"
        @click="handleLogout" 
        class="nav-link w-100 d-flex align-items-center rounded-3 text-decoration-none text-danger border bg-danger bg-opacity-10 hover-logout py-2 text-start shadow-none sfa-tracker-sidebar-logout-btn"
        :class="isCollapsed ? 'justify-content-center px-0' : 'px-2.5'"
        v-tooltip.right="isCollapsed ? 'Logout Account' : null"
      >
        <div class="d-inline-flex align-items-center justify-content-center" :class="isCollapsed ? 'me-0' : 'me-3'" style="width: 24px; min-width: 24px; flex-shrink: 0;">
          <i class="pi pi-sign-out" style="font-size: 1rem;"></i>
        </div>
        <span v-if="!isCollapsed" class="small fw-semibold text-nowrap">Logout</span>
      </button>

      <!-- Subtle Trademark -->
      <div v-if="!isCollapsed" class="text-center pt-2 pb-1 text-muted user-select-none" style="font-size: 0.68rem; opacity: 0.75;">
        <!-- <span>SwitchFiber &bull; Crafted by <strong class="fw-semibold text-body-secondary">HarmonyITC</strong></span> -->
        <!-- Gene - Nov, 26, 2026: Use dynamic brand name from ApplicationConfiguration -->
        <!-- <span>{{ appConfigStore.brandName }} &bull; Crafted by <strong class="fw-semibold text-body-secondary">HarmonyITC</strong></span> -->
        <!-- Gene - Dec, 11, 2026: link HarmonyITC credit in sidebar footer to harmonyitc.dev -->
        <span>{{ appConfigStore.brandName }} &bull; Crafted by <a href="https://harmonyitc.dev/" target="_blank" rel="noopener noreferrer" class="fw-semibold text-body-secondary text-decoration-none harmony-credit-link" title="Visit HarmonyITC (https://harmonyitc.dev/)">HarmonyITC</a></span>
        <!-- Gene - Dec, 6, 2026: show version, build number, and build timestamp in sidebar footer -->
        <div
          class="mt-1 font-monospace sfa-tracker-sidebar-version"
          style="font-size: 0.64rem; line-height: 1.35;"
          :title="appVersionInfo.tooltip"
        >
          <div>
            <span>{{ appVersionInfo.displayVersion }}</span>
            <span v-if="appVersionInfo.buildBadge"> &bull; {{ appVersionInfo.buildBadge }}</span>
          </div>
          <div v-if="appVersionInfo.buildTimeFormatted" class="opacity-75">
            {{ appVersionInfo.buildTimeFormatted }}
          </div>
        </div>
      </div>
    </div>
  </aside>

  <!-- Overlay for mobile when sidebar is open -->
  <div 
    v-if="isOpen" 
    class="position-fixed top-0 start-0 w-100 h-100 bg-dark bg-opacity-50 d-md-none sfa-tracker-sidebar-overlay" 
    style="z-index: 1040;" 
    @click="$emit('close')"
  ></div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
// Gene - Nov, 26, 2026: Load dynamic branding/logo settings from ApplicationConfiguration store
import { useAppConfigStore } from '../stores/appConfig'
// Gene - Dec, 6, 2026: read build version, GitHub run number, and timestamp for sidebar footer
import { getAppVersionInfo } from '../utils/appVersion'

const appConfigStore = useAppConfigStore()
const appVersionInfo = computed(() => getAppVersionInfo())
import { usePermissions } from '../composables/usePermissions'
import { MENU_CATALOG } from '../constants/menuCatalog'
import apiClient from '../services/api'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false
  },
  isCollapsed: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close', 'toggle-collapse'])

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const { allowedMenuCodes, canAccessSettings, fetchPermissions, hasLoadedPermissions, permissionsFallbackReason, isSuperAdmin, isApiDown, canAccess } = usePermissions()

const defaultLandingRoute = computed(() => isApiDown.value ? '/settings' : '/landing')

// Anyone on the fallback menu gets told why. Super admins see the full menu
// (and why they still have it); regular users are down to Settings when offline.
const showFallbackWarning = computed(() =>
  hasLoadedPermissions.value && (!!permissionsFallbackReason.value || isApiDown.value)
)

const fallbackWarningText = computed(() => {
  if (isApiDown.value) {
    return 'API Server Offline: The backend is unreachable or returned an error. All application menus and screens are hidden. System is parked on Settings.'
  }
  const cause = permissionsFallbackReason.value === 'empty'
    ? 'the access level API returned no menu permissions'
    : 'the access level API could not be reached'
  if (isSuperAdmin.value) {
    return `This is a fallback menu — ${cause}. You are seeing the full menu because you are a Super Admin user.`
  }
  return `Your menu access could not be loaded — ${cause}. Only Settings is available. You are not a super admin, so please check with your server administrator or the person in charge.`
})

// Permissions arrive from the API after mount. Until that first response lands,
// an empty allowedMenuCodes is "not known yet", not "no access" — so show the
// skeleton rather than flashing the empty state at every login.
const showSkeleton = computed(() => !hasLoadedPermissions.value)

const menuSearch = ref('')
const isSearchingMenu = computed(() => menuSearch.value.trim().length > 0)

// Below the md breakpoint the sidebar is translated off-canvas. It is still in
// the DOM, so without this its links stay tab-focusable and screen-reader
// visible while invisible on screen.
const isMobileViewport = ref(false)
let mobileQuery = null
const syncViewport = (e) => { isMobileViewport.value = e.matches }

const isOffscreen = computed(() => isMobileViewport.value && !props.isOpen)

// The menu tree is defined once in the catalog and shared with usePermissions,
// so a screen's identity, its permission key and its route never drift apart.
const rawMenuItems = ref(MENU_CATALOG)

// Nothing is expanded up front. A group opens only when the active route is one
// of its children (see checkAutoExpand) or when the user clicks it.
const expandedState = ref({})

const getItemKey = (item) => item?.code || item?.id || item?.name || ''

const isExpanded = (item) => {
  const key = getItemKey(item)
  if (!key) return false
  // While searching, every surviving group is open so the hits are visible.
  if (isSearchingMenu.value) return true
  return !!expandedState.value[key]
}

const handleParentClick = (item) => {
  const key = getItemKey(item)
  if (!key) return
  if (props.isCollapsed) {
    emit('toggle-collapse')
    expandedState.value[key] = true
  } else {
    expandedState.value[key] = !expandedState.value[key]
  }
}

const checkAutoExpand = (currentPath) => {
  if (!currentPath) return
  rawMenuItems.value.forEach(item => {
    const key = getItemKey(item)
    if (key && item.children && item.children.some(child => child.path === currentPath)) {
      expandedState.value[key] = true
    }
  })
}

// Auto-expand parent category if current active route matches a child submenu
watch(() => route.path, (currentPath) => {
  checkAutoExpand(currentPath)
}, { immediate: true })

const handleLogout = () => {
  authStore.logout()
  router.push('/login')
}



onMounted(() => {
  fetchPermissions()
  checkAutoExpand(route.path)
  window.addEventListener('accesslevelmenu-updated', fetchPermissions)

  mobileQuery = window.matchMedia('(max-width: 767.98px)')
  isMobileViewport.value = mobileQuery.matches
  mobileQuery.addEventListener('change', syncViewport)
})

onUnmounted(() => {
  window.removeEventListener('accesslevelmenu-updated', fetchPermissions)
  mobileQuery?.removeEventListener('change', syncViewport)
})

watch(() => authStore.user, () => {
  fetchPermissions()
}, { deep: true })

const filteredMenuItems = computed(() => {
  if (!rawMenuItems.value || !Array.isArray(rawMenuItems.value)) return []
  const allowed = new Set(allowedMenuCodes.value || [])
  // Home is permanently available to all authenticated users and is not configured in the menu list
  allowed.add('landing')
  allowed.add('H1')
  // Access Level Management is always visible to Super Admins when API is up, even with no
  // AccesslevelMenu row granting it. When API is down, all data maintenance is hidden.
  if (isSuperAdmin.value && !isApiDown.value) {
    allowed.add('users-management.access-level')
    allowed.add('AL1')
  }
  return rawMenuItems.value
    .map(item => {
      if (item.children && Array.isArray(item.children)) {
        // A child is shown only if the child itself is allowed.
        // The parent folder is automatically shown if it has at least one valid child.
        const validChildren = item.children.filter(child => {
          if (!child) return false
          const isAllowedByCode = allowed.has(child.code)
          const isAllowedByShortCode = child.shortCode && allowed.has(child.shortCode)
          const isAllowedByCanAccess = canAccess(child.code) || (child.shortCode && canAccess(child.shortCode))
          return isAllowedByCode || isAllowedByShortCode || isAllowedByCanAccess
        })
        if (validChildren.length > 0) {
          return { ...item, children: validChildren }
        }
        return null
      }
      const isAllowedByCode = allowed.has(item.code)
      const isAllowedByShortCode = item.shortCode && allowed.has(item.shortCode)
      const isAllowedByCanAccess = canAccess(item.code) || (item.shortCode && canAccess(item.shortCode))
      return (isAllowedByCode || isAllowedByShortCode || isAllowedByCanAccess) ? item : null
    })
    .filter(Boolean)
})

/**
 * The permitted menu narrowed by the search box.
 *
 * A group is kept when its own name matches (with all its children), or when
 * some of its children match (with only those children).
 */
const visibleMenuItems = computed(() => {
  const q = menuSearch.value.trim().toLowerCase()
  if (!q) return filteredMenuItems.value

  const matches = (name) => String(name || '').toLowerCase().includes(q)

  return filteredMenuItems.value
    .map(item => {
      if (!item.children) return matches(item.name) ? item : null
      if (matches(item.name)) return item
      const hits = item.children.filter(child => matches(child.name))
      return hits.length ? { ...item, children: hits } : null
    })
    .filter(Boolean)
})

// The search box is hidden when collapsed, so a filter left behind would
// silently hide icons with no visible cause.
watch(() => props.isCollapsed, (collapsed) => {
  if (collapsed) menuSearch.value = ''
})
</script>

<style scoped>
.sidebar-link {
  transition: all 0.2s ease-in-out;
  text-decoration: none !important;
}
.sidebar-link:hover:not(.active-link) {
  background-color: var(--bs-primary-bg-subtle, #fef2f3) !important;
  color: var(--bs-primary, #e74c5a) !important;
  opacity: 1 !important;
  text-decoration: none !important;
}
.sidebar-link:hover:not(.active-link) i {
  color: var(--bs-primary, #e74c5a) !important;
}

/* Explicit high-contrast white text & icons for active / parked sidebar links */
.sidebar-link.active-link,
.sidebar-link.router-link-active,
.sidebar-link.router-link-exact-active,
.active-link,
.active-link i,
.active-link span {
  color: #ffffff !important;
  background-color: var(--bs-primary) !important;
  opacity: 1 !important;
}

.hover-logout {
  transition: all 0.2s ease-in-out;
  border: 1px solid rgba(var(--bs-primary-rgb, 231, 76, 90), 0.2) !important;
}
.hover-logout:hover {
  background-color: var(--bs-danger) !important;
  color: #ffffff !important;
  border-color: var(--bs-danger) !important;
}

.hover-bg:hover {
  background-color: var(--bs-secondary-bg);
}

/* Gene - Dec, 11, 2026: hover style for external credit link */
.harmony-credit-link:hover {
  color: var(--bs-primary) !important;
  text-decoration: underline !important;
}

.sidebar-wrapper {
  position: fixed !important;
  top: 0;
  left: 0;
  bottom: 0;
  /* dvh tracks the visible viewport on mobile, where the URL bar makes 100vh
     taller than the screen and pushes the Logout footer out of reach. */
  height: 100vh;
  height: 100dvh;
  width: 260px;
  max-width: 85vw;
  z-index: 1050;
  box-shadow: 0 0.5rem 1.5rem rgba(0, 0, 0, 0.2);
  padding-bottom: env(safe-area-inset-bottom);
}
.transform-offcanvas {
  transform: translateX(-100%);
}
.transform-none {
  transform: translateX(0);
}

@media (min-width: 768px) {
  .sidebar-wrapper {
    position: static !important;
    transform: none !important;
    box-shadow: none !important;
    width: 250px;
  }
  .sidebar-wrapper.is-collapsed {
    width: 60px;
  }
}

.skeleton-box {
  background: linear-gradient(90deg, var(--bs-tertiary-bg, rgba(108, 117, 125, 0.12)) 25%, var(--bs-secondary-bg, rgba(108, 117, 125, 0.28)) 50%, var(--bs-tertiary-bg, rgba(108, 117, 125, 0.12)) 75%);
  background-size: 200% 100%;
  animation: skeleton-shimmer 1.5s infinite linear;
}

@keyframes skeleton-shimmer {
  0% {
    background-position: -200% 0;
  }
  100% {
    background-position: 200% 0;
  }
}
</style>
