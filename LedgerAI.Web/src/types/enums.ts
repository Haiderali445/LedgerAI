export enum AccountType {
  Customer = 'Customer',
  Supplier = 'Supplier',
  Bank = 'Bank',
  Cash = 'Cash',
  Expense = 'Expense',
  Transporter = 'Transporter',
  Investor = 'Investor',
}

export enum OrderStatus {
  PendingApproval = 'PendingApproval',
  Validated = 'Validated',
  Committed = 'Committed',
  Rejected = 'Rejected',
  Cancelled = 'Cancelled',
}

export enum PaymentTerms {
  Cash = 'Cash',
  Credit = 'Credit',
  Partial = 'Partial',
}

export enum RiskTier {
  Low = 'Low',
  Medium = 'Medium',
  High = 'High',
  Critical = 'Critical',
}

export enum InvoiceType {
  Purchase = 'Purchase',
  Sale = 'Sale',
}

export enum StockMovementType {
  Purchase = 'Purchase',
  Sale = 'Sale',
  SalesReturn = 'SalesReturn',
  PurchaseReturn = 'PurchaseReturn',
  TransferIn = 'TransferIn',
  TransferOut = 'TransferOut',
  DamageExpiry = 'DamageExpiry',
  Adjustment = 'Adjustment',
}

export enum AccountingTreatment {
  CapitalizeLandedCost = 'CapitalizeLandedCost',
  FulfillmentExpense = 'FulfillmentExpense',
  TaxPassThrough = 'TaxPassThrough',
  DiscountWaiver = 'DiscountWaiver',
}

export enum ChargeDirection {
  AddToBill = 'AddToBill',
  DeductFromBill = 'DeductFromBill',
  MemoOnly = 'MemoOnly',
}

export enum InboundProcessingStatus {
  Received = 'Received',
  Processing = 'Processing',
  Processed = 'Processed',
  Failed = 'Failed',
  Ignored = 'Ignored',
}

export enum UserRole {
  Owner = 'Owner',
  Admin = 'Admin',
  Manager = 'Manager',
  Operator = 'Operator',
  Viewer = 'Viewer',
}

/**
 * Normalizes .NET System.Text.Json enum values (integers 0..N by default when
 * JsonStringEnumConverter is not registered, or string names).
 */
export function normalizeEnumValue<T extends string>(
  value: T | number | string | null | undefined,
  orderedValues: readonly T[]
): T | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') {
    return orderedValues[value];
  }
  if (typeof value === 'string') {
    const asNumber = Number(value);
    if (!Number.isNaN(asNumber) && value.trim() !== '') {
      return orderedValues[asNumber];
    }
    return orderedValues.find((v) => v.toLowerCase() === value.toLowerCase());
  }
  return undefined;
}

export const ACCOUNT_TYPES_ORDERED = [
  AccountType.Customer,
  AccountType.Supplier,
  AccountType.Bank,
  AccountType.Cash,
  AccountType.Expense,
  AccountType.Transporter,
  AccountType.Investor,
] as const;

export const ORDER_STATUSES_ORDERED = [
  OrderStatus.PendingApproval,
  OrderStatus.Validated,
  OrderStatus.Committed,
  OrderStatus.Rejected,
  OrderStatus.Cancelled,
] as const;

export const PAYMENT_TERMS_ORDERED = [
  PaymentTerms.Cash,
  PaymentTerms.Credit,
  PaymentTerms.Partial,
] as const;

export const RISK_TIERS_ORDERED = [
  RiskTier.Low,
  RiskTier.Medium,
  RiskTier.High,
  RiskTier.Critical,
] as const;

export const INVOICE_TYPES_ORDERED = [InvoiceType.Purchase, InvoiceType.Sale] as const;

export const CHARGE_DIRECTIONS_ORDERED = [
  ChargeDirection.AddToBill,
  ChargeDirection.DeductFromBill,
  ChargeDirection.MemoOnly,
] as const;

export const ACCOUNTING_TREATMENTS_ORDERED = [
  AccountingTreatment.CapitalizeLandedCost,
  AccountingTreatment.FulfillmentExpense,
  AccountingTreatment.TaxPassThrough,
  AccountingTreatment.DiscountWaiver,
] as const;

export const STOCK_MOVEMENT_TYPES_ORDERED = [
  StockMovementType.Purchase,
  StockMovementType.Sale,
  StockMovementType.SalesReturn,
  StockMovementType.PurchaseReturn,
  StockMovementType.TransferIn,
  StockMovementType.TransferOut,
  StockMovementType.DamageExpiry,
  StockMovementType.Adjustment,
] as const;
