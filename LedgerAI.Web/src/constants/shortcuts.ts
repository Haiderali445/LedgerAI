export interface ShortcutSpec {
  combo: string;
  label: string;
  behavior: string;
}

/**
 * Navigation shortcuts using Function keys (F1-F10).
 * F5 (browser reload), F11 (browser fullscreen), and F12 (DevTools) are
 * intentionally left unbound so browser/OS escape hatches remain intact.
 */
export const NAV_SHORTCUTS = {
  DASHBOARD: { combo: 'f1', label: 'F1', behavior: 'Open Dashboard' },
  COMMAND_CENTER: { combo: 'f2', label: 'F2', behavior: 'Open Command Center' },
  AI_INGRESS: { combo: 'f3', label: 'F3', behavior: 'Open AI Ingress' },
  ORDERS: { combo: 'f4', label: 'F4', behavior: 'Open Orders' },
  CATALOG_INVENTORY: { combo: 'f6', label: 'F6', behavior: 'Open Catalog & Inventory' },
  ACCOUNTS: { combo: 'f7', label: 'F7', behavior: 'Open Accounts' },
  INVOICES: { combo: 'f8', label: 'F8', behavior: 'Open Invoices' },
  COMPANY: { combo: 'f9', label: 'F9', behavior: 'Open Company' },
  AUDIT_REPORTS: { combo: 'f10', label: 'F10', behavior: 'Open Audit & Reports' },
} as const satisfies Record<string, ShortcutSpec>;

/**
 * Global workspace action shortcuts (one behavior = one key).
 */
export const SHORTCUTS: Record<string, ShortcutSpec> = {
  COMMAND_PALETTE: { combo: 'ctrl+k', label: 'Ctrl+K', behavior: 'Focus global command / search bar' },
  SIDEBAR_TOGGLE: { combo: 'ctrl+b', label: 'Ctrl+B', behavior: 'Collapse or expand navigation rail' },
  LEDGE_DRAWER: { combo: 'ctrl+.', label: 'Ctrl+.', behavior: 'Toggle Ledge AI co-pilot drawer' },
  COMMIT_PRIMARY: { combo: 'ctrl+enter', label: 'Ctrl+Enter', behavior: 'Commit active workbench entry' },
  CLOSE_PANEL: { combo: 'escape', label: 'Esc', behavior: 'Close active drawer/modal or blur search' },
};
