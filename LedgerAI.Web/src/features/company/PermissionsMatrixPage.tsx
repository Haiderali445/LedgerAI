import React, { useEffect, useMemo, useState } from 'react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { ApiClientError } from '@/core/api/apiClient';
import { companyApi } from '@/core/api/endpoints/companyApi';
import { usersApi } from '@/core/api/endpoints/usersApi';
import { useAuth } from '@/core/auth/authStore';
import type { PermissionMatrixDto, UserDto } from '@/types/api.types';

const PERMISSION_CATEGORIES = [
  { label: 'Catalog', permissions: [APP_PERMISSIONS.CATALOG_VIEW, APP_PERMISSIONS.CATALOG_MANAGE] },
  {
    label: 'Inventory',
    permissions: [
      APP_PERMISSIONS.INVENTORY_VIEW,
      APP_PERMISSIONS.INVENTORY_MANAGE,
      APP_PERMISSIONS.INVENTORY_ADJUST,
    ],
  },
  {
    label: 'Orders',
    permissions: [
      APP_PERMISSIONS.ORDERS_VIEW,
      APP_PERMISSIONS.ORDERS_CREATE,
      APP_PERMISSIONS.ORDERS_APPROVE,
      APP_PERMISSIONS.ORDERS_REJECT,
      APP_PERMISSIONS.ORDERS_CANCEL,
      APP_PERMISSIONS.ORDERS_DELETE,
    ],
  },
  {
    label: 'Invoicing',
    permissions: [
      APP_PERMISSIONS.INVOICES_VIEW,
      APP_PERMISSIONS.INVOICES_CREATE,
      APP_PERMISSIONS.INVOICES_PAY,
      APP_PERMISSIONS.INVOICES_RETURN,
      APP_PERMISSIONS.INVOICES_VOID,
    ],
  },
  {
    label: 'Accounts & ledger',
    permissions: [
      APP_PERMISSIONS.ACCOUNTS_VIEW,
      APP_PERMISSIONS.ACCOUNTS_MANAGE,
      APP_PERMISSIONS.LEDGER_POST,
      APP_PERMISSIONS.LEDGER_REVERSE,
      APP_PERMISSIONS.LEDGER_ALLOCATE,
    ],
  },
  {
    label: 'Company, team & security',
    permissions: [APP_PERMISSIONS.COMPANY_MANAGE, APP_PERMISSIONS.USERS_MANAGE],
  },
  { label: 'Reports', permissions: [APP_PERMISSIONS.REPORTS_VIEW, APP_PERMISSIONS.REPORTS_MARGINS] },
  {
    label: 'Messaging, Meta & AI',
    permissions: [
      APP_PERMISSIONS.WHATSAPP_MANAGE,
      APP_PERMISSIONS.META_MANAGE,
      APP_PERMISSIONS.EMAIL_MANAGE,
      APP_PERMISSIONS.AI_USE,
    ],
  },
];

const PERMISSION_LABELS: Record<string, string> = {
  'catalog.view': 'View Catalog & Pricing',
  'catalog.manage': 'Manage Products, Categories & Units',
  'inventory.view': 'View Stock & Warehouses',
  'inventory.manage': 'Manage Warehouses & Batches',
  'inventory.adjust': 'Adjust & Transfer Stock',
  'orders.view': 'View Orders & POS Queue',
  'orders.create': 'Create & Edit Pending Orders',
  'orders.approve': 'Approve Pending Orders',
  'orders.reject': 'Reject Pending Orders',
  'orders.cancel': 'Cancel Orders',
  'orders.delete': 'Delete Pending Orders',
  'invoices.view': 'View Invoices & Vouchers',
  'invoices.create': 'Create & Issue Invoices',
  'invoices.pay': 'Record Invoice Payments',
  'invoices.return': 'Record Invoice Returns',
  'invoices.void': 'Void Issued Invoices',
  'accounts.view': 'View Accounts & Statements',
  'accounts.manage': 'Manage Accounts & Credit Limits',
  'ledger.post': 'Post Ledger Entries',
  'ledger.reverse': 'Reverse Ledger Entries',
  'ledger.allocate': 'Allocate FIFO Payments',
  'company.manage': 'Manage Company & Permissions',
  'users.manage': 'Manage Team Directory',
  'reports.view': 'View Aging & Audit Reports',
  'reports.margins': 'View Margin & Profit Reports',
  'whatsapp.manage': 'Manage WhatsApp Channel',
  'meta.manage': 'Manage Meta Integrations',
  'email.manage': 'Manage Email Channel',
  'ai.use': 'Use Ledge AI Co-Pilot',
};

function formatPermissionLabel(key: string): string {
  return (
    PERMISSION_LABELS[key] ??
    key
      .split('.')
      .reverse()
      .map((part) => part.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()))
      .join(' ')
  );
}

type PermissionLevel = 'role' | 'user';

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.errors.length > 0 ? `${error.message} ${error.errors.join(' ')}` : error.message;
  }
  return 'Unable to update permissions.';
}

export const PermissionsMatrixPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManageUsers = hasPermission(APP_PERMISSIONS.USERS_MANAGE);
  const [matrix, setMatrix] = useState<PermissionMatrixDto | null>(null);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [permissionLevel, setPermissionLevel] = useState<PermissionLevel>('role');
  const [selectedRole, setSelectedRole] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [rolePermissions, setRolePermissions] = useState<Set<string>>(new Set());
  const [userPermissions, setUserPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [loadedMatrix, loadedUsers] = await Promise.all([
          companyApi.getPermissionsMatrix(),
          canManageUsers ? usersApi.list() : Promise.resolve([]),
        ]);
        if (!active) return;
        setMatrix(loadedMatrix);
        setUsers(loadedUsers);
        setSelectedRole((current) => current || loadedMatrix.roles[0]?.role || '');
        setSelectedUserId((current) => current || loadedUsers[0]?.id || '');
      } catch (loadError) {
        if (active) setError(getErrorMessage(loadError));
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [canManageUsers]);

  const selectedRolePermissions = useMemo(
    () => matrix?.roles.find((role) => role.role === selectedRole)?.effectivePermissions ?? [],
    [matrix, selectedRole]
  );

  useEffect(() => {
    setRolePermissions(new Set(selectedRolePermissions));
  }, [selectedRolePermissions]);

  useEffect(() => {
    if (permissionLevel !== 'user' || !selectedUserId || !canManageUsers) return;
    let active = true;
    usersApi.getPermissions(selectedUserId)
      .then((result) => {
        if (active) setUserPermissions(new Set(result.effectivePermissions));
      })
      .catch((loadError: unknown) => {
        if (active) setError(getErrorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [canManageUsers, permissionLevel, selectedUserId]);

  const allPermissions = matrix?.availablePermissions ?? [];
  const permissionSet = permissionLevel === 'role' ? rolePermissions : userPermissions;
  const setPermissionSet = permissionLevel === 'role' ? setRolePermissions : setUserPermissions;

  const togglePermission = (key: string, enabled: boolean) => {
    setPermissionSet((current) => {
      const next = new Set(current);
      if (enabled) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const toggleCategory = (keys: readonly string[], enabled: boolean) => {
    setPermissionSet((current) => {
      const next = new Set(current);
      keys.forEach((key) => enabled ? next.add(key) : next.delete(key));
      return next;
    });
  };

  const savePermissions = async () => {
    setError(null);
    setNotice(null);
    setIsSaving(true);
    const grants = allPermissions.map((permissionKey) => ({
      permissionKey,
      isGranted: permissionSet.has(permissionKey),
    }));

    try {
      if (permissionLevel === 'role') {
        const updated = await companyApi.updateRolePermissions(selectedRole, { permissions: grants });
        setMatrix((current) => current && ({
          ...current,
          roles: current.roles.map((role) => role.role === updated.role ? updated : role),
        }));
        setRolePermissions(new Set(updated.effectivePermissions));
        setNotice(`${updated.role} permissions saved.`);
      } else {
        const updated = await usersApi.updatePermissions(selectedUserId, grants);
        setUserPermissions(new Set(updated.effectivePermissions));
        setNotice(`Permissions saved for ${updated.userCode}.`);
      }
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const visibleCategories = PERMISSION_CATEGORIES.map((category) => ({
    ...category,
    permissions: category.permissions.filter((key) => allPermissions.includes(key)),
  })).filter((category) => category.permissions.length > 0);

  return (
    <OverviewLayout
      filterBar={
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="block text-xs font-medium text-ink-secondary">Permission level</span>
            <select
              value={permissionLevel}
              onChange={(event) => {
                setError(null);
                setNotice(null);
                setPermissionLevel(event.target.value as PermissionLevel);
              }}
              className="rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary"
            >
              <option value="role">Role permissions</option>
              {canManageUsers && <option value="user">Individual user permissions</option>}
            </select>
          </label>

          {permissionLevel === 'role' ? (
            <label className="space-y-1">
              <span className="block text-xs font-medium text-ink-secondary">Role</span>
              <select
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
                className="rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary"
              >
                {matrix?.roles.map((role) => <option key={role.role} value={role.role}>{role.role}</option>)}
              </select>
            </label>
          ) : (
            <label className="space-y-1">
              <span className="block text-xs font-medium text-ink-secondary">Team member</span>
              <select
                value={selectedUserId}
                onChange={(event) => setSelectedUserId(event.target.value)}
                className="min-w-52 rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary"
              >
                {users.map((user) => <option key={user.id} value={user.id}>{user.fullName} · {user.role}</option>)}
              </select>
            </label>
          )}
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {isLoading && <p className="text-xs text-ink-muted">Loading permissions…</p>}
          {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}
          {notice && <p role="status" className="text-xs text-status-success">{notice}</p>}

          {!isLoading && visibleCategories.map((category) => {
            const allEnabled = category.permissions.every((key) => permissionSet.has(key));
            const someEnabled = category.permissions.some((key) => permissionSet.has(key));
            return (
              <Card key={category.label} padding="md" className="space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-borderSubtle pb-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">{category.label}</h2>
                  <label className="flex items-center gap-2 text-[11px] text-ink-muted">
                    <input
                      type="checkbox"
                      checked={allEnabled}
                      ref={(element) => {
                        if (element) element.indeterminate = someEnabled && !allEnabled;
                      }}
                      onChange={(event) => toggleCategory(category.permissions, event.target.checked)}
                      aria-label={`Toggle all ${category.label} permissions`}
                      className="h-4 w-4 accent-pine"
                    />
                    Toggle category
                  </label>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {category.permissions.map((permission) => {
                    const enabled = permissionSet.has(permission);
                    return (
                      <div key={permission} className="flex items-center justify-between gap-3 rounded-md border border-borderSubtle bg-surface px-3 py-2.5 text-xs">
                        <span className="font-medium text-ink-primary">{formatPermissionLabel(permission)}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Allow ${formatPermissionLabel(permission)}`}
                          onClick={() => togglePermission(permission, !enabled)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                            enabled ? 'border-pine bg-pine' : 'border-borderStrong bg-elevated'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-surface shadow transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}

          {!isLoading && visibleCategories.length === 0 && (
            <p className="text-xs text-ink-muted">No permission keys are available.</p>
          )}

          {permissionLevel === 'user' && users.length === 0 && !isLoading && (
            <p className="text-xs text-ink-muted">No team members are available for permission management.</p>
          )}

          <div className="flex justify-end">
            <Button
              type="button"
              isLoading={isSaving}
              disabled={!matrix || (permissionLevel === 'user' && (!canManageUsers || !selectedUserId))}
              onClick={() => void savePermissions()}
            >
              Save permissions
            </Button>
          </div>
        </div>
      }
    />
  );
};
