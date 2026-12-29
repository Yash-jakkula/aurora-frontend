import { encodeKeyPath, encodeSegment, request } from './client'
import type {
  AccessExplanation,
  ActionResult,
  AnalyticsAnswer,
  ApiClientCreatedResponse,
  ApiClientResponse,
  ApprovalDecisionRequest,
  ApprovalResponse,
  AskRequest,
  AttachmentResponse,
  AttachFileRequest,
  AuditEvent,
  AuthResponse,
  BillingItem,
  BillingRun,
  BillingSourceDefinition,
  BillRequest,
  BillResponse,
  CheckoutResponse,
  CommandRequest,
  CommandResponse,
  ConnectionRequest,
  ConnectionResponse,
  ConnectionTestResponse,
  CreateApiClientRequest,
  CreateBillingRunRequest,
  CreateCheckoutRequest,
  CreateRetainerRunRequest,
  DashboardResponse,
  DocumentVersionResponse,
  ExpenseRequest,
  ExpenseResponse,
  FieldPermissionRequest,
  FinanceDashboard,
  GenerateInvoiceResult,
  ImportCommitRequest,
  ImportCommitResult,
  ImportPreview,
  ImportPreviewRequest,
  InvoiceRequest,
  InvoiceResponse,
  JsonObject,
  LoginRequest,
  MediaResponse,
  MemberResponse,
  MessageResponse,
  NotificationResponse,
  ObjectDefinition,
  OnboardUserRequest,
  PaymentCheckout,
  PaymentRequest,
  PaymentResponse,
  PlatformMe,
  PortalCheckoutRequest,
  PortalCheckoutResponse,
  PortalInviteRequest,
  PortalInviteResponse,
  PortalInvoice,
  PortalProfile,
  ProposalRequest,
  ProposalResponse,
  PublishDocumentResponse,
  QueryRequest,
  RecordEnvelope,
  RegisterRequest,
  ResetPasswordRequest,
  ReviewDecisionRequest,
  ReviewRequest,
  RoleResponse,
  SaveBillingSourceRequest,
  SaveDocumentRequest,
  SearchResultItem,
  SendInvoiceResponse,
  SetRolePermissionsRequest,
  SetRolePermissionsResponse,
  SharingDefaultsRequest,
  SharingGrantRequest,
  SharingRuleRequest,
  SiteRequest,
  SiteResponse,
  SnapshotResponse,
  StartWorkflowRequest,
  TemplateResponse,
  UserResponse,
  VendorRequest,
  VendorResponse,
  VerifyEmailRequest,
  WebhookDeliveryRequest,
  WebhookDeliveryResponse,
  WebhookEventResponse,
  WebhookSubscriptionCreatedResponse,
  WebhookSubscriptionRequest,
  WebhookSubscriptionResponse,
  WorkflowDefinition,
  WorkflowRunResponse,
} from './types'

/* ----------------------------- Auth ----------------------------- */

export const authApi = {
  login(body: LoginRequest) {
    return request<AuthResponse>('/auth/login', { method: 'POST', body, auth: false })
  },
  register(body: RegisterRequest) {
    return request<AuthResponse>('/auth/register', { method: 'POST', body, auth: false })
  },
  onboardUser(body: OnboardUserRequest) {
    return request<UserResponse>('/auth/onboard-user', { method: 'POST', body })
  },
  verifyEmail(body: VerifyEmailRequest) {
    return request<MessageResponse>('/auth/verify-email', { method: 'POST', body, auth: false })
  },
  resetPassword(body: ResetPasswordRequest) {
    return request<MessageResponse>('/auth/reset-password', { method: 'POST', body, auth: false })
  },
}

/* --------------------------- Platform --------------------------- */

export const platformApi = {
  me() {
    return request<PlatformMe>('/api/v1/platform/me')
  },
  members() {
    return request<MemberResponse[]>('/api/v1/platform/members')
  },
  roles() {
    return request<RoleResponse[]>('/api/v1/platform/roles')
  },
  setRolePermissions(role: string, body: SetRolePermissionsRequest) {
    return request<SetRolePermissionsResponse>(`/api/v1/platform/roles/${encodeSegment(role)}/permissions`, {
      method: 'PUT',
      body,
    })
  },
  setSharingDefaults(body: SharingDefaultsRequest) {
    return request<SharingDefaultsRequest>('/api/v1/platform/sharing/defaults', { method: 'PUT', body })
  },
  createSharingGrant(body: SharingGrantRequest) {
    return request<SharingGrantRequest>('/api/v1/platform/sharing/grants', { method: 'POST', body })
  },
  createSharingRule(body: SharingRuleRequest) {
    return request<SharingRuleRequest & { id: string }>('/api/v1/platform/sharing/rules', {
      method: 'POST',
      body,
    })
  },
  setFieldPermission(body: FieldPermissionRequest) {
    return request<FieldPermissionRequest>('/api/v1/platform/sharing/field-permissions', {
      method: 'POST',
      body,
    })
  },
  explainAccess(objectName: string, recordId: string) {
    return request<AccessExplanation>('/api/v1/platform/access/explain', {
      query: { objectName, recordId },
      method: 'POST',
    })
  },
  auditEvents(limit?: number) {
    return request<AuditEvent[]>('/api/v1/platform/audit-events', { query: { limit } })
  },
}

/* ---------------------------- Engine ----------------------------- */

export const engineApi = {
  objects() {
    return request<ObjectDefinition[]>('/api/v1/engine/objects')
  },
  object(name: string) {
    return request<ObjectDefinition>(`/api/v1/engine/objects/${encodeSegment(name)}`)
  },
  saveObjectDraft(name: string, body: ObjectDefinition) {
    return request<ObjectDefinition>(`/api/v1/engine/objects/${encodeSegment(name)}`, {
      method: 'PUT',
      body,
    })
  },
  records(objectName: string, params?: { sortBy?: string; descending?: boolean; skip?: number; take?: number }) {
    return request<RecordEnvelope[]>(`/api/v1/engine/records/${encodeSegment(objectName)}`, {
      query: params,
    })
  },
  queryRecords(objectName: string, body: QueryRequest) {
    return request<RecordEnvelope[]>(`/api/v1/engine/records/${encodeSegment(objectName)}/query`, {
      method: 'POST',
      body,
    })
  },
  createRecord(objectName: string, body: JsonObject) {
    return request<RecordEnvelope>(`/api/v1/engine/records/${encodeSegment(objectName)}`, {
      method: 'POST',
      body,
    })
  },
  record(objectName: string, id: string) {
    return request<RecordEnvelope>(
      `/api/v1/engine/records/${encodeSegment(objectName)}/${encodeSegment(id)}`,
    )
  },
  patchRecord(objectName: string, id: string, body: JsonObject) {
    return request<RecordEnvelope>(
      `/api/v1/engine/records/${encodeSegment(objectName)}/${encodeSegment(id)}`,
      { method: 'PATCH', body },
    )
  },
  deleteRecord(objectName: string, id: string) {
    return request<{ archived: boolean }>(
      `/api/v1/engine/records/${encodeSegment(objectName)}/${encodeSegment(id)}`,
      { method: 'DELETE' },
    )
  },
  runAction(objectName: string, id: string, action: string, body?: JsonObject) {
    return request<ActionResult>(
      `/api/v1/engine/records/${encodeSegment(objectName)}/${encodeSegment(id)}/actions/${encodeSegment(action)}`,
      { method: 'POST', body: body ?? {} },
    )
  },
  seed() {
    return request<{ published: number }>('/api/v1/engine/seed', { method: 'POST' })
  },
}

/* --------------------------- Workflows --------------------------- */

export const workflowsApi = {
  definitions() {
    return request<WorkflowDefinition[]>('/api/v1/workflows/definitions')
  },
  saveDefinition(body: WorkflowDefinition) {
    return request<WorkflowDefinition>('/api/v1/workflows/definitions', { method: 'POST', body })
  },
  startRun(body: StartWorkflowRequest) {
    return request<WorkflowRunResponse>('/api/v1/workflows/runs', { method: 'POST', body })
  },
  run(id: string) {
    return request<WorkflowRunResponse>(`/api/v1/workflows/runs/${encodeSegment(id)}`)
  },
  approvals(onlyMine?: boolean) {
    return request<ApprovalResponse[]>('/api/v1/workflows/approvals', { query: { onlyMine } })
  },
  decide(approvalId: string, body: ApprovalDecisionRequest) {
    return request<ApprovalResponse>(
      `/api/v1/workflows/approvals/${encodeSegment(approvalId)}/decision`,
      { method: 'POST', body },
    )
  },
}

/* --------------------------- Proposals --------------------------- */

export const proposalsApi = {
  list() {
    return request<ProposalResponse[]>('/api/v1/proposals')
  },
  create(body: ProposalRequest) {
    return request<ProposalResponse>('/api/v1/proposals', { method: 'POST', body })
  },
  review(id: string, body: ReviewRequest) {
    return request<ProposalResponse>(`/api/v1/proposals/${encodeSegment(id)}/review`, {
      method: 'POST',
      body,
    })
  },
  publish(id: string) {
    return request<ProposalResponse>(`/api/v1/proposals/${encodeSegment(id)}/publish`, {
      method: 'POST',
    })
  },
  snapshots() {
    return request<SnapshotResponse[]>('/api/v1/proposals/snapshots')
  },
  snapshot(id: string) {
    return request<JsonObject>(`/api/v1/proposals/snapshots/${encodeSegment(id)}`)
  },
  rollback(id: string) {
    return request<SnapshotResponse>(`/api/v1/proposals/snapshots/${encodeSegment(id)}/rollback`, {
      method: 'POST',
    })
  },
}

/* ---------------------------- Finance ---------------------------- */

export const financeApi = {
  invoices(status?: string) {
    return request<InvoiceResponse[]>('/api/v1/finance/invoices', { query: { status } })
  },
  createInvoice(body: InvoiceRequest) {
    return request<InvoiceResponse>('/api/v1/finance/invoices', { method: 'POST', body })
  },
  invoice(id: string) {
    return request<InvoiceResponse>(`/api/v1/finance/invoices/${encodeSegment(id)}`)
  },
  sendInvoice(id: string) {
    return request<SendInvoiceResponse>(`/api/v1/finance/invoices/${encodeSegment(id)}/send`, {
      method: 'POST',
    })
  },
  checkoutInvoice(id: string) {
    return request<PaymentCheckout>(`/api/v1/finance/invoices/${encodeSegment(id)}/checkout`, {
      method: 'POST',
    })
  },
  payments() {
    return request<PaymentResponse[]>('/api/v1/finance/payments')
  },
  createPayment(body: PaymentRequest) {
    return request<PaymentResponse>('/api/v1/finance/payments', { method: 'POST', body })
  },
  expenses() {
    return request<ExpenseResponse[]>('/api/v1/finance/expenses')
  },
  createExpense(body: ExpenseRequest) {
    return request<ExpenseResponse>('/api/v1/finance/expenses', { method: 'POST', body })
  },
  vendors() {
    return request<VendorResponse[]>('/api/v1/finance/vendors')
  },
  createVendor(body: VendorRequest) {
    return request<VendorResponse>('/api/v1/finance/vendors', { method: 'POST', body })
  },
  createBill(body: BillRequest) {
    return request<BillResponse>('/api/v1/finance/bills', { method: 'POST', body })
  },
  dashboard() {
    return request<FinanceDashboard>('/api/v1/finance/dashboard')
  },
  seedObjects() {
    return request<{ published: number }>('/api/v1/finance/objects/seed', { method: 'POST' })
  },
}

/* ---------------------------- Connect ---------------------------- */

export const connectApi = {
  connections() {
    return request<ConnectionResponse[]>('/api/v1/connect/connections')
  },
  createConnection(body: ConnectionRequest) {
    return request<ConnectionResponse>('/api/v1/connect/connections', { method: 'POST', body })
  },
  testConnection(id: string) {
    return request<ConnectionTestResponse>(
      `/api/v1/connect/connections/${encodeSegment(id)}/test`,
      { method: 'POST' },
    )
  },
  webhooks() {
    return request<WebhookSubscriptionResponse[]>('/api/v1/connect/webhooks')
  },
  createWebhook(body: WebhookSubscriptionRequest) {
    return request<WebhookSubscriptionCreatedResponse>('/api/v1/connect/webhooks', {
      method: 'POST',
      body,
    })
  },
  pauseWebhook(id: string) {
    return request<WebhookSubscriptionResponse>(
      `/api/v1/connect/webhooks/${encodeSegment(id)}/pause`,
      { method: 'POST' },
    )
  },
  resumeWebhook(id: string) {
    return request<WebhookSubscriptionResponse>(
      `/api/v1/connect/webhooks/${encodeSegment(id)}/resume`,
      { method: 'POST' },
    )
  },
  enqueueDelivery(id: string, body: WebhookDeliveryRequest) {
    return request<WebhookDeliveryResponse>(
      `/api/v1/connect/webhooks/${encodeSegment(id)}/deliveries`,
      { method: 'POST', body },
    )
  },
  deliveries() {
    return request<WebhookDeliveryResponse[]>('/api/v1/connect/webhooks/deliveries')
  },
  events() {
    return request<WebhookEventResponse[]>('/api/v1/connect/webhooks/events')
  },
  replayEvent(id: string) {
    return request<WebhookDeliveryResponse[]>(
      `/api/v1/connect/webhooks/events/${encodeSegment(id)}/replay`,
      { method: 'POST' },
    )
  },
  apiClients() {
    return request<ApiClientResponse[]>('/api/v1/connect/api-clients')
  },
  createApiClient(body: CreateApiClientRequest) {
    return request<ApiClientCreatedResponse>('/api/v1/connect/api-clients', { method: 'POST', body })
  },
  revokeApiClient(id: string) {
    return request<{ revoked: boolean }>(`/api/v1/connect/api-clients/${encodeSegment(id)}/revoke`, {
      method: 'POST',
    })
  },
  createCheckout(body: CreateCheckoutRequest) {
    return request<CheckoutResponse>('/api/v1/connect/payments/checkouts', { method: 'POST', body })
  },
  checkout(id: string) {
    return request<CheckoutResponse>(`/api/v1/connect/payments/checkouts/${encodeSegment(id)}`)
  },
}

/* -------------------------- Notifications ------------------------ */

export const notificationsApi = {
  list(unreadOnly?: boolean) {
    return request<NotificationResponse[]>('/api/v1/notifications', { query: { unreadOnly } })
  },
  markRead(messageId: string) {
    return request<NotificationResponse>(
      `/api/v1/notifications/${encodeSegment(messageId)}/read`,
      { method: 'POST' },
    )
  },
}

/* ----------------------------- Billing --------------------------- */

export const billingApi = {
  sources() {
    return request<BillingSourceDefinition[]>('/api/v1/billing/sources')
  },
  saveSource(body: SaveBillingSourceRequest) {
    return request<BillingSourceDefinition>('/api/v1/billing/sources', { method: 'POST', body })
  },
  createRun(body: CreateBillingRunRequest) {
    return request<BillingRun>('/api/v1/billing/runs', { method: 'POST', body })
  },
  runs() {
    return request<BillingRun[]>('/api/v1/billing/runs')
  },
  run(runId: string) {
    return request<BillingRun>(`/api/v1/billing/runs/${encodeSegment(runId)}`)
  },
  runItems(runId: string) {
    return request<BillingItem[]>(`/api/v1/billing/runs/${encodeSegment(runId)}/items`)
  },
  reviewRun(runId: string, body: ReviewDecisionRequest) {
    return request<BillingRun>(`/api/v1/billing/runs/${encodeSegment(runId)}/review`, {
      method: 'POST',
      body,
    })
  },
  generateInvoice(runId: string) {
    return request<GenerateInvoiceResult>(
      `/api/v1/billing/runs/${encodeSegment(runId)}/generate-invoice`,
      { method: 'POST' },
    )
  },
  createRetainerRun(body: CreateRetainerRunRequest) {
    return request<BillingRun>('/api/v1/billing/retainers', { method: 'POST', body })
  },
}

/* ---------------------- Content, sites, media -------------------- */

export const contentApi = {
  saveDocument(space: string, key: string, body: SaveDocumentRequest) {
    return request<DocumentVersionResponse>(
      `/api/v1/content/${encodeSegment(space)}/${encodeSegment(key)}`,
      { method: 'PUT', body },
    )
  },
  publishDocument(space: string, key: string, version?: number) {
    return request<PublishDocumentResponse>(
      `/api/v1/content/${encodeSegment(space)}/${encodeSegment(key)}/publish`,
      { method: 'POST', query: { version } },
    )
  },
  publishedDocument(space: string, key: string) {
    return request<string>(`/api/v1/content/${encodeSegment(space)}/${encodeSegment(key)}`, {
      responseType: 'text',
    })
  },
  versions(space: string, key: string) {
    return request<DocumentVersionResponse[]>(
      `/api/v1/content/${encodeSegment(space)}/${encodeSegment(key)}/versions`,
    )
  },
  contentFile(bucket: string, key: string) {
    return request<Blob>(
      `/api/v1/content/files/${encodeSegment(bucket)}/${encodeKeyPath(key)}`,
      { responseType: 'blob' },
    )
  },
  sites() {
    // The API serves published sites and public content anonymously on tenant hosts, but
    // also accepts a bearer token so the tenant can be resolved from the session claim
    // during local development and in-app previews.
    return request<SiteResponse[]>('/api/v1/sites')
  },
  createSite(body: SiteRequest) {
    return request<SiteResponse>('/api/v1/sites', { method: 'POST', body })
  },
  updateSite(developerName: string, body: SiteRequest) {
    return request<SiteResponse>(`/api/v1/sites/${encodeSegment(developerName)}`, {
      method: 'PUT',
      body,
    })
  },
  publishSite(developerName: string) {
    return request<SiteResponse>(`/api/v1/sites/${encodeSegment(developerName)}/publish`, {
      method: 'POST',
    })
  },
  media() {
    return request<MediaResponse[]>('/api/v1/media')
  },
  uploadMedia(file: File, isPrivate?: boolean) {
    const form = new FormData()
    form.append('file', file, file.name)
    return request<MediaResponse>('/api/v1/media', {
      method: 'POST',
      body: form,
      query: { isPrivate },
    })
  },
  mediaContent(id: string) {
    return request<Blob>(`/api/v1/media/${encodeSegment(id)}/content`, {
      responseType: 'blob',
    })
  },
  deleteMedia(id: string) {
    return request<{ deleted: boolean }>(`/api/v1/media/${encodeSegment(id)}`, { method: 'DELETE' })
  },
  createAttachment(body: AttachFileRequest) {
    return request<AttachmentResponse>('/api/v1/attachments', { method: 'POST', body })
  },
  attachments(recordObjectName: string, recordId: string) {
    return request<AttachmentResponse[]>(
      `/api/v1/attachments/records/${encodeSegment(recordObjectName)}/${encodeSegment(recordId)}`,
    )
  },
  attachmentContent(id: string) {
    return request<Blob>(`/api/v1/attachments/${encodeSegment(id)}/content`, { responseType: 'blob' })
  },
  deleteAttachment(id: string) {
    return request<{ deleted: boolean }>(`/api/v1/attachments/${encodeSegment(id)}`, {
      method: 'DELETE',
    })
  },
}

/* --------------------------- Import ------------------------------ */

export const importApi = {
  preview(body: ImportPreviewRequest) {
    return request<ImportPreview>('/api/v1/imports/preview', { method: 'POST', body })
  },
  commit(body: ImportCommitRequest) {
    return request<ImportCommitResult>('/api/v1/imports/commit', { method: 'POST', body })
  },
  templates() {
    return request<TemplateResponse[]>('/api/v1/templates')
  },
  template(developerName: string) {
    return request<TemplateResponse>(`/api/v1/templates/${encodeSegment(developerName)}`)
  },
  previewTemplate(developerName: string) {
    return request<TemplateResponse>(`/api/v1/templates/${encodeSegment(developerName)}/preview`)
  },
}

/* ----------------------------- Portal ---------------------------- */

export const portalApi = {
  createInvite(body: PortalInviteRequest) {
    return request<PortalInviteResponse>('/api/v1/portal/invites', { method: 'POST', body })
  },
  revokeInvite(id: string) {
    return request<void>(`/api/v1/portal/invites/${encodeSegment(id)}`, { method: 'DELETE' })
  },
  acceptInvite(id: string) {
    return request<PortalInviteResponse>(`/api/v1/portal/invites/${encodeSegment(id)}/accept`, {
      method: 'POST',
    })
  },
  me() {
    return request<PortalProfile>('/api/v1/portal/me')
  },
  invoices() {
    return request<PortalInvoice[]>('/api/v1/portal/invoices')
  },
  checkout(invoiceId: string, body?: PortalCheckoutRequest) {
    return request<PortalCheckoutResponse>(
      `/api/v1/portal/invoices/${encodeSegment(invoiceId)}/checkout`,
      { method: 'POST', body: body ?? {} },
    )
  },
}

/* ---------------------------- Analytics -------------------------- */

export const analyticsApi = {
  dashboard(kind: 'management' | 'finance' | 'sales' | string) {
    return request<DashboardResponse>(`/api/v1/dashboards/${encodeSegment(kind)}`)
  },
  ask(body: AskRequest) {
    return request<AnalyticsAnswer>('/api/v1/analytics/ask', { method: 'POST', body })
  },
  search(q: string) {
    return request<SearchResultItem[]>('/api/v1/search', { query: { q } })
  },
  command(body: CommandRequest) {
    return request<CommandResponse>('/api/v1/command', { method: 'POST', body })
  },
}
