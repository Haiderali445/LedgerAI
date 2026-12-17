import { UserRole } from '@/types/enums';

/**
 * Exact permission keys matching LedgerAI.Api/src/Core/Security/AppPermissions.cs
 */
export const APP_PERMISSIONS = {
  CATALOG_VIEW: 'catalog.view',
  CATALOG_MANAGE: 'catalog.manage',
  INVENTORY_VIEW: 'inventory.view',
  INVENTORY_MANAGE: 'inventory.manage',
  INVENTORY_ADJUST: 'inventory.adjust',
  ORDERS_VIEW: 'orders.view',
  ORDERS_CREATE: 'orders.create',
  ORDERS_APPROVE: 'orders.approve',
  ORDERS_REJECT: 'orders.reject',
  ORDERS_CANCEL: 'orders.cancel',
  ORDERS_DELETE: 'orders.delete',
  INVOICES_VIEW: 'invoices.view',
  INVOICES_CREATE: 'invoices.create',
  INVOICES_PAY: 'invoices.pay',
  INVOICES_RETURN: 'invoices.return',
  INVOICES_VOID: 'invoices.void',
  ACCOUNTS_VIEW: 'accounts.view',
  ACCOUNTS_MANAGE: 'accounts.manage',
  LEDGER_POST: 'ledger.post',
  LEDGER_REVERSE: 'ledger.reverse',
  LEDGER_ALLOCATE: 'ledger.allocate',
  COMPANY_MANAGE: 'company.manage',
  USERS_MANAGE: 'users.manage',
  REPORTS_VIEW: 'reports.view',
  REPORTS_MARGINS: 'reports.margins',
  AI_USE: 'ai.use',
  WHATSAPP_MANAGE: 'messaging.whatsapp.manage',
  META_MANAGE: 'messaging.meta.manage',
  EMAIL_MANAGE: 'messaging.email.manage',
} as const;

export const APP_ENTITLEMENTS = {
  CATALOG: 'module.catalog',
  INVENTORY: 'module.inventory',
  ORDERS: 'module.orders',
  INVOICING: 'module.invoicing',
  CREDIT_LEDGER: 'module.credit_ledger',
  REPORTS: 'module.reports',
  AI: 'feature.ai',
  POS: 'feature.pos',
  OFFLINE_SYNC: 'feature.offline_sync',
  WHATSAPP: 'platform.whatsapp',
  META: 'platform.meta',
  EMAIL: 'platform.email',
} as const;

export type Permission = (typeof APP_PERMISSIONS)[keyof typeof APP_PERMISSIONS] | string;

export const ALL_PERMISSIONS: readonly string[] = Object.values(APP_PERMISSIONS);

const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, readonly string[]> = {
  [UserRole.Owner]: ALL_PERMISSIONS,
  [UserRole.Admin]: ALL_PERMISSIONS,
  [UserRole.Manager]: [
    APP_PERMISSIONS.CATALOG_VIEW,
    APP_PERMISSIONS.CATALOG_MANAGE,
    APP_PERMISSIONS.INVENTORY_VIEW,
    APP_PERMISSIONS.INVENTORY_MANAGE,
    APP_PERMISSIONS.INVENTORY_ADJUST,
    APP_PERMISSIONS.ORDERS_VIEW,
    APP_PERMISSIONS.ORDERS_CREATE,
    APP_PERMISSIONS.ORDERS_APPROVE,
    APP_PERMISSIONS.ORDERS_REJECT,
    APP_PERMISSIONS.ORDERS_CANCEL,
    APP_PERMISSIONS.INVOICES_VIEW,
    APP_PERMISSIONS.INVOICES_CREATE,
    APP_PERMISSIONS.INVOICES_PAY,
    APP_PERMISSIONS.INVOICES_RETURN,
    APP_PERMISSIONS.ACCOUNTS_VIEW,
    APP_PERMISSIONS.ACCOUNTS_MANAGE,
    APP_PERMISSIONS.LEDGER_POST,
    APP_PERMISSIONS.LEDGER_ALLOCATE,
    APP_PERMISSIONS.REPORTS_VIEW,
    APP_PERMISSIONS.REPORTS_MARGINS,
  ],
  [UserRole.Operator]: [
    APP_PERMISSIONS.CATALOG_VIEW,
    APP_PERMISSIONS.INVENTORY_VIEW,
    APP_PERMISSIONS.ORDERS_VIEW,
    APP_PERMISSIONS.ORDERS_CREATE,
    APP_PERMISSIONS.INVOICES_VIEW,
    APP_PERMISSIONS.INVOICES_CREATE,
    APP_PERMISSIONS.INVOICES_PAY,
    APP_PERMISSIONS.ACCOUNTS_VIEW,
    APP_PERMISSIONS.LEDGER_POST,
    APP_PERMISSIONS.LEDGER_ALLOCATE,
    APP_PERMISSIONS.REPORTS_VIEW,
  ],
  [UserRole.Viewer]: [
    APP_PERMISSIONS.CATALOG_VIEW,
    APP_PERMISSIONS.INVENTORY_VIEW,
    APP_PERMISSIONS.ORDERS_VIEW,
    APP_PERMISSIONS.INVOICES_VIEW,
    APP_PERMISSIONS.ACCOUNTS_VIEW,
    APP_PERMISSIONS.REPORTS_VIEW,
  ],
};

export function hasRoleDefaultPermission(role: string | UserRole, permission: Permission): boolean {
  const list = DEFAULT_ROLE_PERMISSIONS[role as UserRole];
  return list ? list.includes(permission) : false;
}
