/** Shared API contracts for the Aurora backend. */

export type JsonObject = Record<string, unknown>
export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[]

export interface ApiErrorBody {
  error?: string
  detail?: string
  title?: string
  message?: string
  [key: string]: unknown
}

/* ------------------------------------------------------------------ */
/* Authentication                                                      */
/* ------------------------------------------------------------------ */

export interface UserResponse {
  id: string
  organisationId: string
  organisationName: string
  businessArea: string
  organisationEmail: string
  isOrganisationEmailVerified: boolean
  username: string
  email: string
  isEmailVerified: boolean
  firstName: string
  lastName: string
  roleId: string
  role: string
}

export interface AuthResponse {
  accessToken: string
  expiresAt: string
  user: UserResponse
}

export interface LoginRequest {
  usernameOrEmail: string
  password: string
}

export interface RegisterRequest {
  username: string
  email: string
  password: string
  firstName: string
  lastName: string
  organisationName: string
  businessArea: string
  organisationEmail: string
  isOrganisationEmailVerified: boolean
  isEmailVerified: boolean
  role?: string | null
}

export interface OnboardUserRequest {
  username: string
  email: string
  password: string
  firstName: string
  lastName: string
  isEmailVerified: boolean
  role?: string | null
}

export interface VerifyEmailRequest {
  email: string
  code: string
}

export interface ResetPasswordRequest {
  email: string
  code: string
  newPassword: string
}

export interface MessageResponse {
  message: string
}

/* ------------------------------------------------------------------ */
/* Platform                                                            */
/* ------------------------------------------------------------------ */

export interface PlatformMe {
  tenantId: string
  slug: string
  userId: string | null
  roles: string[]
  isPortalUser: boolean
}

export interface MemberResponse {
  userId: string
  username: string
  email: string
  roles: string[]
}

export interface RoleResponse {
  name: string
  permissions: string[]
}

export interface AuditEvent {
  id: string
  actorId: string
  action: string
  objectType: string
  objectId: string | null
  occurredAt: string
}

export interface AccessExplanation {
  allowed: boolean
  reason: string
  matchedRules: string[]
}

export interface SetRolePermissionsRequest {
  permissions: string[]
}

export interface SetRolePermissionsResponse {
  role: string
  permissions: string[]
}

export interface SharingDefaultsRequest {
  objectName: string
  defaultAccess: 'private' | 'read' | 'write' | string
}

export interface SharingGrantRequest {
  objectName: string
  recordId: string
  granteeType: string
  grantee: string
  access: 'read' | 'write' | string
}

export interface SharingRuleRequest {
  objectName: string
  granteeType: string
  grantee: string
  access: 'read' | 'write' | string
  conditions: Record<string, unknown>
}

export interface FieldPermissionRequest {
  objectName: string
  roleName: string
  fieldName: string
  canRead: boolean
  canEdit: boolean
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

export interface FieldDefinition {
  name: string
  type: string
  required: boolean
  readOnly: boolean
  defaultValue: string | null
  options: string[] | null
  relatedObject?: string | null
  label?: string | null
}

export interface ViewDefinition {
  name: string
  type: string
  fields: string[] | null
}

export interface RelationshipDefinition {
  name: string
  relatedObject: string
  type: string
}

export interface ObjectDefinition {
  developerName: string
  label: string
  description: string | null
  fields: FieldDefinition[]
  actions: string[]
  views: ViewDefinition[]
  relationships: RelationshipDefinition[]
  sharingDefault: string
}

export interface RecordEnvelope {
  id: string
  objectName: string
  data: JsonObject
  ownerId: string | null
  status: string | null
  createdAt: string
  updatedAt: string
}

export interface RecordFilter {
  field: string
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in' | string
  value: unknown
}

export interface QueryRequest {
  filters?: RecordFilter[] | null
  sortBy?: string | null
  descending?: boolean
  skip?: number
  take?: number
}

export interface ActionResult {
  action: string
  objectName: string
  recordId: string
  accepted: boolean
  message: string
}

/* ------------------------------------------------------------------ */
/* Workflows                                                           */
/* ------------------------------------------------------------------ */

export interface WorkflowStep {
  name: string
  actions: string[]
  approverRole: string | null
  conditionJson: string | null
  amountThreshold: number | null
}

export interface WorkflowDefinition {
  developerName: string
  label: string
  objectName: string
  triggerAction: string | null
  conditionJson: string | null
  steps: WorkflowStep[]
}

export interface ApprovalResponse {
  id: string
  runId: string
  stepName: string
  approverRole: string
  status: 'pending' | 'approved' | 'rejected' | string
  comment: string | null
  decidedAt: string | null
}

export interface WorkflowRunResponse {
  id: string
  definitionName: string
  objectName: string
  recordId: string
  status: string
  approvals: ApprovalResponse[]
  createdAt: string
}

export interface StartWorkflowRequest {
  definitionName: string
  objectName: string
  recordId: string
  context?: JsonObject | null
}

export interface ApprovalDecisionRequest {
  decision: 'approve' | 'reject' | string
  comment?: string | null
}

/* ------------------------------------------------------------------ */
/* Proposals                                                           */
/* ------------------------------------------------------------------ */

export interface ProposalResponse {
  id: string
  title: string
  description: string
  status: 'pending' | 'approved' | 'rejected' | 'published' | string
  requestedBy: string
  changeCount: number
  createdAt: string
  reviewedAt: string | null
}

export interface MetadataPatch {
  kind: 'object' | 'workflow' | string
  operation: 'upsert' | 'delete' | string
  developerName: string
  document?: JsonObject | null
}

export interface ProposalRequest {
  title: string
  description: string
  changes: MetadataPatch[]
}

export interface ReviewRequest {
  approve: boolean
  comment?: string | null
}

export interface SnapshotResponse {
  id: string
  version: number
  label: string
  createdBy: string
  createdAt: string
  objectCount: number
}

/* ------------------------------------------------------------------ */
/* Finance                                                             */
/* ------------------------------------------------------------------ */

export interface InvoiceResponse {
  id: string
  number: string
  status: string
  customerName: string
  currency: string
  total: number
  amountPaid: number
  balance: number
  dueDate: string
}

export interface InvoiceLineRequest {
  description: string
  quantity: number
  unitPrice: number
}

export interface InvoiceRequest {
  customerId?: string | null
  customerName: string
  issueDate: string
  dueDate: string
  currency: string
  lines: InvoiceLineRequest[]
  notes?: string | null
}

export interface SendInvoiceResponse {
  number: string
  sent: boolean
}

export interface PaymentCheckout {
  provider: string
  checkoutId: string
  checkoutUrl: string
  amount: number
  currency: string
}

export interface PaymentResponse {
  id: string
  invoiceId: string
  amount: number
  method: string
  status: string
  providerPaymentId: string | null
  receivedAt: string
}

export interface PaymentRequest {
  invoiceId: string
  amount: number
  method: string
  providerPaymentId?: string | null
}

export interface ExpenseResponse {
  id: string
  title: string
  amount: number
  currency: string
  category: string
  status: string
  date: string
  receiptKey: string | null
}

export interface ExpenseRequest {
  title: string
  amount: number
  currency: string
  category: string
  date: string
  receiptKey?: string | null
}

export interface VendorResponse {
  id: string
  name: string
  email: string | null
  gstin: string | null
}

export interface VendorRequest {
  name: string
  email?: string | null
  gstin?: string | null
}

export interface BillRequest {
  vendorId: string
  number: string
  dueDate: string
  amount: number
  currency: string
}

export interface BillResponse {
  id: string
  vendorId: string
  number: string
  amount: number
  currency: string
  dueDate: string
  status: string
}

export interface FinanceDashboard {
  revenue: number
  outstandingReceivables: number
  outstandingPayables: number
  expenses: number
  overdueInvoices: number
  paidInvoices: number
}

/* ------------------------------------------------------------------ */
/* Connect & notifications                                             */
/* ------------------------------------------------------------------ */

export interface ConnectionResponse {
  id: string
  name: string
  baseUrl: string
  authType: string
  allowedHosts: string[]
  createdAt: string
}

export interface ConnectionRequest {
  name: string
  baseUrl: string
  authType: string
  allowedHosts: string[]
  secret?: string | null
}

export interface ConnectionTestResponse {
  id: string
  name: string
  reachable: boolean
  detail: string
}

export interface WebhookSubscriptionResponse {
  id: string
  name: string
  connectionId: string | null
  objectName: string
  events: string[]
  path: string
  paused: boolean
  createdAt: string
}

export interface WebhookSubscriptionRequest {
  name: string
  connectionId?: string | null
  objectName: string
  events: string[]
  path: string
  conditionJson?: string | null
  paused?: boolean
}

export interface WebhookSubscriptionCreatedResponse {
  subscription: WebhookSubscriptionResponse
  signingSecret: string
}

export interface WebhookDeliveryResponse {
  id: string
  subscriptionId: string
  deliveryId: string
  eventType: string
  status: string
  attempts: number
  responseCode: number | null
  createdAt: string
  deliveredAt: string | null
}

export interface WebhookDeliveryRequest {
  eventType: string
  payloadJson: string
}

export interface WebhookEventResponse {
  id: string
  provider: string
  eventType: string
  providerPaymentId: string | null
  bodyHash: string
  verified: boolean
  receivedAt: string
}

export interface ApiClientResponse {
  id: string
  name: string
  role: string
  clientIdHint: string
  allowedIps: string[]
  revoked: boolean
  createdAt: string
}

export interface CreateApiClientRequest {
  name: string
  role: string
  allowedIps?: string[] | null
}

export interface ApiClientCreatedResponse {
  client: ApiClientResponse
  clientId: string
  clientSecret: string
}

export interface CreateCheckoutRequest {
  referenceId: string
  amount: number
  currency: string
  description: string
}

export interface CheckoutResponse {
  id: string
  provider: string
  checkoutId: string
  checkoutUrl: string
  amount: number
  currency: string
  status: string
  createdAt: string
}

export interface NotificationResponse {
  messageId: string
  userId: string
  type: string
  title: string
  body: string | null
  link: string | null
  isRead: boolean
  createdAt: string
}

/* ------------------------------------------------------------------ */
/* Billing                                                             */
/* ------------------------------------------------------------------ */

export interface BillingSourceDefinition {
  id: string
  developerName: string
  label: string
  description: string | null
  objectName: string
  amountField: string
  customerField: string
  descriptionField: string
  filterExpressionJson: string | null
  currency: string | null
  serviceDateField: string | null
  invoiceGroupBy: string | null
  lineGroupBy: string | null
  scheduleJson: string | null
  active: boolean
}

export interface SaveBillingSourceRequest {
  developerName: string
  label: string
  description?: string | null
  objectName: string
  amountField: string
  customerField: string
  descriptionField: string
  filterExpressionJson?: string | null
  currency?: string | null
  serviceDateField?: string | null
  invoiceGroupBy?: string | null
  lineGroupBy?: string | null
  scheduleJson?: string | null
  active?: boolean
}

export interface BillingRun {
  id: string
  status: string
  periodStart: string
  periodEnd: string
  sources: string[]
  itemCount: number
  excludedCount: number
  invoiceCount: number
  totalAmount: number
  invoicedAmount: number
  error: string | null
  sourceId: string | null
  nextDueDate: string | null
  startedBy: string
  startedAt: string
  completedAt: string | null
}

export interface BillingItem {
  id: string
  runId: string
  sourceId: string
  sourceObject: string
  recordId: string
  customerName: string
  description: string
  quantity: number
  unitPrice: number
  amount: number
  currency: string
  serviceDate: string
  status: string
  reason: string | null
  invoiceId: string | null
  invoiceNumber: string | null
}

export interface CreateBillingRunRequest {
  periodStart: string
  periodEnd: string
  sources?: string[] | null
}

export interface ReviewDecisionRequest {
  itemIds: string[]
  decision: 'exclude' | 'include' | string
  reason?: string | null
}

export interface GeneratedInvoiceSummary {
  invoiceId: string
  number: string
  customerName: string
  currency: string
  amount: number
  lineCount: number
}

export interface GenerateInvoiceResult {
  runId: string
  invoiceCount: number
  itemCount: number
  totalAmount: number
  invoices: GeneratedInvoiceSummary[]
}

export interface CreateRetainerRunRequest {
  sourceId: string
  asOf?: string | null
}

/* ------------------------------------------------------------------ */
/* Content, sites, media, attachments                                  */
/* ------------------------------------------------------------------ */

/** 0 = Draft, 1 = Published, 2 = Archived */
export type ContentStatus = 0 | 1 | 2 | number

export interface DocumentVersionResponse {
  space: string
  key: string
  version: number
  status: ContentStatus
  contentType: string
  contentHash: string
  objectBucket: string
  objectKey: string
  createdAt: string
  updatedAt: string
}

export interface PublishDocumentResponse {
  space: string
  key: string
  version: number
  status: ContentStatus
  archivedVersions: number[]
}

export interface SaveDocumentRequest {
  content: string
  contentType: string
}

export interface PageBlockRequest {
  kind: string
  props?: JsonObject | null
}

export interface PageRequest {
  developerName: string
  route: string
  audience: string
  blocks: PageBlockRequest[]
}

export interface SitePage {
  id: string
  developerName: string
  route: string
  audience: string
  blocks: PageBlockRequest[]
  status: ContentStatus
  version: number
}

export interface SiteResponse {
  id: string
  developerName: string
  name: string
  domains: string[]
  audience: string
  theme: JsonObject | null
  navigation: JsonValue[] | null
  guestRole: string | null
  seo: JsonObject | null
  status: ContentStatus
  version: number
  publishedAt: string | null
  pages: SitePage[]
}

export interface SiteRequest {
  developerName: string
  name: string
  domains?: string[] | null
  audience: string
  theme?: JsonObject | null
  navigation?: JsonValue[] | null
  guestRole?: string | null
  seo?: JsonObject | null
  pages: PageRequest[]
}

export interface MediaResponse {
  id: string
  fileName: string
  contentType: string
  size: number
  objectBucket: string
  objectKey: string
  url: string
  isPrivate: boolean
  createdAt: string
}

export interface AttachmentResponse {
  id: string
  recordObjectName: string
  recordId: string
  fileName: string
  objectName: string
  contentType: string
  size: number
  url: string
  createdAt: string
}

export interface AttachFileRequest {
  recordObjectName: string
  recordId: string
  fileName: string
  objectName: string
  contentType: string
  /** Base64-encoded bytes. */
  content: string
}

/* ------------------------------------------------------------------ */
/* Import & templates                                                  */
/* ------------------------------------------------------------------ */

export interface ImportPreviewRequest {
  objectName: string
  fileName: string
  contentBase64: string
}

export interface ImportSuggestedMapping {
  column: string
  field: string
  score: number
  recommended: boolean
}

export interface ImportIssue {
  rowNumber?: number
  field?: string
  message?: string
  code?: string
  [key: string]: unknown
}

export interface ImportRow {
  number: number
  values: Record<string, string>
  mappedValues: Record<string, unknown>
  issues: ImportIssue[]
}

export interface ImportCounts {
  totalRows: number
  validRows: number
  invalidRows: number
  duplicateRows: number
}

export interface ImportPreview {
  jobId: string
  objectName: string
  fileName: string
  headers: string[]
  suggestedMapping: ImportSuggestedMapping[]
  rows: ImportRow[]
  issues: ImportIssue[]
  counts: ImportCounts
}

export interface ImportCommitRequest {
  jobId: string
  approvedMapping: Record<string, string>
}

export interface ImportCommitResult {
  jobId: string
  status: string
  imported: number
  skipped: number
  failed: number
  recordIds: string[]
  issues: ImportIssue[]
}

export interface TemplateMetadataPatch {
  kind: string
  developerName: string
  target: string | null
  yaml: string
}

export interface TemplateResponse {
  developerName: string
  label: string
  version: string
  description: string
  yaml: string
  metadataPatches: TemplateMetadataPatch[]
  installation: string
}

/* ------------------------------------------------------------------ */
/* Portal                                                              */
/* ------------------------------------------------------------------ */

export interface PortalInviteRequest {
  customerRecordId: string
  email: string
}

export interface PortalInviteResponse {
  id: string
  customerRecordId: string
  email: string
  status: string
  createdAt: string
  userId: string | null
}

export interface PortalProfile {
  userId: string
  customerRecordId: string
  email: string
}

export interface PortalInvoice {
  id: string
  number: string
  status: string
  customerName: string
  currency: string
  total: number
  amountPaid: number
  balance: number
  dueDate: string
}

export interface PortalCheckoutRequest {
  description?: string | null
}

export interface PortalCheckoutResponse {
  invoiceId: string
  provider: string
  checkoutId: string
  checkoutUrl: string
  amount: number
  currency: string
}

/* ------------------------------------------------------------------ */
/* Analytics                                                           */
/* ------------------------------------------------------------------ */

export interface DashboardMetric {
  name: string
  label: string
  value: number
  unit: string
  calculationRule: string
  link: string
}

export interface DashboardResponse {
  kind: string
  tenantId: string
  metrics: DashboardMetric[]
  generatedAt: string
}

export interface AskRequest {
  question: string
}

export interface AnalyticsLink {
  label: string
  href: string
}

export interface AnalyticsAnswer {
  question: string
  intent: string
  answer: string
  supported: boolean
  tenantId: string
  value: number | null
  metric: string | null
  links: AnalyticsLink[]
  inference: unknown
}

export interface SearchResultItem {
  objectName: string
  recordId: string
  title: string
  subtitle: string
  link: string
}

export interface CommandRequest {
  text: string
}

export interface CommandResponse {
  intent: string
  summary: string
  nextAction: string
  endpoint: string | null
  link: string | null
  requiresConfirmation: boolean
  executed: boolean
  tenantId: string
}
