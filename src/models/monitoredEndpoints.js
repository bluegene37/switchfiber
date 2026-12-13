// The single list of API endpoints this console monitors. The Dashboard KPI
// cards, its health badge, and the Navbar notification bell all derive from
// this list, so a failing endpoint is reported the same way everywhere —
// adding an endpoint here wires it into all three at once.
//
// `probePath` is a lightweight variant used only by health probes. A bare
// collection GET can be very expensive (an unbounded /Applications fetch takes
// minutes and degrades the server), so probes must never download a whole
// table just to learn that the endpoint answers. Data consumers that need the
// actual rows (Dashboard KPI counts and status tallies) keep using `path`.
// Endpoints without a paged backend variant have no `probePath`; probes fall
// back to `path` for those.
// export const MONITORED_ENDPOINTS = [
//   { key: 'applications', path: '/Applications', probePath: '/Applications/paged?pageNumber=1&pageSize=1', label: 'Applications' },
//   { key: 'plans', path: '/Plans', label: 'Active Plans' },
//   // { key: 'activeSessions', path: '/RadiusSession', label: 'RADIUS Sessions' },
//   // Gene - Dec, 2, 2026: Mark RadiusSession telemetry probe optional so Navbar matches Dashboard health state
//   { key: 'activeSessions', path: '/RadiusSession', label: 'RADIUS Sessions', optional: true },
//   { key: 'radiusUsers', path: '/RadiusUser', label: 'RADIUS Users' },
//   { key: 'routers', path: '/Routers', label: 'Routers' },
//   { key: 'vlans', path: '/Vlans', label: 'VLANs' },
//   { key: 'jobOrders', path: '/JobOrders', label: 'Job Orders' },
//   { key: 'invoices', path: '/Invoices', label: 'Invoices' },
//   { key: 'billing', path: '/BillingDetails', label: 'Billing Details' },
//   { key: 'lcps', path: '/Lcps', label: 'LCPs' },
//   { key: 'lcpnaps', path: '/Lcpnaps', label: 'LCNAPs' },
//   { key: 'lcpnapports', path: '/Lcpnapports', label: 'LCNAP Ports' },
//   { key: 'naps', path: '/Naps', label: 'NAPs' },
//   { key: 'ports', path: '/Ports', label: 'Ports' },
//   { key: 'users', path: '/Users', label: 'Users' },
//   { key: 'discountTypes', path: '/DiscountTypes', label: 'Discount Types' },
//   { key: 'discounts', path: '/Discounts', label: 'Discounts' },
//   // Gene - Oct, 16, 2026: Added Promotions, Inventory Category, Inventory Item, and Inventory Logs to monitored endpoints
//   { key: 'promotions', path: '/Promotions', label: 'Promotions' },
//   { key: 'inventoryCategory', path: '/InventoryCategory', label: 'Inventory Categories' },
//   { key: 'inventoryItem', path: '/InventoryItem', label: 'Inventory Items' },
//   { key: 'inventoryLogs', path: '/InventoryLogs', label: 'Inventory Logs' },
//   // Gene - Nov 7, 2026: Added Payments, Payment Methods, and Payment Types to monitored endpoints
//   { key: 'payments', path: '/Payments', label: 'Payments' },
//   { key: 'paymentMethods', path: '/PaymentMethods', label: 'Payment Methods' },
//   { key: 'paymentTypes', path: '/PaymentTypes', label: 'Payment Types' },
//   // Gene - Nov, 25, 2026: Added ApplicationConfiguration and Status to monitored endpoints
//   { key: 'applicationConfiguration', path: '/ApplicationConfiguration', label: 'Application Configuration' },
//   { key: 'status', path: '/Status', label: 'Statuses' }
// ]

// Gene - Dec, 12, 2026: add lightweight probe paths, missing CRUD endpoints, and slow flags for health checks
export const HEALTH_PROBE_CONCURRENCY = 3
export const HEALTH_PROBE_TIMEOUT_MS = 15000
export const SLOW_HEALTH_PROBE_TIMEOUT_MS = 30000

// export const MONITORED_ENDPOINTS = [
//   { key: 'applications', path: '/Applications', probePath: '/Applications/paged?pageNumber=1&pageSize=1', label: 'Applications' },
//   { key: 'plans', path: '/Plans', label: 'Active Plans' },
//   { key: 'activeSessions', path: '/RadiusSession', label: 'RADIUS Sessions', optional: true },
//   { key: 'radiusUsers', path: '/RadiusUser', label: 'RADIUS Users', slow: true },
//   { key: 'routers', path: '/Routers', label: 'Routers' },
//   { key: 'vlans', path: '/Vlans', label: 'VLANs' },
//   { key: 'jobOrders', path: '/JobOrders', probePath: '/JobOrders/status-date?status=__probe__', label: 'Job Orders' },
//   { key: 'invoices', path: '/Invoice', label: 'Invoices', slow: true },
//   { key: 'billing', path: '/BillingDetails', label: 'Billing Details', slow: true },
//   { key: 'billingStatuses', path: '/BillingStatuses', label: 'Billing Statuses' },
//   { key: 'lcps', path: '/Lcps', label: 'LCPs' },
//   { key: 'lcpnaps', path: '/Lcpnaps', label: 'LCNAPs' },
//   { key: 'lcpnapports', path: '/Lcpnapports', label: 'LCNAP Ports', slow: true },
//   { key: 'lcpNapLocations', path: '/LCPNapLocations', label: 'LCP NAP Locations' },
//   { key: 'naps', path: '/Naps', label: 'NAPs' },
//   { key: 'ports', path: '/Ports', label: 'Ports' },
//   { key: 'barangays', path: '/Barangays', label: 'Barangays' },
//   { key: 'users', path: '/Users', label: 'Users' },
//   { key: 'accessLevel', path: '/AccessLevel', label: 'Access Levels' },
//   { key: 'menus', path: '/Menus', label: 'Menus' },
//   { key: 'accessLevelMenu', path: '/AccesslevelMenu', label: 'Access Level Menus' },
//   { key: 'discountTypes', path: '/DiscountTypes', label: 'Discount Types' },
//   { key: 'discounts', path: '/Discounts', label: 'Discounts', slow: true },
//   { key: 'promotions', path: '/Promotions', label: 'Promotions' },
//   { key: 'inventoryCategory', path: '/InventoryCategory', label: 'Inventory Categories' },
//   { key: 'inventoryItem', path: '/InventoryItem', label: 'Inventory Items' },
//   { key: 'inventoryLogs', path: '/InventoryLogs', label: 'Inventory Logs' },
//   { key: 'payments', path: '/Payments', probePath: '/Payments/search?accountNo=__probe__', label: 'Payments' },
//   { key: 'paymentMethods', path: '/PaymentMethods', label: 'Payment Methods' },
//   { key: 'paymentTypes', path: '/PaymentTypes', label: 'Payment Types' },
//   { key: 'serviceOrders', path: '/ServiceOrders', label: 'Service Orders', slow: true },
//   { key: 'applicationConfiguration', path: '/ApplicationConfiguration', label: 'Application Configuration' },
//   { key: 'status', path: '/Status', label: 'Statuses' }
// ]
// Gene - Dec, 12, 2026: switch migrated tables to /v2 single-row health probes
export const MONITORED_ENDPOINTS = [
  { key: 'applications', path: '/Applications', probePath: '/v2/Applications?pageNumber=1&pageSize=1', label: 'Applications' },
  { key: 'plans', path: '/Plans', label: 'Active Plans' },
  { key: 'activeSessions', path: '/RadiusSession', label: 'RADIUS Sessions', optional: true },
// { key: 'radiusUsers', path: '/RadiusUser', label: 'RADIUS Users', slow: true },
// Gene - Dec, 13, 2026: probe lightweight /v2/RadiusUser/summary instead of downloading all 12k rows
  { key: 'radiusUsers', path: '/RadiusUser', probePath: '/v2/RadiusUser/summary', label: 'RADIUS Users' },
  { key: 'routers', path: '/Routers', label: 'Routers' },
  { key: 'vlans', path: '/Vlans', label: 'VLANs' },
  { key: 'jobOrders', path: '/JobOrders', probePath: '/v2/JobOrders?pageNumber=1&pageSize=1', label: 'Job Orders' },
  { key: 'invoices', path: '/Invoice', probePath: '/v2/Invoice?pageNumber=1&pageSize=1', label: 'Invoices' },
  { key: 'billing', path: '/BillingDetails', probePath: '/v2/BillingDetails?pageNumber=1&pageSize=1', label: 'Billing Details' },
  { key: 'billingStatuses', path: '/BillingStatuses', label: 'Billing Statuses' },
  { key: 'lcps', path: '/Lcps', label: 'LCPs' },
  { key: 'lcpnaps', path: '/Lcpnaps', label: 'LCNAPs' },
  { key: 'lcpnapports', path: '/Lcpnapports', label: 'LCNAP Ports', slow: true },
  { key: 'lcpNapLocations', path: '/LCPNapLocations', label: 'LCP NAP Locations' },
  { key: 'naps', path: '/Naps', label: 'NAPs' },
  { key: 'ports', path: '/Ports', label: 'Ports' },
  { key: 'barangays', path: '/Barangays', label: 'Barangays' },
  { key: 'users', path: '/Users', label: 'Users' },
  { key: 'accessLevel', path: '/AccessLevel', label: 'Access Levels' },
  { key: 'menus', path: '/Menus', label: 'Menus' },
  { key: 'accessLevelMenu', path: '/AccesslevelMenu', label: 'Access Level Menus' },
  { key: 'discountTypes', path: '/DiscountTypes', label: 'Discount Types' },
  { key: 'discounts', path: '/Discounts', probePath: '/v2/Discounts?pageNumber=1&pageSize=1', label: 'Discounts' },
  { key: 'promotions', path: '/Promotions', label: 'Promotions' },
  { key: 'inventoryCategory', path: '/InventoryCategory', label: 'Inventory Categories' },
  { key: 'inventoryItem', path: '/InventoryItem', label: 'Inventory Items' },
  { key: 'inventoryLogs', path: '/InventoryLogs', label: 'Inventory Logs' },
  { key: 'payments', path: '/Payments', probePath: '/v2/Payments?pageNumber=1&pageSize=1', label: 'Payments' },
  { key: 'paymentMethods', path: '/PaymentMethods', label: 'Payment Methods' },
  { key: 'paymentTypes', path: '/PaymentTypes', label: 'Payment Types' },
  { key: 'serviceOrders', path: '/ServiceOrders', probePath: '/v2/ServiceOrders?pageNumber=1&pageSize=1', label: 'Service Orders' },
  { key: 'applicationConfiguration', path: '/ApplicationConfiguration', label: 'Application Configuration' },
  { key: 'status', path: '/Status', label: 'Statuses' }
]

export const labelForPath = (path) =>
  MONITORED_ENDPOINTS.find(e => e.path === path)?.label || path

// The request a health probe should issue for an endpoint: the cheap paged
// variant when the backend has one, the plain collection GET otherwise.
export const probePathFor = (endpoint) => endpoint.probePath || endpoint.path

// Gene - Dec, 12, 2026: give slow unpaginated tables a longer health probe timeout
export const timeoutForProbe = (endpoint) => (
  endpoint?.slow ? SLOW_HEALTH_PROBE_TIMEOUT_MS : HEALTH_PROBE_TIMEOUT_MS
)
