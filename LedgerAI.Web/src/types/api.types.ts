import type {
  AccountingTreatment,
  AccountType,
  ChargeDirection,
  InvoiceType,
  OrderStatus,
  PaymentTerms,
  RiskTier,
  StockMovementType,
  UserRole,
} from './enums';

// ----------------------------------------------------------------------------
// Auth (/api/auth/*)
// ----------------------------------------------------------------------------
export interface LoginRequestDto {
  identifier: string;
  password: string;
  tenantId?: string | null;
  tenantCode?: string | null;
}

export interface AuthUserDto {
  id: string;
  tenantId: string;
  tenantCode: string;
  businessName: string;
  userCode: string;
  fullName: string;
  email: string;
  role: string;
  isPlatformTenant: boolean;
  allowedFeatures: Record<string, boolean>;
  permissions: string[];
}

export interface LoginResponseDto {
  accessToken: string;
  tokenType: string;
  expiresInSeconds: number;
  expiresAtUtc: string;
  user: AuthUserDto;
}

// ----------------------------------------------------------------------------
// Company & Permissions (/api/company/*)
// ----------------------------------------------------------------------------
export interface CompanyProfileDto {
  id: string;
  tenantCode: string;
  businessName: string;
  domainSlug?: string | null;
  whatsAppPhoneNumberId?: string | null;
  ntnNo?: string | null;
  strnNo?: string | null;
  currencyCode: string;
  isActive: boolean;
  createdAt: string;
  allowedFeatures: Record<string, boolean>;
}

export interface UpdateCompanyProfileDto {
  businessName: string;
  domainSlug?: string | null;
  whatsAppPhoneNumberId?: string | null;
  ntnNo?: string | null;
  strnNo?: string | null;
  currencyCode: string;
}

export interface PermissionGrantDto {
  permissionKey: string;
  isGranted: boolean;
}

export interface UpdatePermissionsDto {
  permissions: PermissionGrantDto[];
}

export interface RolePermissionsDto {
  role: string;
  effectivePermissions: string[];
  customGrants: PermissionGrantDto[];
}

export interface PermissionMatrixDto {
  availablePermissions: string[];
  roles: RolePermissionsDto[];
}

export interface UserPermissionsDto {
  userId: string;
  userCode: string;
  role: string;
  effectivePermissions: string[];
  overrides: PermissionGrantDto[];
}

export interface RegisterCompanyRequestDto {
  tenantCode: string;
  businessName: string;
  domainSlug?: string | null;
  whatsAppPhoneNumberId?: string | null;
  ntnNo?: string | null;
  strnNo?: string | null;
  currencyCode: string;
  ownerUserCode: string;
  ownerFullName: string;
  ownerEmail: string;
  ownerPassword: string;
}

// ----------------------------------------------------------------------------
// System Metadata (/api/metadata)
// ----------------------------------------------------------------------------
export interface SystemMetadataDto {
  application: string;
  version: string;
  framework: string;
  status: string;
  environment: string;
  databaseEngine: string;
  serverTimeUtc: string;
}

export interface AuditLogDto {
  id: string;
  userId?: string | null;
  actorSnapshot: string;
  actionTaken: string;
  entityName: string;
  entityId?: string | null;
  oldValuesJson?: string | null;
  newValuesJson?: string | null;
  correlationId?: string | null;
  createdAt: string;
}

// ----------------------------------------------------------------------------
// Users (/api/users)
// ----------------------------------------------------------------------------
export interface UserDto {
  id: string;
  tenantId: string;
  userCode: string;
  fullName: string;
  email: string;
  role: UserRole | string;
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
}

export interface CreateUserDto {
  userCode: string;
  fullName: string;
  email: string;
  role: UserRole | string;
  password?: string | null;
  isActive: boolean;
}

export interface UpdateUserDto {
  userCode: string;
  fullName: string;
  email: string;
  role: UserRole | string;
  password?: string | null;
  isActive: boolean;
}

// ----------------------------------------------------------------------------
// Catalog (/api/catalog/*)
// ----------------------------------------------------------------------------
export interface ProductDto {
  id: string;
  productCode: string;
  name: string;
  categoryId?: string | null;
  categoryName?: string | null;
  baseUnitId: string;
  baseUnitCode?: string | null;
  secondaryUnitId?: string | null;
  packSize: number;
  barcode?: string | null;
  defaultSalesPrice: number;
  defaultPurchasePrice: number;
  minimumStock: number;
  isService: boolean;
  isActive: boolean;
  attributesJson?: string | null;
}

export interface CreateUpdateProductDto {
  productCode: string;
  name: string;
  categoryId?: string | null;
  baseUnitId: string;
  secondaryUnitId?: string | null;
  packSize: number;
  barcode?: string | null;
  defaultPurchasePrice: number;
  defaultSalesPrice: number;
  minimumStock: number;
  isService: boolean;
  isActive: boolean;
  attributesJson?: string | null;
}

export interface CategoryDto {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface CreateUpdateCategoryDto {
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface UnitOfMeasureDto {
  id: string;
  unitCode: string;
  name: string;
  allowFractional: boolean;
  aliasesJson?: string | null;
  isActive: boolean;
}

export interface CreateUpdateUnitOfMeasureDto {
  unitCode: string;
  name: string;
  allowFractional: boolean;
  aliasesJson?: string | null;
  isActive: boolean;
}

// ----------------------------------------------------------------------------
// Inventory (/api/inventory/*)
// ----------------------------------------------------------------------------
export interface WarehouseDto {
  id: string;
  warehouseCode: string;
  name: string;
  address?: string | null;
  isActive: boolean;
}

export interface CreateUpdateWarehouseDto {
  warehouseCode: string;
  name: string;
  address?: string | null;
  isActive: boolean;
}

export interface StockItemDto {
  id: string;
  warehouseId: string;
  warehouseName?: string | null;
  productId: string;
  productCode?: string | null;
  productName?: string | null;
  quantityOnHand: number;
  quantityReserved: number;
}

export interface StockBatchDto {
  id: string;
  warehouseId: string;
  productId: string;
  batchCode: string;
  unitCost: number;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  manufacturedAt?: string | null;
  expiresAt?: string | null;
}

export interface CreateStockBatchDto {
  warehouseId: string;
  productId: string;
  batchCode: string;
  unitCost: number;
  quantityOnHand: number;
  manufacturedAt?: string | null;
  expiresAt?: string | null;
}

export interface UpdateStockBatchDto {
  unitCost: number;
  manufacturedAt?: string | null;
  expiresAt?: string | null;
}

export interface StockMovementDto {
  id: string;
  warehouseId: string;
  productId: string;
  batchId: string;
  movementType: string;
  quantityDelta: number;
  unitCost: number;
  referenceType: string;
  referenceId: string;
  createdAt: string;
}

export interface RecordStockMovementDto {
  warehouseId: string;
  productId: string;
  batchId: string;
  movementType: StockMovementType | number;
  quantityDelta: number;
  unitCost: number;
  referenceType: string;
  referenceId: string;
  notes?: string | null;
}

export interface StockAdjustmentDto {
  warehouseId: string;
  productId: string;
  batchId: string;
  quantityDelta: number;
  isDamageOrExpiry: boolean;
  notes?: string | null;
}

export interface StockTransferDto {
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  productId: string;
  sourceBatchId: string;
  quantity: number;
  notes?: string | null;
}

export interface StockTransferResultDto {
  transferReferenceId: string;
  sourceBatchId: string;
  destinationBatchId: string;
  quantityTransferred: number;
  outMovement: StockMovementDto;
  inMovement: StockMovementDto;
}

// ----------------------------------------------------------------------------
// Accounts & Ledger (/api/accounts/*)
// ----------------------------------------------------------------------------
export interface AccountDto {
  id: string;
  accountCode: string;
  accountType: AccountType | number;
  subCategory?: string | null;
  name: string;
  cnicNo?: string | null;
  phoneNo?: string | null;
  mobileNo?: string | null;
  whatsAppWamidRef?: string | null;
  email?: string | null;
  ntnNo?: string | null;
  strnNo?: string | null;
  ibanNo?: string | null;
  bankAccountNo?: string | null;
  contactPerson?: string | null;
  cpContactNo?: string | null;
  address?: string | null;
  businessAddress?: string | null;
  remarks?: string | null;
  metadataJson: string;
  currentBalance: number;
  creditLimit: number;
  riskTier: RiskTier | number;
  isActive: boolean;
}

export interface CreateAccountDto {
  accountCode: string;
  accountType: AccountType | number;
  subCategory?: string | null;
  name: string;
  cnicNo?: string | null;
  phoneNo?: string | null;
  mobileNo?: string | null;
  whatsAppWamidRef?: string | null;
  email?: string | null;
  ntnNo?: string | null;
  strnNo?: string | null;
  ibanNo?: string | null;
  bankAccountNo?: string | null;
  contactPerson?: string | null;
  cpContactNo?: string | null;
  address?: string | null;
  businessAddress?: string | null;
  remarks?: string | null;
  openingBalance: number;
  openingBalanceType?: 'DR' | 'CR' | string | null;
  creditLimit: number;
  riskTier: RiskTier | number;
  isActive: boolean;
  metadataJson?: string | null;
}

export type UpdateAccountDto = Omit<CreateAccountDto, 'openingBalance' | 'openingBalanceType'>;

export interface LedgerEntryDto {
  id: string;
  accountId: string;
  orderId?: string | null;
  invoiceId?: string | null;
  entryType: string;
  amount: number;
  runningBalance: number;
  notes?: string | null;
  createdAt: string;
}

export interface PaymentAllocationDto {
  id: string;
  accountId: string;
  debitEntryId: string;
  creditEntryId: string;
  amount: number;
  createdAt: string;
}

export interface PostLedgerEntryDto {
  entryType: 'DEBIT' | 'CREDIT' | string;
  amount: number;
  orderId?: string | null;
  invoiceId?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
  enforceCreditLimit?: boolean;
  autoAllocateFifo?: boolean;
}

export interface ReverseLedgerEntryDto {
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface AllocatePaymentDto {
  creditEntryId: string;
}

export interface LedgerPostingResultDto {
  entry: LedgerEntryDto;
  accountCurrentBalance: number;
  allocations: PaymentAllocationDto[];
  unallocatedCreditAmount: number;
}

export interface FifoAllocationResultDto {
  creditEntryId: string;
  totalAllocated: number;
  remainingUnallocated: number;
  allocations: PaymentAllocationDto[];
}

// ----------------------------------------------------------------------------
// Orders (/api/orders/*)
// ----------------------------------------------------------------------------
export interface OrderDto {
  id: string;
  orderCode: string;
  accountId: string;
  orderStatus: OrderStatus | number;
  paymentTerms: PaymentTerms | number;
  totalAmount: number;
  upfrontPaidAmount: number;
  aiConfidenceScore?: number | null;
  requiresApproval: boolean;
  approvalReason?: string | null;
  createdAt: string;
  items: OrderItemDto[];
}

export interface OrderItemDto {
  id: string;
  productId: string;
  warehouseId: string;
  batchId?: string | null;
  orderedUnitId: string;
  orderedQuantity: number;
  orderedUnitPrice: number;
  totalPrice: number;
}

export interface CreateOrderItemDto {
  productId: string;
  warehouseId: string;
  batchId?: string | null;
  orderedUnitId: string;
  orderedQuantity: number;
  orderedUnitPrice: number;
}

export interface CreateOrderDto {
  accountId: string;
  paymentTerms: PaymentTerms | number;
  upfrontPaidAmount: number;
  aiConfidenceScore?: number | null;
  idempotencyKey?: string | null;
  rawIntentSummary?: string | null;
  executionMetadataJson?: string | null;
  items: CreateOrderItemDto[];
}

export interface UpdatePendingOrderDto {
  paymentTerms: PaymentTerms | number;
  upfrontPaidAmount: number;
  aiConfidenceScore?: number | null;
  rawIntentSummary?: string | null;
  executionMetadataJson?: string | null;
  items: CreateOrderItemDto[];
}

export interface ApproveOrderDto {
  approvedBy?: string | null;
  notes?: string | null;
}

export interface RejectOrderDto {
  reason?: string | null;
}

export interface CancelOrderDto {
  reason?: string | null;
}

export interface StockReservationDto {
  id: string;
  orderId: string;
  orderItemId: string;
  warehouseId: string;
  productId: string;
  batchId: string;
  reservedQuantity: number;
  releasedQuantity: number;
  committedQuantity: number;
  openReservedQuantity: number;
  status: string;
  createdAt: string;
}

export interface OrderLifecycleResultDto {
  order: OrderDto;
  creditExposure: number;
  reservations: StockReservationDto[];
}

// ----------------------------------------------------------------------------
// Invoices (/api/invoices/*)
// ----------------------------------------------------------------------------
export interface InvoiceDto {
  id: string;
  invoiceType: InvoiceType | number;
  voucherSeries: string;
  invoiceNumber: string;
  orderId?: string | null;
  accountId: string;
  invoiceStatus: string;
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  dueDate?: string | null;
  issuedAt: string;
  items: InvoiceItemDto[];
}

export interface InvoiceItemDto {
  id: string;
  productId: string;
  warehouseId: string;
  batchId: string;
  unitId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface CreateInvoiceItemDto {
  productId: string;
  warehouseId: string;
  batchId?: string | null;
  batchCode?: string | null;
  manufacturedAt?: string | null;
  expiresAt?: string | null;
  unitId: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  taxRate: number;
}

export interface CreateInvoiceChargeDto {
  chargeType: string;
  chargeDirection: ChargeDirection | number;
  accountingTreatment: AccountingTreatment | number;
  payableAccountId?: string | null;
  amount: number;
  notes?: string | null;
}

export interface CreateInvoiceDto {
  invoiceType: InvoiceType | number;
  invoiceNumber: string;
  orderId?: string | null;
  accountId: string;
  warehouseId?: string | null;
  transporterAccountId?: string | null;
  biltyNumber?: string | null;
  discountAmount: number;
  initialPaymentAmount: number;
  dueDate?: string | null;
  idempotencyKey?: string | null;
  notes?: string | null;
  items: CreateInvoiceItemDto[];
  charges: CreateInvoiceChargeDto[];
}

export interface IssueInvoiceFromOrderDto {
  invoiceNumber?: string | null;
  transporterAccountId?: string | null;
  biltyNumber?: string | null;
  discountAmount: number;
  paymentAmount?: number | null;
  dueDate?: string | null;
  idempotencyKey?: string | null;
  notes?: string | null;
  charges: CreateInvoiceChargeDto[];
}

export interface RecordInvoicePaymentDto {
  amount: number;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface ReturnInvoiceItemDto {
  invoiceItemId: string;
  quantity: number;
}

export interface RecordInvoiceReturnDto {
  notes?: string | null;
  idempotencyKey?: string | null;
  autoAllocateToInvoice: boolean;
  items: ReturnInvoiceItemDto[];
}

export interface VoidInvoiceDto {
  reason?: string | null;
  idempotencyKey?: string | null;
}

export interface UpdateDraftInvoiceDto {
  transporterAccountId?: string | null;
  biltyNumber?: string | null;
  discountAmount: number;
  dueDate?: string | null;
  notes?: string | null;
}

export interface InvoiceLifecycleResultDto {
  invoice: InvoiceDto;
  accountCurrentBalance: number;
  invoiceLedgerEntry?: LedgerEntryDto | null;
  paymentLedgerEntry?: LedgerEntryDto | null;
}

export interface InvoiceReturnResultDto {
  invoice: InvoiceDto;
  returnTotal: number;
  accountCurrentBalance: number;
  returnLedgerEntry: LedgerEntryDto;
}

// ----------------------------------------------------------------------------
// AI Chat (/api/aichat/message)
// ----------------------------------------------------------------------------
export interface AiDecisionLogDto {
  correlationId: string;
  agentName: string;
  inputPayload: string;
  outputPayload: string;
  confidenceScore: number;
  latencyMs: number;
  modelUsed: string;
  timestamp: string;
}

export interface NormalizedIntentItemDto {
  productName: string;
  quantity: number;
  unit?: string | null;
  targetPrice?: number | null;
}

export interface NormalizedIntentDto {
  intentType: string;
  confidenceScore: number;
  customerIdentifier?: string | null;
  items: NormalizedIntentItemDto[];
  parameters: Record<string, string>;
  rawText?: string | null;
}
