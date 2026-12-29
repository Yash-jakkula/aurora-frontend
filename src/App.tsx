import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { AppShell, AccessDenied } from './components/layout/AppShell'
import { Spinner } from './components/ui'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { DashboardPage } from './pages/DashboardPage'
import { AssistantPage } from './pages/AssistantPage'
import { SearchPage } from './pages/SearchPage'
import { ObjectsPage } from './pages/engine/ObjectsPage'
import { RecordsPage } from './pages/engine/RecordsPage'
import { RecordDetailPage } from './pages/engine/RecordDetailPage'
import { WorkflowsPage } from './pages/workflows/WorkflowsPage'
import { ApprovalsPage } from './pages/workflows/ApprovalsPage'
import { WorkflowRunPage } from './pages/workflows/WorkflowRunPage'
import { ProposalsPage } from './pages/proposals/ProposalsPage'
import { TemplatesPage } from './pages/templates/TemplatesPage'
import { ImportPage } from './pages/import/ImportPage'
import { FinanceOverviewPage } from './pages/finance/FinanceOverviewPage'
import { InvoicesPage } from './pages/finance/InvoicesPage'
import { PaymentsPage } from './pages/finance/PaymentsPage'
import { ExpensesPage } from './pages/finance/ExpensesPage'
import { VendorsPage } from './pages/finance/VendorsPage'
import { BillingPage } from './pages/billing/BillingPage'
import { BillingRunPage } from './pages/billing/BillingRunPage'
import { DocumentsPage } from './pages/content/DocumentsPage'
import { SitesPage } from './pages/content/SitesPage'
import { MediaPage } from './pages/content/MediaPage'
import { PortalPage } from './pages/portal/PortalPage'
import { PortalInviteAcceptPage } from './pages/portal/PortalInviteAcceptPage'
import { ConnectionsPage } from './pages/connect/ConnectionsPage'
import { WebhooksPage } from './pages/connect/WebhooksPage'
import { ApiClientsPage } from './pages/connect/ApiClientsPage'
import { CheckoutsPage } from './pages/connect/CheckoutsPage'
import { TeamPage } from './pages/admin/TeamPage'
import { RolesPage } from './pages/admin/RolesPage'
import { SharingPage } from './pages/admin/SharingPage'
import { AuditPage } from './pages/admin/AuditPage'
import { NotificationsPage } from './pages/admin/NotificationsPage'

function FullPageSpinner() {
  return (
    <div className="app-loading">
      <Spinner label="Loading your workspace…" />
    </div>
  )
}

function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()
  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (auth.isLoadingIdentity) return <FullPageSpinner />
  return <Outlet />
}

function PublicOnly({ children }: { children: ReactNode }) {
  const auth = useAuth()
  if (auth.isAuthenticated) {
    if (auth.isLoadingIdentity) return <FullPageSpinner />
    return <Navigate to={auth.isPortalUser ? '/portal' : '/dashboard'} replace />
  }
  return <>{children}</>
}

function HomeRedirect() {
  const auth = useAuth()
  return <Navigate to={auth.isPortalUser ? '/portal' : '/dashboard'} replace />
}

function StaffOnly() {
  const auth = useAuth()
  if (auth.isPortalUser) return <Navigate to="/portal" replace />
  return <Outlet />
}

function Guard({ permission, children }: { permission?: string; children: ReactNode }) {
  const auth = useAuth()
  if (permission && !auth.can(permission)) return <AccessDenied />
  return <>{children}</>
}

function NotFoundPage() {
  const auth = useAuth()
  return (
    <div className="access-denied">
      <div className="access-denied-card">
        <p className="not-found-code">404</p>
        <h1>Page not found</h1>
        <p>The screen you requested does not exist or has moved.</p>
        <div className="modal-actions-row">
          <Link to={auth.isPortalUser ? '/portal' : '/dashboard'} className="btn btn-primary btn-md">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnly>
            <LoginPage />
          </PublicOnly>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnly>
            <RegisterPage />
          </PublicOnly>
        }
      />
      <Route
        path="/verify-email"
        element={
          <PublicOnly>
            <VerifyEmailPage />
          </PublicOnly>
        }
      />
      <Route
        path="/reset-password"
        element={
          <PublicOnly>
            <ResetPasswordPage />
          </PublicOnly>
        }
      />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomeRedirect />} />
          <Route path="/portal" element={<PortalPage />} />
          <Route path="/portal/invite/:inviteId" element={<PortalInviteAcceptPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />

          <Route element={<StaffOnly />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/objects" element={<ObjectsPage />} />
            <Route
              path="/records"
              element={
                <Guard permission="records.read">
                  <RecordsPage />
                </Guard>
              }
            />
            <Route
              path="/records/:objectName"
              element={
                <Guard permission="records.read">
                  <RecordsPage />
                </Guard>
              }
            />
            <Route
              path="/records/:objectName/:recordId"
              element={
                <Guard permission="records.read">
                  <RecordDetailPage />
                </Guard>
              }
            />

            <Route path="/workflows" element={<WorkflowsPage />} />
            <Route path="/workflows/runs/:runId" element={<WorkflowRunPage />} />
            <Route path="/approvals" element={<ApprovalsPage />} />
            <Route path="/proposals" element={<ProposalsPage />} />
            <Route path="/templates" element={<TemplatesPage />} />
            <Route
              path="/import"
              element={
                <Guard permission="records.create">
                  <ImportPage />
                </Guard>
              }
            />

            <Route
              path="/finance"
              element={
                <Guard permission="finance.dashboard">
                  <FinanceOverviewPage />
                </Guard>
              }
            />
            <Route
              path="/finance/invoices"
              element={
                <Guard permission="invoices.read">
                  <InvoicesPage />
                </Guard>
              }
            />
            <Route
              path="/finance/payments"
              element={
                <Guard permission="payments.read">
                  <PaymentsPage />
                </Guard>
              }
            />
            <Route
              path="/finance/expenses"
              element={
                <Guard permission="expenses.read">
                  <ExpensesPage />
                </Guard>
              }
            />
            <Route
              path="/finance/vendors"
              element={
                <Guard permission="records.read">
                  <VendorsPage />
                </Guard>
              }
            />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/billing/runs/:runId" element={<BillingRunPage />} />

            <Route path="/content" element={<DocumentsPage />} />
            <Route path="/sites" element={<SitesPage />} />
            <Route
              path="/media"
              element={
                <Guard permission="manage_content">
                  <MediaPage />
                </Guard>
              }
            />

            <Route
              path="/connect/connections"
              element={
                <Guard permission="connect.integrations.manage">
                  <ConnectionsPage />
                </Guard>
              }
            />
            <Route
              path="/connect/webhooks"
              element={
                <Guard permission="connect.integrations.manage">
                  <WebhooksPage />
                </Guard>
              }
            />
            <Route
              path="/connect/api-clients"
              element={
                <Guard permission="connect.integrations.manage">
                  <ApiClientsPage />
                </Guard>
              }
            />
            <Route
              path="/connect/checkouts"
              element={
                <Guard permission="connect.payments.manage">
                  <CheckoutsPage />
                </Guard>
              }
            />

            <Route path="/team" element={<TeamPage />} />
            <Route path="/roles" element={<RolesPage />} />
            <Route path="/sharing" element={<SharingPage />} />
            <Route path="/audit" element={<AuditPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
