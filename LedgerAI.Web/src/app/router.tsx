import React from 'react';
import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { ROUTES } from '@/constants/routes';
import { APP_ENTITLEMENTS, APP_PERMISSIONS } from '@/constants/permissions';
import { ProtectedRoute } from '@/core/auth/ProtectedRoute';
import { AppShell } from '@/app/layouts/AppShell';
import { CompanyManagementShell } from '@/app/layouts/CompanyManagementShell';
import { PlatformShell } from '@/app/layouts/PlatformShell';
import { getPostLoginRoute, useAuth } from '@/core/auth/authStore';
import { UserRole } from '@/types/enums';

// Untouched Public Pages
import { LandingPage } from '@/views/public/LandingPage';
import { SoonToComePage } from '@/views/public/SoonToComePage';

// Three Separate Auth Entry Pages
import { LoginPage } from '@/features/auth/LoginPage';
import { StaffLoginPage } from '@/features/auth/StaffLoginPage';
import { PlatformLoginPage } from '@/features/auth/PlatformLoginPage';

// Module Shells
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { CommandCenterPage } from '@/features/command-center/CommandCenterPage';
import { AiInboxPage } from '@/features/ai-inbox/AiInboxPage';
import { CatalogPage, type CatalogSection } from '@/features/catalog-inventory/CatalogPage';
import { InventoryPage, type InventorySection } from '@/features/catalog-inventory/InventoryPage';
import { OrdersWorkbenchPage } from '@/features/orders/OrdersWorkbenchPage';
import { PosWorkspacePage } from '@/features/orders/PosWorkspacePage';
import { AccountsListPage } from '@/features/accounts/AccountsListPage';
import { AccountCategoriesPage } from '@/features/accounts/AccountCategoriesPage';
import { AccountDetailPage } from '@/features/accounts/AccountDetailPage';
import { LedgerPage } from '@/features/accounts/LedgerPage';
import { InvoicesWorkbenchPage } from '@/features/invoicing/InvoicesWorkbenchPage';
import { CompanyProfilePage } from '@/features/company/CompanyProfilePage';
import { CompanyDashboardPage } from '@/features/company/CompanyDashboardPage';
import { TeamDirectoryPage } from '@/features/company/TeamDirectoryPage';
import { PermissionsMatrixPage } from '@/features/company/PermissionsMatrixPage';
import { ChannelsPage } from '@/features/company/ChannelsPage';
import { AuditLogsPage } from '@/features/audit/AuditLogsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { AccountSecurityPage } from '@/features/profile/AccountSecurityPage';
import { PlatformCompaniesPage } from '@/features/company/PlatformCompaniesPage';

interface ShellWrapperProps {
  title: string;
  moduleLabel: string;
  primaryInputHint?: string;
  requiredPermission?: string;
  requiredEntitlement?: string;
  children: React.ReactNode;
}

const ShellPage: React.FC<ShellWrapperProps> = ({
  title,
  moduleLabel,
  primaryInputHint,
  requiredPermission,
  requiredEntitlement,
  children,
}) => (
  <ProtectedRoute requiredPermission={requiredPermission} requiredEntitlement={requiredEntitlement}>
    <AppShell pageTitle={title} moduleLabel={moduleLabel} primaryInputHint={primaryInputHint}>
      {children}
    </AppShell>
  </ProtectedRoute>
);

interface CompanyPageProps {
  title: string;
  requiredPermission?: string;
  requiredEntitlements?: string[];
  children: React.ReactNode;
}

const CompanyPage: React.FC<CompanyPageProps> = ({ title, requiredPermission, requiredEntitlements, children }) => (
  <ProtectedRoute requiredPermission={requiredPermission} requiredEntitlements={requiredEntitlements}>
    <CompanyManagementShell title={title}>{children}</CompanyManagementShell>
  </ProtectedRoute>
);

const CatalogSectionPage: React.FC<{ section: CatalogSection; title: string; hint: string }> = ({ section, title, hint }) => (
  <ShellPage title={title} moduleLabel="Catalog" primaryInputHint={hint} requiredPermission={APP_PERMISSIONS.CATALOG_VIEW} requiredEntitlement={APP_ENTITLEMENTS.CATALOG}>
    <CatalogPage section={section} />
  </ShellPage>
);

const InventorySectionPage: React.FC<{ section: InventorySection; title: string; hint: string }> = ({ section, title, hint }) => (
  <ShellPage title={title} moduleLabel="Inventory" primaryInputHint={hint} requiredPermission={APP_PERMISSIONS.INVENTORY_VIEW} requiredEntitlement={APP_ENTITLEMENTS.INVENTORY}>
    <InventoryPage section={section} />
  </ShellPage>
);

const MasterTenantPlatformPage: React.FC = () => {
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.AUTH.PLATFORM_LOGIN} state={{ from: location }} replace />;
  }
  if (!user?.isPlatformTenant || user.role.toLowerCase() !== UserRole.Owner.toLowerCase()) {
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-lg border border-status-danger/30 bg-surface p-6 text-center">
        <p className="text-xs font-mono uppercase text-status-danger">403 Forbidden</p>
        <h1 className="mt-2 text-base font-bold text-ink-primary">Platform owner access required</h1>
      </div>
    );
  }

  return (
    <PlatformShell>
      <PlatformCompaniesPage />
    </PlatformShell>
  );
};

const AuthenticatedLandingPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  return isAuthenticated && user
    ? <Navigate to={getPostLoginRoute(user)} replace />
    : <LandingPage />;
};

const CompanyProvisioningNotice: React.FC = () => (
  <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
    <p className="text-xs font-semibold uppercase tracking-widest text-[#113829]">Company onboarding</p>
    <h1 className="mt-3 text-2xl font-bold text-stone-900">Companies are provisioned by Platform Master</h1>
    <p className="mt-3 text-sm text-stone-600">
      Contact your Platform Master administrator to create a company workspace. Once provisioned, sign in with its tenant code.
    </p>
    <Link
      to={ROUTES.AUTH.PLATFORM_LOGIN}
      className="mt-6 rounded-md bg-[#113829] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829] focus-visible:ring-offset-2"
    >
      Platform Master sign in
    </Link>
    <Link to={ROUTES.AUTH.LOGIN} className="mt-3 text-sm font-medium text-[#113829] underline">
      Company sign in
    </Link>
  </main>
);

export const AppRouter: React.FC = () => {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path={ROUTES.PUBLIC.LANDING} element={<AuthenticatedLandingPage />} />
      <Route path={ROUTES.PUBLIC.COMING_SOON} element={<SoonToComePage />} />

      {/* Separate Auth Routes */}
      <Route path="/platform-login" element={<PlatformLoginPage />} />
      <Route path={ROUTES.AUTH.LOGIN} element={<LoginPage />} />
      <Route path={ROUTES.AUTH.REGISTER_COMPANY} element={<CompanyProvisioningNotice />} />
      <Route path={ROUTES.AUTH.STAFF_LOGIN} element={<StaffLoginPage />} />
      <Route
        path={ROUTES.AUTH.FORGOT_PASSWORD}
        element={<Navigate to={ROUTES.AUTH.LOGIN} replace state={{ status: 'Password recovery is managed by your company administrator.' }} />}
      />
      <Route path="/auth/sign-in" element={<Navigate to={ROUTES.AUTH.LOGIN} replace />} />
      <Route path="/auth/register-company" element={<CompanyProvisioningNotice />} />

      {/* Dashboard */}
      <Route
        path={ROUTES.APP.ACCOUNT_SECURITY}
        element={
          <ShellPage title="Account Security" moduleLabel="Profile">
            <AccountSecurityPage />
          </ShellPage>
        }
      />
      <Route
        path={ROUTES.APP.DASHBOARD}
        element={
          <ShellPage
            title="Dashboard"
            moduleLabel="Dashboard"
            primaryInputHint="Search orders, accounts, or invoices (Ctrl+K)"
          >
            <DashboardPage />
          </ShellPage>
        }
      />

      {/* Command Center */}
      <Route
        path={ROUTES.APP.COMMAND_CENTER}
        element={
          <ShellPage
            title="Command Center"
            moduleLabel="Command Center"
            primaryInputHint="Inspect live system metadata and SignalR stream"
          >
            <CommandCenterPage />
          </ShellPage>
        }
      />

      {/* AI Ingress */}
      <Route
        path={ROUTES.APP.AI_INGRESS}
        element={
          <ShellPage
            title="AI Ingress"
            moduleLabel="AI Ingress"
            primaryInputHint="Filter inbound messages or intent type"
            requiredEntitlement={APP_ENTITLEMENTS.AI}
          >
            <AiInboxPage />
          </ShellPage>
        }
      />

      {/* Catalog and inventory use separate routes rather than in-page tabs. */}
      <Route path={ROUTES.APP.CATALOG} element={<Navigate to={ROUTES.APP.CATALOG_PRODUCTS} replace />} />
      <Route path={ROUTES.APP.CATALOG_PRODUCTS} element={<CatalogSectionPage section="products" title="Products" hint="Search product code, name, or category" />} />
      <Route path={ROUTES.APP.CATALOG_CATEGORIES} element={<CatalogSectionPage section="categories" title="Categories" hint="Search category names and descriptions" />} />
      <Route path={ROUTES.APP.CATALOG_UOM} element={<CatalogSectionPage section="uom" title="Units of Measure" hint="Search unit codes and names" />} />
      <Route path={ROUTES.APP.INVENTORY} element={<Navigate to={ROUTES.APP.INVENTORY_STOCK} replace />} />
      <Route path={ROUTES.APP.INVENTORY_WAREHOUSES} element={<InventorySectionPage section="warehouses" title="Warehouses" hint="Search warehouse codes and names" />} />
      <Route path={ROUTES.APP.INVENTORY_STOCK} element={<InventorySectionPage section="stock" title="Stock Summary" hint="Filter available stock by warehouse" />} />
      <Route path={ROUTES.APP.INVENTORY_BATCHES} element={<InventorySectionPage section="batches" title="Stock Batches" hint="Inspect batch availability and expiry" />} />
      <Route path={ROUTES.APP.INVENTORY_MOVEMENTS} element={<InventorySectionPage section="movements" title="Stock Movements" hint="Review adjustments, transfers, and movement history" />} />

      {/* Orders & POS */}
      <Route
        path={ROUTES.APP.POS}
        element={
          <ShellPage
            title="Point of Sale"
            moduleLabel="POS"
            primaryInputHint="Scan or select product to build order"
            requiredPermission={APP_PERMISSIONS.ORDERS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.ORDERS}
          >
            <PosWorkspacePage />
          </ShellPage>
        }
      />
      <Route
        path={ROUTES.APP.ORDERS}
        element={
          <ShellPage
            title="Orders"
            moduleLabel="Orders"
            primaryInputHint="Enter productCode or account, press Enter"
            requiredPermission={APP_PERMISSIONS.ORDERS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.ORDERS}
          >
            <OrdersWorkbenchPage />
          </ShellPage>
        }
      />

      {/* Accounts */}
      <Route
        path={ROUTES.APP.ACCOUNTS}
        element={
          <ShellPage
            title="Accounts"
            moduleLabel="Accounts"
            primaryInputHint="Search accountCode, name, or phoneNo"
            requiredPermission={APP_PERMISSIONS.ACCOUNTS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.CREDIT_LEDGER}
          >
            <AccountsListPage />
          </ShellPage>
        }
      />
      <Route
        path={ROUTES.APP.ACCOUNTS_CATEGORIES}
        element={
          <ShellPage
            title="Account Categories"
            moduleLabel="Accounts"
            primaryInputHint="Filter parties by account classification"
            requiredPermission={APP_PERMISSIONS.ACCOUNTS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.CREDIT_LEDGER}
          >
            <AccountCategoriesPage />
          </ShellPage>
        }
      />
      <Route
        path={ROUTES.APP.ACCOUNTS_LEDGER}
        element={
          <ShellPage
            title="Customer & Party Ledger"
            moduleLabel="Ledger"
            primaryInputHint="Search invoice, order, or voucher notes"
            requiredPermission={APP_PERMISSIONS.ACCOUNTS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.CREDIT_LEDGER}
          >
            <LedgerPage />
          </ShellPage>
        }
      />
      <Route
        path={ROUTES.APP.ACCOUNT_DETAIL}
        element={
          <ShellPage
            title="Account Ledger Statement"
            moduleLabel="Accounts"
            primaryInputHint="Enter payment amount or notes"
            requiredPermission={APP_PERMISSIONS.ACCOUNTS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.CREDIT_LEDGER}
          >
            <AccountDetailPage />
          </ShellPage>
        }
      />

      {/* Invoices */}
      <Route
        path={ROUTES.APP.INVOICES}
        element={
          <ShellPage
            title="Invoices"
            moduleLabel="Invoices"
            primaryInputHint="Enter orderCode or invoiceNumber"
            requiredPermission={APP_PERMISSIONS.INVOICES_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.INVOICING}
          >
            <InvoicesWorkbenchPage />
          </ShellPage>
        }
      />

      {/* Company management workspace */}
      <Route
        path={ROUTES.APP.COMPANY_DASHBOARD}
        element={
          <CompanyPage title="Company Management Dashboard">
            <CompanyDashboardPage />
          </CompanyPage>
        }
      />
      <Route path={ROUTES.APP.PLATFORM} element={<MasterTenantPlatformPage />} />
      <Route path="/company/platform" element={<Navigate to={ROUTES.APP.PLATFORM} replace />} />
      <Route
        path={ROUTES.APP.COMPANY_PROFILE}
        element={
          <CompanyPage title="Company Profile" requiredPermission={APP_PERMISSIONS.COMPANY_MANAGE}>
            <CompanyProfilePage />
          </CompanyPage>
        }
      />
      <Route
        path={ROUTES.APP.COMPANY_TEAM}
        element={
          <CompanyPage
            title="Team Directory"
            requiredPermission={APP_PERMISSIONS.USERS_MANAGE}
          >
            <TeamDirectoryPage />
          </CompanyPage>
        }
      />
      <Route
        path={ROUTES.APP.COMPANY_PERMISSIONS}
        element={
          <CompanyPage
            title="Permissions Matrix"
            requiredPermission={APP_PERMISSIONS.COMPANY_MANAGE}
          >
            <PermissionsMatrixPage />
          </CompanyPage>
        }
      />
      <Route
        path={ROUTES.APP.COMPANY_CHANNELS}
        element={
          <CompanyPage
            title="Workspace & Channels"
            requiredPermission={APP_PERMISSIONS.COMPANY_MANAGE}
            requiredEntitlements={[APP_ENTITLEMENTS.WHATSAPP, APP_ENTITLEMENTS.EMAIL]}
          >
            <ChannelsPage />
          </CompanyPage>
        }
      />
      <Route path="/company" element={<Navigate to={ROUTES.APP.COMPANY_DASHBOARD} replace />} />

      {/* Audit & Reports */}
      <Route
        path={ROUTES.APP.AUDIT}
        element={
          <ShellPage
            title="Audit & Reports"
            moduleLabel="Audit & Reports"
            primaryInputHint="Filter by correlationId or agentName"
          >
            <AuditLogsPage />
          </ShellPage>
        }
      />
      <Route
        path={ROUTES.APP.REPORTS}
        element={
          <ShellPage
            title="Aging & Risk Reports"
            moduleLabel="Audit & Reports"
            primaryInputHint="Filter by RiskTier or date range"
            requiredPermission={APP_PERMISSIONS.REPORTS_VIEW}
            requiredEntitlement={APP_ENTITLEMENTS.REPORTS}
          >
            <ReportsPage />
          </ShellPage>
        }
      />

      {/* Legacy redirects */}
      <Route path="/ai-inbox" element={<Navigate to={ROUTES.APP.AI_INGRESS} replace />} />
      <Route path="/workspace/*" element={<Navigate to={ROUTES.APP.DASHBOARD} replace />} />
      <Route path="/admin/*" element={<Navigate to={ROUTES.APP.COMPANY_PROFILE} replace />} />

      {/* Catch-All fallback */}
      <Route path="*" element={<Navigate to={ROUTES.PUBLIC.LANDING} replace />} />
    </Routes>
  );
};
