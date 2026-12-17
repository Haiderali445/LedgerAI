export type SemanticTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

export interface StatusDisplay {
  label: string;
  tone: SemanticTone;
}

export const ORDER_STATUS_MAP: Record<string, StatusDisplay> = {
  PendingApproval: { label: 'Pending Approval', tone: 'warning' },
  Validated: { label: 'Validated', tone: 'info' },
  Committed: { label: 'Committed', tone: 'success' },
  Rejected: { label: 'Rejected', tone: 'danger' },
  Cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const RISK_TIER_MAP: Record<string, StatusDisplay> = {
  Low: { label: 'Low', tone: 'success' },
  Medium: { label: 'Medium', tone: 'warning' },
  High: { label: 'High', tone: 'danger' },
  Critical: { label: 'Critical', tone: 'danger' },
};

export const PAYMENT_TERM_MAP: Record<string, StatusDisplay> = {
  Cash: { label: 'Cash', tone: 'success' },
  Partial: { label: 'Partial', tone: 'warning' },
  Credit: { label: 'Credit', tone: 'info' },
};
