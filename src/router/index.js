/*
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { abortPendingNavigationRequests } from '../services/api'
import { menuCodeForPath, ALL_MENU_ENTRIES } from '../constants/menuCatalog'
import { ensurePermissionsLoaded, canAccess, isApiDown } from '../composables/usePermissions'
*/
// Gene - Nov, 25, 2026: Import useAppConfigStore so browser tab title reflects configured APP_TITLE
import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { useAppConfigStore } from '../stores/appConfig'
import { abortPendingNavigationRequests } from '../services/api'
import { menuCodeForPath, ALL_MENU_ENTRIES } from '../constants/menuCatalog'
import { ensurePermissionsLoaded, canAccess, isApiDown } from '../composables/usePermissions'
// Gene - Nov, 29, 2026: Import environment helper to prefix non-production browser tab titles
import { getAppEnvironment, formatEnvironmentTitle } from '../utils/appEnvironment.js'

const APP_TITLE = 'SwitchFiber Admin'

// Browser-tab label per route, keyed by route name and worded to match the sidebar
// menu entry that leads there. A route missing from here just shows APP_TITLE.
const ROUTE_TITLES = {
  login: 'Sign In',
  landing: 'Home',
  dashboard: 'Dashboard',
  'dashboard-main': 'Main Dashboard',
  'dashboard-accounting': 'Accounting Dashboard',
  application: 'All Application',
  'application-in-progress': 'In Progress',
  'application-done': 'Done',
  'application-approved': 'Approved',
  application_list: 'All Application',
  'job-orders': 'All Job Orders',
  'job-orders-inprogress': 'In Progress',
  'job-orders-completed': 'Completed',
  'job-orders-activated': 'Activated',
  job_order: 'Job Order',
  invoice: 'Invoice',
  billing: 'Billing',
  payments: 'Payments',
  // Gene - Nov 5, 2026: Route titles for Payment Methods and Payment Types under Transaction
  'payment-methods': 'Payment Methods',
  payment_methods: 'Payment Methods',
  'payment-types': 'Payment Types',
  payment_types: 'Payment Types',
  lcp: 'LCP',
  lcnap: 'LCNAP',
  lcnap_port: 'LCNAP Port',
  nap: 'NAP',
  port: 'Port',
  vlan: 'VLAN',
  router: 'Router',
  plan: 'Plan',
  'discount-types': 'Discount Types',
  discount_types: 'Discount Types',
  discounts: 'Discounts',
  discount: 'Discounts',
  promo: 'Promo',
  // Gene - Oct, 16, 2026: Added route titles for Promotions and Inventory File Maintenance tables
  promotions: 'Promo',
  'inventory-category': 'Inventory Category',
  inventory_category: 'Inventory Category',
  'inventory-item': 'Inventory Item',
  inventory_item: 'Inventory Item',
  'inventory-logs': 'Inventory Logs',
  inventory_logs: 'Inventory Logs',
  // Gene - Nov, 25, 2026: Added route titles for Status File Maintenance
  status: 'Status',
  statuses: 'Status',
  'email-templates': 'Email Templates',
  'sms-templates': 'SMS Templates',
  user: 'User',
  // Gene - Nov, 23, 2026: Route title for Tech menu under Users Management
  tech: 'Tech',
  // Gene - Dec, 13, 2026: Route title for Teams Management
  teams: 'Teams',
  menu: 'Menu',
  access_level: 'Access Level',
  access_level_menu: 'Access Level Menu',
  disconnection: 'Disconnection',
  'lcp-nap-map': 'LCP NAP Map',
  'lcp-nap-records': 'LCP NAP Records',
  'audit-trail': 'All Audit Trail',
  'audit-trail-by-date': 'By Transaction Date',
  'audit-trail-by-entity': 'By Entity & Date',
  'audit-trail-by-user': 'By User & Date',
  'error-logs': 'All Error Logs',
  'error-logs-by-date': 'By Date Range',
  'error-logs-by-entity': 'By Entity & Date',
  'error-logs-by-user': 'By User & Date',
  'service-orders': 'All Service Orders',
  'service-orders-inprogress': 'In Progress Service Orders',
  'service-orders-scheduled': 'Scheduled Service Orders',
  'service-orders-done': 'Done Service Orders',
  // Legacy status routes: no menu points at them any more, kept so old links resolve.
  'service-orders-pending': 'Pending Service Orders',
  'service-orders-resolved': 'Resolved Service Orders',
  'service-orders-completed': 'Completed Service Orders',
  'service-orders-cancelled': 'Cancelled Service Orders',
  // Gene - Dec, 14, 2026: Route title for Stop Clock screen
  'stop-clock': 'Stop Clock',
  // Gene - Dec, 15, 2026: Route title for GPS Tracking screen under Field Operations
  'gps-tracking': 'GPS Tracking',
  // Gene - Nov, 23, 2026: Route title for Subscribers menu
  subscribers: 'Subscribers',
  'inventory-dashboard': 'Inventory Overview & Alerts',
  'inventory-items': 'Inventory Master Catalog',
  'inventory-operations': 'Warehouse Operations',
  'inventory-serialized': 'Modem & ONT Serials',
  'inventory-borrowed': 'Borrowed Tools',
  'inventory-defective': 'Defective & RMA',
  'inventory-monitoring': 'Inventory Usage & Variance',
  'inventory-setup': 'Inventory Setup',
  communications: 'Communications',
  'email-history': 'Email History',
  'sms-history': 'SMS History',
  'api-management': 'API Management',
  'api-viewer': 'API Viewer',
  models: 'Models',
  'api-services': 'API Services',
  settings: 'Settings',
  'not-found': 'Page Not Found'
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: () => {
        const authStore = useAuthStore()
        return authStore.isAuthenticated ? '/landing' : '/login'
      }
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/Login.vue'),
      meta: { requiresGuest: true }
    },
    {
      path: '/landing',
      name: 'landing',
      component: () => import('../views/Landing.vue'),
      meta: { requiresAuth: true, title: 'Home' }
    },
    {
      path: '/home',
      redirect: '/landing'
    },
    {
      path: '/welcome',
      redirect: '/landing'
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      redirect: () => {
        if (canAccess('dashboard.main')) return '/dashboard/main'
        if (canAccess('dashboard.accounting')) return '/dashboard/accounting'
        return '/landing'
      }
    },
    {
      path: '/dashboard/main',
      name: 'dashboard-main',
      component: () => import('../views/Dashboard.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/dashboard/accounting',
      name: 'dashboard-accounting',
      component: () => import('../views/AccountingDashboard.vue'),
      meta: { requiresAuth: true }
    },
    // Gene - Dec, 12, 2026: redirect /accounting shorthand to the accounting dashboard
    {
      path: '/accounting',
      redirect: '/dashboard/accounting'
    },
    {
      path: '/lcp',
      name: 'lcp',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/lcnap',
      name: 'lcnap',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/lcnap_port',
      name: 'lcnap_port',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/nap',
      name: 'nap',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/port',
      name: 'port',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/vlan',
      name: 'vlan',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/router',
      name: 'router',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/plan',
      name: 'plan',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/discount-types',
      name: 'discount-types',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/discounts',
      name: 'discounts',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/promo',
      name: 'promo',
      // component: () => import('../views/Promo.vue'),
      // Gene - Oct, 16, 2026: Connected /promo to FileMaintenance.vue (/api/Promotions) and registered Inventory File Maintenance routes
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/promotions',
      name: 'promotions',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/inventory-category',
      name: 'inventory-category',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/inventory_category',
      name: 'inventory_category',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/inventory-item',
      name: 'inventory-item',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/inventory_item',
      name: 'inventory_item',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/inventory-logs',
      name: 'inventory-logs',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/inventory_logs',
      name: 'inventory_logs',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    // Gene - Nov, 25, 2026: Registered /status and /statuses File Maintenance routes
    {
      path: '/status',
      name: 'status',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    /*
    {
      path: '/statuses',
      name: 'statuses',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    */
    // Gene - Nov, 25, 2026: Redirect /statuses alias to governed /status route
    {
      path: '/statuses',
      redirect: '/status'
    },
    {
      path: '/communications',
      redirect: '/communications/email-history'
    },
    {
      path: '/communications/email-history',
      name: 'email-history',
      component: () => import('../views/MessageHistoryView.vue'),
      meta: { requiresAuth: true, title: 'Email History', channel: 'email' }
    },
    {
      path: '/communications/sms-history',
      name: 'sms-history',
      component: () => import('../views/MessageHistoryView.vue'),
      meta: { requiresAuth: true, title: 'SMS History', channel: 'sms' }
    },
    {
      path: '/communications/email-templates',
      name: 'email-templates',
      component: () => import('../views/EmailTemplatesView.vue'),
      meta: { requiresAuth: true, title: 'Email Templates' }
    },
    {
      path: '/communications/sms-templates',
      name: 'sms-templates',
      component: () => import('../views/SmsTemplatesView.vue'),
      meta: { requiresAuth: true, title: 'SMS Templates' }
    },
    {
      path: '/email-history',
      redirect: '/communications/email-history'
    },
    {
      path: '/sms-history',
      redirect: '/communications/sms-history'
    },
    {
      path: '/message-history',
      redirect: '/communications/email-history'
    },
    {
      path: '/email-templates',
      redirect: '/communications/email-templates'
    },
    {
      path: '/sms-templates',
      redirect: '/communications/sms-templates'
    },
    {
      path: '/text-templates',
      redirect: '/communications/sms-templates'
    },
    {
      path: '/application',
      name: 'application',
      component: () => import('../views/ApplicationList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/application/in-progress',
      name: 'application-in-progress',
      component: () => import('../views/ApplicationList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/application/done',
      name: 'application-done',
      component: () => import('../views/ApplicationList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/application/approved',
      name: 'application-approved',
      component: () => import('../views/ApplicationList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/application_list',
      name: 'application_list',
      component: () => import('../views/ApplicationList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/job-orders',
      name: 'job-orders',
      component: () => import('../views/JobOrderList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/job-orders/inprogress',
      name: 'job-orders-inprogress',
      component: () => import('../views/JobOrderList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/job-orders/completed',
      name: 'job-orders-completed',
      component: () => import('../views/JobOrderList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/job-orders/activated',
      name: 'job-orders-activated',
      component: () => import('../views/JobOrderList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/user',
      name: 'user',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    // Gene - Nov, 23, 2026: Register /tech route under Users Management (FIT1 / Field Installation Team users)
    {
      path: '/tech',
      name: 'tech',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    // Gene - Dec, 13, 2026: Teams Management screen under Users Management
    {
      path: '/teams',
      name: 'teams',
      component: () => import('../views/TeamsView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/team',
      redirect: '/teams'
    },
    {
      path: '/menu',
      name: 'menu',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/access_level',
      name: 'access_level',
      component: () => import('../views/AccessLevelManagement.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/access_level_menu',
      name: 'access_level_menu',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/job_order',
      name: 'job_order',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/invoice',
      name: 'invoice',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/billing',
      name: 'billing',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/payments',
      name: 'payments',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    // Gene - Nov 5, 2026: Register routes for Payment Methods and Payment Types under Transaction
    {
      path: '/payment-methods',
      name: 'payment-methods',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/payment-types',
      name: 'payment-types',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/disconnection',
      name: 'disconnection',
      component: () => import('../views/FileMaintenance.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/lcp-nap-locations',
      redirect: '/lcp-nap-locations/map'
    },
    {
      path: '/lcp-nap-locations/map',
      name: 'lcp-nap-map',
      component: () => import('../views/LcpNapMap.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/lcp-nap-locations/records',
      name: 'lcp-nap-records',
      component: () => import('../views/LcpNapRecords.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/logs',
      redirect: '/logs/audit-trail'
    },
    // Gene - Dec, 13, 2026: route Audit Trail screens to v2 AuditTrailView while keeping Error Logs on LogsView
    {
      path: '/audit-trail',
      redirect: '/logs/audit-trail'
    },
    // Audit Trail (/api/v2/AuditLogs) and Error Logs (/api/LogError).
    {
      path: '/logs/audit-trail',
      name: 'audit-trail',
      // component: () => import('../views/LogsView.vue'),
      component: () => import('../views/AuditTrailView.vue'),
      meta: { requiresAuth: true, title: 'All Audit Trail' }
    },
    {
      path: '/logs/audit-trail/by-date',
      name: 'audit-trail-by-date',
      // component: () => import('../views/LogsView.vue'),
      component: () => import('../views/AuditTrailView.vue'),
      meta: { requiresAuth: true, title: 'Audit Trail by Transaction Date' }
    },
    {
      path: '/logs/audit-trail/by-entity',
      name: 'audit-trail-by-entity',
      // component: () => import('../views/LogsView.vue'),
      component: () => import('../views/AuditTrailView.vue'),
      meta: { requiresAuth: true, title: 'Audit Trail by Entity' }
    },
    {
      path: '/logs/audit-trail/by-user',
      name: 'audit-trail-by-user',
      // component: () => import('../views/LogsView.vue'),
      component: () => import('../views/AuditTrailView.vue'),
      meta: { requiresAuth: true, title: 'Audit Trail by User' }
    },
    {
      path: '/logs/error-logs',
      name: 'error-logs',
      component: () => import('../views/LogsView.vue'),
      meta: { requiresAuth: true, title: 'All Error Logs' }
    },
    {
      path: '/logs/error-logs/by-date',
      name: 'error-logs-by-date',
      component: () => import('../views/LogsView.vue'),
      meta: { requiresAuth: true, title: 'Error Logs by Date Range' }
    },
    {
      path: '/logs/error-logs/by-entity',
      name: 'error-logs-by-entity',
      component: () => import('../views/LogsView.vue'),
      meta: { requiresAuth: true, title: 'Error Logs by Entity' }
    },
    {
      path: '/logs/error-logs/by-user',
      name: 'error-logs-by-user',
      component: () => import('../views/LogsView.vue'),
      meta: { requiresAuth: true, title: 'Error Logs by User' }
    },
    {
      path: '/service-orders',
      name: 'service-orders',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'All Service Orders' }
    },
    {
      path: '/service-orders/inprogress',
      name: 'service-orders-inprogress',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'In Progress Service Orders' }
    },
    {
      path: '/service-orders/scheduled',
      name: 'service-orders-scheduled',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'Scheduled Service Orders' }
    },
    {
      path: '/service-orders/done',
      name: 'service-orders-done',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'Done Service Orders' }
    },
    // Legacy status routes: the sidebar no longer points at them, kept so old links resolve.
    {
      path: '/service-orders/pending',
      name: 'service-orders-pending',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'Pending Service Orders' }
    },
    {
      path: '/service-orders/resolved',
      name: 'service-orders-resolved',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'Resolved Service Orders' }
    },
    {
      path: '/service-orders/completed',
      name: 'service-orders-completed',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'Completed Service Orders' }
    },
    {
      path: '/service-orders/cancelled',
      name: 'service-orders-cancelled',
      component: () => import('../views/ServiceOrderList.vue'),
      meta: { requiresAuth: true, title: 'Cancelled Service Orders' }
    },
    // Gene - Dec, 14, 2026: dedicated Stop Clock history screen for Job Orders and Service Orders
    {
      path: '/stop-clock',
      name: 'stop-clock',
      component: () => import('../views/StopClockView.vue'),
      meta: { requiresAuth: true, title: 'Stop Clock' }
    },
    {
      path: '/work-clocks',
      redirect: '/stop-clock'
    },
    // Gene - Dec, 15, 2026: register GPS Tracking placeholder route under Field Operations
    {
      path: '/gps-tracking',
      name: 'gps-tracking',
      component: () => import('../views/GpsTrackingView.vue'),
      meta: { requiresAuth: true, title: 'GPS Tracking' }
    },
    {
      path: '/gps',
      redirect: '/gps-tracking'
    },
    {
      path: '/field-operations',
      redirect: '/stop-clock'
    },
    {
      path: '/field-operations/stop-clock',
      redirect: '/stop-clock'
    },
    {
      path: '/field-operations/gps-tracking',
      redirect: '/gps-tracking'
    },
    // Gene - Nov, 23, 2026: Register /subscribers route (empty / in-progress screen under Subscribers menu)
    {
      path: '/subscribers',
      name: 'subscribers',
      component: () => import('../views/Subscribers.vue'),
      meta: { requiresAuth: true, title: 'Subscribers' }
    },
    {
      path: '/inventory',
      redirect: '/inventory/dashboard'
    },
    {
      path: '/inventory/dashboard',
      name: 'inventory-dashboard',
      component: () => import('../views/inventory/InventoryDashboardView.vue'),
      meta: { requiresAuth: true, title: 'Inventory Overview & Alerts' }
    },
    {
      path: '/inventory/items',
      name: 'inventory-items',
      component: () => import('../views/inventory/InventoryItemsView.vue'),
      meta: { requiresAuth: true, title: 'Inventory Master Catalog' }
    },
    {
      path: '/inventory/operations',
      name: 'inventory-operations',
      component: () => import('../views/inventory/InventoryOperationsView.vue'),
      meta: { requiresAuth: true, title: 'Warehouse Operations' }
    },
    {
      path: '/inventory/serialized',
      name: 'inventory-serialized',
      component: () => import('../views/inventory/InventorySerializedView.vue'),
      meta: { requiresAuth: true, title: 'Modem & ONT Serials' }
    },
    {
      path: '/inventory/borrowed',
      name: 'inventory-borrowed',
      component: () => import('../views/inventory/InventoryBorrowedView.vue'),
      meta: { requiresAuth: true, title: 'Borrowed Tools' }
    },
    {
      path: '/inventory/defective',
      name: 'inventory-defective',
      component: () => import('../views/inventory/InventoryDefectiveView.vue'),
      meta: { requiresAuth: true, title: 'Defective & RMA' }
    },
    {
      path: '/inventory/monitoring',
      name: 'inventory-monitoring',
      component: () => import('../views/inventory/InventoryMonitoringView.vue'),
      meta: { requiresAuth: true, title: 'Inventory Usage & Variance' }
    },
    {
      path: '/inventory/setup',
      name: 'inventory-setup',
      component: () => import('../views/inventory/InventorySetupView.vue'),
      meta: { requiresAuth: true, title: 'Inventory Setup' }
    },
    {
      path: '/api-management',
      redirect: '/data-viewer'
    },
    {
      path: '/data-viewer',
      name: 'api-viewer',
      component: () => import('../views/Api.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/models',
      name: 'models',
      component: () => import('../views/Models.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/api-management/services',
      name: 'api-services',
      component: () => import('../views/ApiServices.vue'),
      meta: { requiresAuth: true, title: 'API Services' }
    },
    {
      path: '/api-services',
      redirect: '/api-management/services'
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('../views/Settings.vue'),
      meta: { requiresAuth: true }
    },
    // {
    //   path: '/connections',
    //   name: 'connections',
    //   component: () => import('../views/ComingSoon.vue'),
    //   meta: { requiresAuth: true }
    // },
    // {
    //   path: '/billing',
    //   name: 'billing',
    //   component: () => import('../views/ComingSoon.vue'),
    //   meta: { requiresAuth: true }
    // },
    // {
    //   path: '/monitoring',
    //   name: 'monitoring',
    //   component: () => import('../views/ComingSoon.vue'),
    //   meta: { requiresAuth: true }
    // }
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../views/NotFound.vue')
    }
  ]
})

// Navigation Guard — returns values instead of calling next(), which is
// deprecated in Vue Router 5.
router.beforeEach(async (to, from) => {
  // Leaving a page kills its in-flight GETs. Without this, a slow API can hold
  // every connection to our origin and the lazy import of the next view queues
  // behind them — the click seems ignored until the API answers or times out.
  // if (from.matched.length > 0) {
  //   abortPendingNavigationRequests()
  // }
  // Gene - Dec, 12, 2026: only abort on real page changes; list views now router.replace the
  // query for filters/paging and that was killing lookups still in flight on the same page
  if (from.matched.length > 0 && to.path !== from.path) {
    abortPendingNavigationRequests()
  }

  const authStore = useAuthStore()

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    const isHomePath = to.fullPath === '/' || to.fullPath === '/landing' || to.fullPath === '/home'
    return { name: 'login', query: !isHomePath ? { redirect: to.fullPath } : undefined }
  }

  // Ensure permissions and API status have been loaded before resolving access
  if (to.meta.requiresAuth) {
    await ensurePermissionsLoaded()
  }

  // Default landing / parking route:
  // 1. When API is down -> park on Settings.
  // 2. Default landing / parking screen is Home (Landing screen).
  const defaultParkingRoute = isApiDown.value
    ? { name: 'settings' }
    : { name: 'landing' }

  if (to.meta.requiresGuest && authStore.isAuthenticated) {
    return defaultParkingRoute
  }

  // Gating routes based on resolved permissions.
  if (to.meta.requiresAuth) {
    if (isApiDown.value && (to.path === '/dashboard' || to.path.startsWith('/dashboard/'))) {
      return { name: 'settings' }
    }

    // When accessing /dashboard directly, route to first accessible dashboard screen or landing
    if (to.path === '/dashboard') {
      if (canAccess('dashboard.main')) return { path: '/dashboard/main' }
      if (canAccess('dashboard.accounting')) return { path: '/dashboard/accounting' }
      return { name: 'landing' }
    }

    const code = menuCodeForPath(to.path)
    if (code && code !== 'landing' && code !== 'dashboard') {
      if (!canAccess(code)) {
        // If they attempted to access main dashboard but only have accounting dashboard, gracefully redirect
        if (code === 'dashboard.main' && canAccess('dashboard.accounting')) {
          return { path: '/dashboard/accounting' }
        }
        const entry = ALL_MENU_ENTRIES.find(e => e.code === code)
        const detail = { code, menuName: entry?.name || '' }
        window.__pendingMenuDenial = detail
        window.dispatchEvent(new CustomEvent('menu-access-denied', { detail }))
        return defaultParkingRoute
      }
    }
  }
  return true
})

// Runs after the guard has settled, so a redirected navigation titles the tab with
// where the user actually landed rather than where they aimed.
//
// Formats the tab header title as 'SwitchFiber - Admin | [Menu Name]' so the brand and admin role are prominent.
/*
router.afterEach((to) => {
  const label = ROUTE_TITLES[to.name]
  document.title = label ? `SwitchFiber - Admin | ${label}` : 'SwitchFiber - Admin'
})
*/
// Gene - Nov, 25, 2026: Read dynamic APP_TITLE from ApplicationConfiguration store with safe fallback
router.afterEach((to) => {
  const label = ROUTE_TITLES[to.name]
  let titlePrefix = APP_TITLE
  try {
    const appConfigStore = useAppConfigStore()
    if (appConfigStore?.appTitle) titlePrefix = appConfigStore.appTitle
  } catch {
    // Pinia may not be initialized in standalone unit test contexts
  }
  // document.title = label ? `${titlePrefix} | ${label}` : titlePrefix
  // Gene - Nov, 29, 2026: Prefix browser tab title with [STAGING] on non-production environments
  const baseDocumentTitle = label ? `${titlePrefix} | ${label}` : titlePrefix
  document.title = formatEnvironmentTitle(baseDocumentTitle, getAppEnvironment())
})

// A stale lazy-chunk reference after a redeploy throws on navigation; a single
// hard reload pulls the new build instead of leaving the user on a dead screen.
router.onError((err, to) => {
  const message = String(err?.message || '')
  if (/dynamically imported module|Importing a module script failed|Failed to fetch/i.test(message)) {
    window.location.assign(to.fullPath)
  }
})

export default router
