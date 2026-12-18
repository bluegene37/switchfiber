import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useTheme } from './useTheme'
import { menuCodeForPath } from '../constants/menuCatalog'
import { canAccess, usePermissions } from './usePermissions'
// import { ApplicationService } from '../services/applications'
// import { JobOrderService } from '../services/jobOrders'
// Gene - Dec, 12, 2026: use v2 search endpoints for Applications and JobOrders in global search
import { CrudService } from '../services/crud'
import { parseV2PagedResponse } from '../utils/v2ReadApi'
import { UserService } from '../services/users'
import { PlanService } from '../services/plans'

const RECENT_SEARCHES_KEY = 'switchfiber_recent_searches_v1'
const MAX_RECENT_ITEMS = 5

export function useSearch() {
  const router = useRouter()
  const { toggleTheme, isDark } = useTheme()
  const { canManageIntegrations } = usePermissions()

  const searchQuery = ref('')
  const isSearchOpen = ref(false)
  const isLoading = ref(false)
  const selectedIndex = ref(0)
  const recentSearches = ref([])

  // Store active AbortController for request cancellation
  let activeAbortController = null
  let debounceTimeout = null

  // 1. Static App Navigation Scopes
  const navigationItems = [
    { id: 'nav-dashboard-main', category: 'Navigation', title: 'Main Dashboard', subtitle: 'System metrics, KPI stats, & real-time subscriber overview', icon: 'pi pi-objects-column', route: '/dashboard/main' },
    { id: 'nav-dashboard-accounting', category: 'Navigation', title: 'Accounting Dashboard', subtitle: 'Billed revenue, collections, invoice receivables, & MRR', icon: 'pi pi-wallet', route: '/dashboard/accounting' },
    { id: 'nav-application', category: 'Navigation', title: 'All Application', subtitle: 'Customer fiber connection applications', icon: 'pi pi-file-edit', route: '/application' },
    { id: 'nav-application-inprogress', category: 'Navigation', title: 'In Progress Applications', subtitle: 'Processing customer applications', icon: 'pi pi-clock', route: '/application/in-progress' },
    { id: 'nav-application-done', category: 'Navigation', title: 'Done Applications', subtitle: 'Completed customer applications', icon: 'pi pi-check-circle', route: '/application/done' },
    { id: 'nav-application-approved', category: 'Navigation', title: 'Approved Applications', subtitle: 'Verified & approved customer applications', icon: 'pi pi-verified', route: '/application/approved' },
    { id: 'nav-job-orders', category: 'Navigation', title: 'All Job Orders', subtitle: 'Field installation & repair dispatch tickets', icon: 'pi pi-ticket', route: '/job-orders' },
    { id: 'nav-job-orders-inprogress', category: 'Navigation', title: 'In Progress Job Orders', subtitle: 'Dispatch tickets currently being worked', icon: 'pi pi-clock', route: '/job-orders/inprogress' },
    { id: 'nav-job-orders-completed', category: 'Navigation', title: 'Completed Job Orders', subtitle: 'Finished installation & repair tickets', icon: 'pi pi-check-circle', route: '/job-orders/completed' },
    { id: 'nav-job-orders-activated', category: 'Navigation', title: 'Activated Job Orders', subtitle: 'Tickets with activated subscriber service', icon: 'pi pi-verified', route: '/job-orders/activated' },
    // Gene - Dec, 14, 2026: Stop Clock quick navigation shortcut
    { id: 'nav-stop-clock', category: 'Navigation', title: 'Stop Clock', subtitle: 'Job Order & Service Order stop clock history and active timers', icon: 'pi pi-stopwatch', route: '/stop-clock' },
    // Gene - Dec, 15, 2026: GPS Tracking quick navigation shortcut
    { id: 'nav-gps-tracking', category: 'Navigation', title: 'GPS Tracking', subtitle: 'Field technician GPS tracking (In Progress)', icon: 'pi pi-map-marker', route: '/gps-tracking' },
    // Gene - Nov, 23, 2026: Added Subscribers navigation item under Subscribers menu
    { id: 'nav-subscribers', category: 'Navigation', title: 'Subscribers', subtitle: 'Subscriber accounts & directory (In Progress)', icon: 'pi pi-id-card', route: '/subscribers' },
    { id: 'nav-email-history', category: 'Navigation', title: 'Email History', subtitle: 'Sent, not sent, and failed outbound email logs', icon: 'pi pi-envelope', route: '/communications/email-history' },
    { id: 'nav-sms-history', category: 'Navigation', title: 'SMS History', subtitle: 'Sent, not sent, and failed outbound SMS (text) logs', icon: 'pi pi-comments', route: '/communications/sms-history' },
    { id: 'nav-email-templates', category: 'Navigation', title: 'Email Templates', subtitle: 'Manage reusable email templates for Subscribers, Job Orders, and Service Orders', icon: 'pi pi-file-edit', route: '/communications/email-templates' },
    { id: 'nav-sms-templates', category: 'Navigation', title: 'SMS Templates', subtitle: 'Manage reusable SMS (text) templates & logs', icon: 'pi pi-comment', route: '/communications/sms-templates' },
    { id: 'nav-billing', category: 'Navigation', title: 'Billing & Payments', subtitle: 'Customer billing details & invoices', icon: 'pi pi-credit-card', route: '/billing' },
    { id: 'nav-invoice', category: 'Navigation', title: 'Invoices', subtitle: 'Generated billing invoices & statements', icon: 'pi pi-receipt', route: '/invoice' },
    { id: 'nav-lcp', category: 'Navigation', title: 'LCP Maintenance', subtitle: 'Local Control Point cabinets', icon: 'pi pi-server', route: '/lcp' },
    { id: 'nav-lcnap', category: 'Navigation', title: 'LCNAP Maintenance', subtitle: 'LCNAP splitter box maintenance', icon: 'pi pi-sitemap', route: '/lcnap' },
    { id: 'nav-lcnap-port', category: 'Navigation', title: 'LCNAP Ports', subtitle: 'LCNAP fiber port allocations', icon: 'pi pi-box', route: '/lcnap_port' },
    { id: 'nav-nap', category: 'Navigation', title: 'NAP Management', subtitle: 'Network Access Points configuration', icon: 'pi pi-globe', route: '/nap' },
    { id: 'nav-port', category: 'Navigation', title: 'Port Management', subtitle: 'Fiber port status & assignments', icon: 'pi pi-share-alt', route: '/port' },
    { id: 'nav-vlan', category: 'Navigation', title: 'VLAN Settings', subtitle: 'Virtual LAN network segmentation', icon: 'pi pi-shield', route: '/vlan' },
    { id: 'nav-router', category: 'Navigation', title: 'Router Management', subtitle: 'Core & edge router configurations', icon: 'pi pi-desktop', route: '/router' },
    { id: 'nav-plan', category: 'Navigation', title: 'Fiber Plans', subtitle: 'Bandwidth packages & pricing tiers', icon: 'pi pi-tags', route: '/plan' },
    // Gene - Nov, 25, 2026: Added Status File Maintenance entry to global search
    { id: 'nav-status', category: 'Navigation', title: 'Status', subtitle: 'Manage status codes, descriptions, and module type mappings', icon: 'pi pi-flag', route: '/status' },
    { id: 'nav-user', category: 'Navigation', title: 'User Accounts', subtitle: 'System users & admin accounts', icon: 'pi pi-users', route: '/user' },
    // Gene - Nov, 23, 2026: Added Tech navigation item under Users Management
    { id: 'nav-tech', category: 'Navigation', title: 'Tech', subtitle: 'Field Installation Team (FIT1) technicians', icon: 'pi pi-wrench', route: '/tech' },
    // Gene - Dec, 13, 2026: Teams management screen shortcut
    { id: 'nav-teams', category: 'Navigation', title: 'Teams', subtitle: 'Manage department teams, rosters, and work assignments', icon: 'pi pi-users', route: '/teams' },
    { id: 'nav-access-level', category: 'Navigation', title: 'Access Levels & Permissions', subtitle: 'Role-based access control matrix', icon: 'pi pi-lock', route: '/access_level' },
    { id: 'nav-api-viewer', category: 'Navigation', title: 'API Data Viewer', subtitle: 'Inspect raw JSON endpoints & API tables', icon: 'pi pi-database', route: '/data-viewer' },
    { id: 'nav-models', category: 'Navigation', title: 'Models', subtitle: 'Table columns, data types, & required fields', icon: 'pi pi-table', route: '/models' },
    { id: 'nav-api-services', category: 'Navigation', title: 'API Services', subtitle: 'Configure, toggle, & monitor API microservices', icon: 'pi pi-server', route: '/api-management/services' },
    { id: 'nav-settings', category: 'Navigation', title: 'Settings', subtitle: 'Account settings & preference management', icon: 'pi pi-cog', route: '/settings' },
    { id: 'nav-settings-sms', category: 'Navigation', title: 'Text / SMS Settings (iTexMo)', subtitle: 'Configure iTexMo, Semaphore, M360 & turn Text/SMS on or off', icon: 'pi pi-comment', route: '/settings?section=sms', requiresIntegrationsAdmin: true }
  ]

  // 2. System Quick Actions
  const actionItems = [
    {
      id: 'act-toggle-theme',
      category: 'Quick Actions',
      title: 'Toggle Dark Mode',
      subtitle: computed(() => `Switch interface appearance to ${isDark.value ? 'Light' : 'Dark'} mode`),
      icon: 'pi pi-moon',
      action: () => toggleTheme()
    },
    {
      id: 'act-new-app',
      category: 'Quick Actions',
      title: 'Create New Application',
      subtitle: 'Open customer application form',
      icon: 'pi pi-plus-circle',
      route: '/application'
    }
    // Gene - Nov, 16, 2026: Hide manual Job Order creation quick action because Job Orders are automated from Applications
    /*
    ,
    {
      id: 'act-new-job',
      category: 'Quick Actions',
      title: 'Dispatch New Job Order',
      subtitle: 'Create technical service ticket',
      icon: 'pi pi-send',
      route: '/job-orders'
    }
    */
  ]

  // Dynamic API Entity Results
  const dynamicResults = ref([])

  // Load recent searches on mount
  const loadRecentSearches = () => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY)
      if (stored) {
        recentSearches.value = JSON.parse(stored)
      }
    } catch (e) {
      recentSearches.value = []
    }
  }

  const saveRecentSearch = (item) => {
    if (!item || !item.title) return
    const filtered = recentSearches.value.filter(r => r.title !== item.title)
    const updated = [{
      title: item.title,
      subtitle: item.subtitle || item.category,
      category: item.category || 'Recent',
      icon: item.icon || 'pi pi-search',
      route: item.route
    }, ...filtered].slice(0, MAX_RECENT_ITEMS)

    recentSearches.value = updated
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated))
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  const clearRecentSearches = () => {
    recentSearches.value = []
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY)
    } catch (e) {}
  }

  // Only the pages this user's menu actually holds. Without this the omnibox
  // walks straight past the sidebar: a Guest typing "access" was offered the
  // Access Level screen the sidebar had hidden. Same code, same gate as the
  // sidebar and the route guard.
  const permittedNavigationItems = computed(() =>
    navigationItems.filter(item => {
      if (item.requiresIntegrationsAdmin && !canManageIntegrations.value) {
        return false
      }
      const code = menuCodeForPath(item.route)
      return !code || canAccess(code)
    })
  )

  // Unified Filtered Results
  const filteredNavigation = computed(() => {
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return []
    return permittedNavigationItems.value.filter(item =>
      item.title.toLowerCase().includes(query) || 
      item.subtitle.toLowerCase().includes(query)
    ).slice(0, 5)
  })

  const filteredActions = computed(() => {
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return []
    return actionItems.filter(item => {
      const sub = typeof item.subtitle === 'object' ? item.subtitle.value : item.subtitle
      return item.title.toLowerCase().includes(query) || sub.toLowerCase().includes(query)
    })
  })

  // Grouped Results structure for UI rendering
  const groupedResults = computed(() => {
    const groups = []

    if (filteredNavigation.value.length > 0) {
      groups.push({
        name: 'Navigation & Pages',
        icon: 'pi pi-compass',
        items: filteredNavigation.value
      })
    }

    if (dynamicResults.value.length > 0) {
      groups.push({
        name: 'Records & Data',
        icon: 'pi pi-database',
        items: dynamicResults.value
      })
    }

    if (filteredActions.value.length > 0) {
      groups.push({
        name: 'Quick Actions',
        icon: 'pi pi-bolt',
        items: filteredActions.value
      })
    }

    return groups
  })

  // Flattened list for keyboard navigation index
  const flatResults = computed(() => {
    return groupedResults.value.flatMap(group => group.items)
  })

  // Async API Search with Debounce & Request Cancellation
  const executeSearch = async (query) => {
    if (activeAbortController) {
      activeAbortController.abort()
    }

    if (!query || query.length < 2) {
      dynamicResults.value = []
      isLoading.value = false
      return
    }

    isLoading.value = true
    activeAbortController = new AbortController()
    const signal = activeAbortController.signal

    try {
      const lowerQuery = query.toLowerCase()

      // Perform parallel lightweight searches across services
      // const [appsRes, jobsRes, usersRes, plansRes] = await Promise.allSettled([
      //   ApplicationService.getApplications(),
      //   JobOrderService.getJobOrders(),
      //   UserService.getUsers(),
      //   PlanService.getPlans()
      // ])
      // Gene - Dec, 12, 2026: query paged v2 search for Applications and JobOrders instead of downloading full tables
      const [appsRes, jobsRes, usersRes, plansRes] = await Promise.allSettled([
        CrudService.listV2('Applications', { search: query, pageNumber: 1, pageSize: 15, sortBy: 'id', sortDir: 'desc' }, { signal }),
        CrudService.listV2('JobOrders', { search: query, pageNumber: 1, pageSize: 15, sortBy: 'id', sortDir: 'desc' }, { signal }),
        UserService.getUsers(),
        PlanService.getPlans()
      ])

      if (signal.aborted) return

      const fetched = []

      // Process Applications
      const appItems = appsRes.status === 'fulfilled' ? parseV2PagedResponse(appsRes.value).items : []
      if (appItems.length > 0) {
        appItems.forEach(app => {
          const name = `${app.firstName || ''} ${app.lastName || ''}`.trim() || app.name || ''
          const email = app.emailAddress || app.userEmail || app.mobileNumber || ''
          fetched.push({
            id: `app-${app.id || app.applicationId}`,
            category: 'Applications',
            title: name || `Application #${app.id}`,
            subtitle: `Application • Status: ${app.status || 'Pending'} • ${email}`,
            icon: 'pi pi-user',
            route: '/application',
            badge: app.status || 'Application',
            badgeClass: 'bg-primary'
          })
        })
      }

      // Process Job Orders — matched on the fields the JobOrders schema actually
      // carries (customer name, account no, contact, username, address, status).
      const jobItems = jobsRes.status === 'fulfilled' ? parseV2PagedResponse(jobsRes.value).items : []
      if (jobItems.length > 0) {
        jobItems.forEach(job => {
          const customerName = `${job.firstName || ''} ${job.lastName || ''}`.trim()
          const title = customerName || job.accountNo || `Job Order #${job.id}`
          const detailParts = [job.status, job.accountNo, job.address].filter(Boolean)
          fetched.push({
            id: `job-${job.id}`,
            category: 'Job Orders',
            title: title,
            subtitle: `Job Order • ${detailParts.join(' • ') || 'No details'}`,
            icon: 'pi pi-ticket',
            route: '/job-orders',
            badge: job.status || 'Job Order',
            badgeClass: 'bg-warning text-dark'
          })
        })
      }

      // Process Users
      if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value)) {
        usersRes.value.forEach(u => {
          const uname = u.username || `${u.fname || ''} ${u.lname || ''}`.trim() || 'User'
          const roleStr = String(u.role || u.access_level || u.accessLevel || '').toLowerCase()
          const nameStr = uname.toLowerCase()
          const emailStr = (u.email || '').toLowerCase()

          if (nameStr.includes(lowerQuery) || emailStr.includes(lowerQuery) || roleStr.includes(lowerQuery)) {
            const isGuest = roleStr.includes('guest') || nameStr.includes('guest')
            fetched.push({
              id: `user-${u.id}`,
              category: 'Users',
              title: uname,
              subtitle: `User • ${u.email || u.role || (isGuest ? 'Guest Account' : 'System User')}`,
              icon: isGuest ? 'pi pi-user-minus' : 'pi pi-user-check',
              route: '/user',
              badge: u.role || (isGuest ? 'Guest' : 'User'),
              badgeClass: isGuest ? 'bg-danger text-white' : 'bg-info text-dark'
            })
          }
        })
      }

      // Process Plans
      if (plansRes.status === 'fulfilled' && Array.isArray(plansRes.value)) {
        plansRes.value.forEach(plan => {
          const pname = plan.planName || plan.name || ''
          if (pname.toLowerCase().includes(lowerQuery)) {
            fetched.push({
              id: `plan-${plan.id}`,
              category: 'Plans',
              title: pname,
              subtitle: `Plan • Price: ${plan.price || 'N/A'}`,
              icon: 'pi pi-tags',
              route: '/plan',
              badge: 'Plan',
              badgeClass: 'bg-success'
            })
          }
        })
      }

      if (!signal.aborted) {
        dynamicResults.value = fetched.slice(0, 6)
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('Search query error:', err)
      }
    } finally {
      if (!signal.aborted) {
        isLoading.value = false
      }
    }
  }

  // Watch query with debounce
  watch(searchQuery, (newVal) => {
    selectedIndex.value = 0
    if (debounceTimeout) clearTimeout(debounceTimeout)

    if (!newVal.trim()) {
      dynamicResults.value = []
      isLoading.value = false
      return
    }

    isLoading.value = true
    debounceTimeout = setTimeout(() => {
      executeSearch(newVal.trim())
    }, 300)
  })

  // Keyboard navigation & Shortcuts
  const handleKeydown = (event) => {
    // Global Cmd+K or Ctrl+K or '/' shortcut to open/focus search box
    const isCmdK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
    const isSlash = event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)

    if (isCmdK || isSlash) {
      event.preventDefault()
      isSearchOpen.value = true
      return
    }

    if (!isSearchOpen.value) return

    const total = flatResults.value.length

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (total > 0) {
        selectedIndex.value = (selectedIndex.value + 1) % total
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (total > 0) {
        selectedIndex.value = (selectedIndex.value - 1 + total) % total
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (total > 0 && flatResults.value[selectedIndex.value]) {
        selectItem(flatResults.value[selectedIndex.value])
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeSearch()
    }
  }

  const selectItem = (item) => {
    if (!item) return
    saveRecentSearch(item)
    closeSearch()

    if (item.action && typeof item.action === 'function') {
      item.action()
    } else if (item.route) {
      router.push(item.route)
    }
  }

  const closeSearch = () => {
    isSearchOpen.value = false
    searchQuery.value = ''
    selectedIndex.value = 0
  }

  const openSearch = () => {
    isSearchOpen.value = true
  }

  onMounted(() => {
    loadRecentSearches()
    window.addEventListener('keydown', handleKeydown)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown)
    if (debounceTimeout) clearTimeout(debounceTimeout)
    if (activeAbortController) activeAbortController.abort()
  })

  return {
    searchQuery,
    isSearchOpen,
    isLoading,
    selectedIndex,
    recentSearches,
    groupedResults,
    flatResults,
    selectItem,
    openSearch,
    closeSearch,
    clearRecentSearches
  }
}
