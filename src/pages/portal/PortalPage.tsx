import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Link2, MailPlus, Receipt, RefreshCw, Send, Trash2, UserRound } from 'lucide-react'
import { engineApi, portalApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { PortalCheckoutResponse, PortalInviteRequest, PortalInviteResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog, Modal } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  KeyValue,
  Notice,
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { readLocal, scopedKey, writeLocal } from '../../lib/storage'

function PortalHome() {
  const toast = useToast()
  const [checkout, setCheckout] = useState<PortalCheckoutResponse | null>(null)
  const [payingInvoice, setPayingInvoice] = useState<string | null>(null)

  const meQuery = useQuery({
    queryKey: ['portal', 'me'],
    queryFn: () => portalApi.me(),
    retry: false,
  })
  const invoicesQuery = useQuery({
    queryKey: ['portal', 'invoices'],
    queryFn: () => portalApi.invoices(),
    retry: false,
  })

  const checkoutMutation = useMutation({
    mutationFn: (invoiceId: string) => {
      setPayingInvoice(invoiceId)
      return portalApi.checkout(invoiceId)
    },
    onSuccess: (result) => {
      setCheckout(result)
      toast.success('Checkout started', `${result.provider} checkout for ${formatMoney(result.amount, result.currency)}.`)
    },
    onError: (error) => toast.error('Could not start checkout', errorMessage(error)),
    onSettled: () => setPayingInvoice(null),
  })

  const invoices = invoicesQuery.data ?? []
  const outstanding = invoices.reduce((sum, invoice) => sum + invoice.balance, 0)

  return (
    <div className="page-stack">
      <PageHeader
        title="Customer portal"
        subtitle="View your invoices and pay outstanding balances securely."
        actions={
          <Button
            variant="outline"
            icon={<RefreshCw size={15} />}
            onClick={() => {
              meQuery.refetch()
              invoicesQuery.refetch()
            }}
          >
            Refresh
          </Button>
        }
      />

      {meQuery.isLoading ? <Spinner label="Loading portal profile…" /> : null}
      {meQuery.isError ? <ErrorBanner error={meQuery.error} onRetry={() => meQuery.refetch()} /> : null}
      {meQuery.data ? (
        <Card title="Your profile" subtitle="Portal access is scoped to your customer account only.">
          <dl className="detail-list detail-list-grid">
            <KeyValue label="Email">{meQuery.data.email}</KeyValue>
            <KeyValue label="Customer record">
              <InlineCode>{meQuery.data.customerRecordId}</InlineCode>
            </KeyValue>
            <KeyValue label="User id">
              <InlineCode>{meQuery.data.userId}</InlineCode>
            </KeyValue>
          </dl>
        </Card>
      ) : null}

      {invoicesQuery.isLoading ? <Spinner label="Loading your invoices…" /> : null}
      {invoicesQuery.isError ? (
        <ErrorBanner error={invoicesQuery.error} onRetry={() => invoicesQuery.refetch()} />
      ) : null}

      {invoicesQuery.isSuccess && invoices.length > 0 ? (
        <div className="stat-strip">
          <div className="stat-pill">
            <span className="muted small">Invoices</span>
            <strong>{invoices.length}</strong>
          </div>
          <div className="stat-pill">
            <span className="muted small">Outstanding balance</span>
            <strong>{formatMoney(outstanding)}</strong>
          </div>
        </div>
      ) : null}

      <Card title="Your invoices" subtitle="Only invoices belonging to your customer account are shown." padded={false}>
        {invoicesQuery.isSuccess && invoices.length === 0 ? (
          <EmptyState
            icon={<Receipt size={22} />}
            title="No invoices yet"
            description="Invoices issued to your customer account will appear here."
          />
        ) : null}
        {invoices.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Status</th>
                  <th className="align-right">Total</th>
                  <th className="align-right">Paid</th>
                  <th className="align-right">Balance</th>
                  <th>Due date</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <strong>{invoice.number}</strong>
                    </td>
                    <td>
                      <StatusBadge status={invoice.status} />
                    </td>
                    <td className="align-right">{formatMoney(invoice.total, invoice.currency)}</td>
                    <td className="align-right">{formatMoney(invoice.amountPaid, invoice.currency)}</td>
                    <td className="align-right">{formatMoney(invoice.balance, invoice.currency)}</td>
                    <td>{formatDate(invoice.dueDate)}</td>
                    <td>
                      <div className="row-actions">
                        {invoice.balance > 0 ? (
                          <Button
                            size="sm"
                            icon={<CreditCard size={14} />}
                            loading={checkoutMutation.isPending && payingInvoice === invoice.id}
                            onClick={() => checkoutMutation.mutate(invoice.id)}
                          >
                            Pay {formatMoney(invoice.balance, invoice.currency)}
                          </Button>
                        ) : (
                          <Badge tone="success">Settled</Badge>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>

      <Modal
        open={Boolean(checkout)}
        onClose={() => setCheckout(null)}
        title="Payment checkout"
        description="Complete payment through the hosted checkout. Amount and currency are fixed by the invoice."
        size="md"
        footer={
          <Button variant="outline" onClick={() => setCheckout(null)}>
            Close
          </Button>
        }
      >
        {checkout ? (
          <div className="form-stack">
            <dl className="detail-list">
              <KeyValue label="Provider">{checkout.provider}</KeyValue>
              <KeyValue label="Amount">{formatMoney(checkout.amount, checkout.currency)}</KeyValue>
              <KeyValue label="Checkout id">
                <InlineCode>{checkout.checkoutId}</InlineCode>
              </KeyValue>
              <KeyValue label="Checkout URL">
                <a href={checkout.checkoutUrl} target="_blank" rel="noreferrer" className="inline-link break-all">
                  {checkout.checkoutUrl}
                </a>
              </KeyValue>
            </dl>
            <CopyButton value={checkout.checkoutUrl} label="Copy checkout URL" />
            <p className="muted small">
              This deployment uses a deterministic local payment provider stand-in. In production this URL opens the
              live provider&apos;s hosted checkout.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function StaffPortalInvites() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canInvite = auth.can('portal.invite')
  const invitesKey = scopedKey(auth.tenantId, 'portal.invites')

  const [invites, setInvites] = useState<PortalInviteResponse[]>(() => readLocal(invitesKey, []))
  useEffect(() => {
    setInvites(readLocal(invitesKey, []))
  }, [invitesKey])

  const [customerRecordId, setCustomerRecordId] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [revoking, setRevoking] = useState<PortalInviteResponse | null>(null)
  const [acceptedLink, setAcceptedLink] = useState<PortalInviteResponse | null>(null)

  const customersQuery = useQuery({
    queryKey: ['records', 'customer', 'portal-select'],
    queryFn: () =>
      engineApi.records('customer', {
        take: 100,
      }),
    enabled: canInvite && auth.can('records.read'),
    retry: false,
  })

  const createMutation = useMutation({
    mutationFn: (body: PortalInviteRequest) => portalApi.createInvite(body),
    onSuccess: (invite) => {
      toast.success('Portal invite created', `${invite.email} was invited for customer ${invite.customerRecordId}.`)
      const next = [invite, ...readLocal<PortalInviteResponse[]>(invitesKey, []).filter((item) => item.id !== invite.id)]
      writeLocal(invitesKey, next)
      setInvites(next)
      setEmail('')
      setError(null)
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const revokeMutation = useMutation({
    mutationFn: (id: string) => portalApi.revokeInvite(id),
    onSuccess: (_data, id) => {
      toast.success('Portal invite revoked', 'The invitation and any contact mapping created from it are removed.')
      setInvites((current) => {
        const next = current.filter((item) => item.id !== id)
        writeLocal(invitesKey, next)
        return next
      })
      setRevoking(null)
      queryClient.invalidateQueries({ queryKey: ['platform', 'members'] })
    },
    onError: (err) => {
      toast.error('Could not revoke invite', errorMessage(err))
      setRevoking(null)
      setError(errorMessage(err))
    },
  })

  const customers = useMemo(() => customersQuery.data ?? [], [customersQuery.data])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!customerRecordId.trim()) {
      setError('Customer record id is required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid customer contact email.')
      return
    }
    setError(null)
    createMutation.mutate({ customerRecordId: customerRecordId.trim(), email: email.trim() })
  }

  if (!canInvite) {
    return (
      <div className="page-stack">
        <PageHeader title="Customer portal" subtitle="Invite customer contacts to the self-service portal." />
        <EmptyState
          icon={<UserRound size={24} />}
          title="Portal invitations require portal.invite"
          description="Ask an Owner or Admin if you need to invite customer contacts to the portal."
        />
      </div>
    )
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Customer portal"
        subtitle="Invite a customer contact to see only their customer's invoices and pay outstanding balances."
      />

      <Notice tone="info" title="How invitation acceptance works in this MVP">
        Create an invitation for a customer record and email. The invited person signs in (or is onboarded as a{' '}
        <InlineCode>PortalUser</InlineCode>) and opens the invite acceptance link to activate their contact mapping.
        Until accepted, the invite is pending.
      </Notice>

      <div className="two-col">
        <Card title="Create invitation" subtitle="The invitation is scoped to one customer record.">
          <form className="form-stack" onSubmit={submit} noValidate>
            {error ? <p className="field-error">{error}</p> : null}
            <Field label="Customer record" htmlFor="portal-customer" required>
              {customers.length > 0 ? (
                <SelectInput
                  id="portal-customer"
                  value={customerRecordId}
                  onChange={(event) => setCustomerRecordId(event.target.value)}
                >
                  <option value="">Select a customer…</option>
                  {customers.map((record) => {
                    const name =
                      (typeof record.data.name === 'string' && record.data.name) ||
                      (typeof record.data.title === 'string' && record.data.title) ||
                      record.id
                    return (
                      <option key={record.id} value={record.id}>
                        {name} ({record.id.slice(0, 8)}…)
                      </option>
                    )
                  })}
                </SelectInput>
              ) : (
                <TextInput
                  id="portal-customer"
                  value={customerRecordId}
                  onChange={(event) => setCustomerRecordId(event.target.value)}
                  placeholder="Customer record UUID"
                />
              )}
            </Field>
            {customersQuery.isError ? (
              <p className="muted small">
                Customer records could not be loaded ({errorMessage(customersQuery.error)}); paste the record id instead.
              </p>
            ) : null}
            <Field label="Contact email" htmlFor="portal-email" required>
              <TextInput
                id="portal-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="contact@customer.test"
              />
            </Field>
            <Button type="submit" loading={createMutation.isPending} icon={<MailPlus size={15} />}>
              Create invitation
            </Button>
          </form>
        </Card>

        <Card title="Portal users" subtitle="How customer contacts sign in">
          <ul className="bullet-list">
            <li>
              Staff with <InlineCode>platform.roles.manage</InlineCode> can onboard a user with the{' '}
              <InlineCode>PortalUser</InlineCode> role from the Team screen.
            </li>
            <li>The portal user signs in and opens their invite acceptance link.</li>
            <li>
              Portal access is gated by an active contact mapping to one customer record; other customers&apos;
              invoices are never enumerated.
            </li>
          </ul>
          <div className="row-gap pad-top">
            <Link to="/team" className="btn btn-outline btn-md">
              Open team
            </Link>
          </div>
        </Card>
      </div>

      <Card
        title="Invitations created in this browser"
        subtitle="The API exposes create, revoke and accept; invitations you create here are tracked locally."
        padded={false}
      >
        {invites.length === 0 ? (
          <EmptyState
            icon={<Send size={22} />}
            title="No invitations recorded here"
            description="Create an invitation above to get an invite id and acceptance link."
          />
        ) : (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invite</th>
                  <th>Customer record</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((invite) => (
                  <tr key={invite.id}>
                    <td>
                      <strong>{invite.email}</strong>
                      <div className="muted small">
                        <InlineCode>{invite.id}</InlineCode>
                      </div>
                    </td>
                    <td>
                      <InlineCode>{invite.customerRecordId}</InlineCode>
                    </td>
                    <td>
                      <Badge tone={invite.status === 'accepted' ? 'success' : invite.status === 'revoked' ? 'danger' : 'warning'}>
                        {invite.status}
                      </Badge>
                    </td>
                    <td>{formatDateTime(invite.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Link2 size={13} />}
                          onClick={() => setAcceptedLink(invite)}
                        >
                          Link
                        </Button>
                        {invite.status !== 'revoked' && invite.status !== 'accepted' ? (
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            aria-label={`Revoke invite for ${invite.email}`}
                            title="Revoke invitation"
                            onClick={() => setRevoking(invite)}
                          >
                            <Trash2 size={16} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={Boolean(acceptedLink)}
        onClose={() => setAcceptedLink(null)}
        title="Invitation acceptance link"
        description="Send this link to the invited contact after they sign in (or onboard as a PortalUser)."
        size="md"
        footer={
          <Button variant="outline" onClick={() => setAcceptedLink(null)}>
            Close
          </Button>
        }
      >
        {acceptedLink ? (
          <div className="form-stack">
            <Field label="Invite acceptance URL" htmlFor="invite-link">
              <TextInput
                id="invite-link"
                readOnly
                value={`${window.location.origin}/portal/invite/${acceptedLink.id}`}
                onFocus={(event) => event.target.select()}
              />
            </Field>
            <div className="row-gap">
              <CopyButton value={`${window.location.origin}/portal/invite/${acceptedLink.id}`} label="Copy link" />
              <Link to={`/portal/invite/${acceptedLink.id}`} className="btn btn-outline btn-sm" onClick={() => setAcceptedLink(null)}>
                Open acceptance page
              </Link>
            </div>
            <p className="muted small">
              Invitation status: <strong>{acceptedLink.status}</strong>. Accepting requires a signed-in account; the
              invite id is <InlineCode>{acceptedLink.id}</InlineCode>.
            </p>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(revoking)}
        title="Revoke portal invitation?"
        message={
          revoking
            ? `The invitation for ${revoking.email} and any contact mapping created from it will be revoked.`
            : ''
        }
        confirmLabel="Revoke invitation"
        busy={revokeMutation.isPending}
        onCancel={() => setRevoking(null)}
        onConfirm={() => {
          if (revoking) revokeMutation.mutate(revoking.id)
        }}
      />
    </div>
  )
}

export function PortalPage() {
  const { isPortalUser, isLoadingIdentity } = useAuth()
  if (isLoadingIdentity) return <Spinner label="Loading portal…" />
  return isPortalUser ? <PortalHome /> : <StaffPortalInvites />
}
