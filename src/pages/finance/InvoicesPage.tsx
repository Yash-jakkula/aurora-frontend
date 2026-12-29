import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Eye, Link2, Plus, Receipt, RefreshCw, Send, Trash2 } from 'lucide-react'
import { financeApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { InvoiceResponse, PaymentCheckout } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Modal } from '../../components/Modal'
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
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { addDaysIso, formatDate, formatMoney, todayIso } from '../../lib/format'
import { FinanceNav } from './FinanceNav'

const STATUS_FILTERS = ['all', 'draft', 'sent', 'partial', 'paid', 'overdue'] as const

interface LineDraft {
  key: number
  description: string
  quantity: string
  unitPrice: string
}

let lineKey = 1
function blankLine(): LineDraft {
  return { key: lineKey++, description: '', quantity: '1', unitPrice: '' }
}

export function InvoicesPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [viewing, setViewing] = useState<InvoiceResponse | null>(null)
  const [checkout, setCheckout] = useState<PaymentCheckout | null>(null)
  const [paying, setPaying] = useState<InvoiceResponse | null>(null)

  const canCreate = auth.can('invoices.create')
  const canSend = auth.can('invoices.send')
  const canPay = auth.can('payments.create')

  const query = useQuery({
    queryKey: ['finance', 'invoices', status],
    queryFn: () => financeApi.invoices(status === 'all' ? undefined : status),
    retry: false,
  })

  const sendMutation = useMutation({
    mutationFn: (invoice: InvoiceResponse) => financeApi.sendInvoice(invoice.id),
    onSuccess: (result) => {
      toast.success('Invoice sent', `${result.number} was sent to the customer.`)
      queryClient.invalidateQueries({ queryKey: ['finance', 'invoices'] })
      queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
    },
    onError: (error) => toast.error('Could not send invoice', errorMessage(error)),
  })

  const checkoutMutation = useMutation({
    mutationFn: (invoice: InvoiceResponse) => financeApi.checkoutInvoice(invoice.id),
    onSuccess: (result) => {
      setCheckout(result)
      toast.success('Checkout created', `${result.provider} checkout ready for ${formatMoney(result.amount, result.currency)}.`)
    },
    onError: (error) => toast.error('Could not create checkout', errorMessage(error)),
  })

  const invoices = query.data ?? []
  const totals = useMemo(
    () => ({
      count: invoices.length,
      total: invoices.reduce((sum, invoice) => sum + invoice.total, 0),
      balance: invoices.reduce((sum, invoice) => sum + invoice.balance, 0),
    }),
    [invoices],
  )

  const detailQuery = useQuery({
    queryKey: ['finance', 'invoice', viewing?.id],
    queryFn: () => financeApi.invoice(viewing?.id ?? ''),
    enabled: Boolean(viewing),
  })
  const detail = detailQuery.data ?? viewing

  return (
    <div className="page-stack">
      <PageHeader
        title="Invoices"
        subtitle="Draft, send and collect invoices with server-calculated totals and balances."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            {canCreate ? (
              <Button icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                New invoice
              </Button>
            ) : null}
          </>
        }
      />
      <FinanceNav />

      <Card>
        <div className="toolbar-row">
          <div className="chip-row" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                className={`chip ${status === option ? 'chip-active' : ''}`}
                onClick={() => setStatus(option)}
              >
                {option === 'all' ? 'All' : option.charAt(0).toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
          <div className="muted small">
            {totals.count} invoice(s) · billed {formatMoney(totals.total)} · outstanding {formatMoney(totals.balance)}
          </div>
        </div>
      </Card>

      {query.isLoading ? <Spinner label="Loading invoices…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card padded={false}>
        {query.isSuccess && invoices.length === 0 ? (
          <EmptyState
            icon={<Receipt size={22} />}
            title="No invoices found"
            description={
              status === 'all'
                ? canCreate
                  ? 'Create your first invoice, or generate invoices from a billing run.'
                  : 'No invoices have been issued for this organisation yet.'
                : `No invoices currently have status “${status}”.`
            }
            action={
              status === 'all' && canCreate ? (
                <Button icon={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                  New invoice
                </Button>
              ) : status !== 'all' ? (
                <Button variant="outline" onClick={() => setStatus('all')}>
                  Show all statuses
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {invoices.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th className="align-right">Total</th>
                  <th className="align-right">Paid</th>
                  <th className="align-right">Balance</th>
                  <th>Due</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>
                      <button type="button" className="table-link" onClick={() => setViewing(invoice)}>
                        {invoice.number}
                      </button>
                    </td>
                    <td>{invoice.customerName}</td>
                    <td>
                      <StatusBadge status={invoice.status} />
                    </td>
                    <td className="align-right">{formatMoney(invoice.total, invoice.currency)}</td>
                    <td className="align-right">{formatMoney(invoice.amountPaid, invoice.currency)}</td>
                    <td className="align-right">{formatMoney(invoice.balance, invoice.currency)}</td>
                    <td>{formatDate(invoice.dueDate)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`View ${invoice.number}`}
                          title="View invoice"
                          onClick={() => setViewing(invoice)}
                        >
                          <Eye size={16} />
                        </button>
                        {canSend && ['draft', 'sent', 'partial', 'overdue'].includes(invoice.status) ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Send ${invoice.number}`}
                            title="Send invoice"
                            onClick={() => sendMutation.mutate(invoice)}
                            disabled={sendMutation.isPending}
                          >
                            <Send size={16} />
                          </button>
                        ) : null}
                        {invoice.balance > 0 ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Create checkout for ${invoice.number}`}
                            title="Create payment checkout"
                            onClick={() => checkoutMutation.mutate(invoice)}
                            disabled={checkoutMutation.isPending}
                          >
                            <Link2 size={16} />
                          </button>
                        ) : null}
                        {canPay && invoice.balance > 0 ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Record payment for ${invoice.number}`}
                            title="Record payment"
                            onClick={() => setPaying(invoice)}
                          >
                            <CreditCard size={16} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>

      <p className="muted small">
        Billing runs can generate draft invoices automatically. <Link to="/billing">Go to billing runs</Link>.
      </p>

      <InvoiceCreateModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          queryClient.invalidateQueries({ queryKey: ['finance', 'invoices'] })
          queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
          setCreateOpen(false)
        }}
      />

      <RecordPaymentModal
        invoice={paying}
        onClose={() => setPaying(null)}
        onRecorded={() => {
          queryClient.invalidateQueries({ queryKey: ['finance', 'invoices'] })
          queryClient.invalidateQueries({ queryKey: ['finance', 'payments'] })
          queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
          setPaying(null)
        }}
      />

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={detail ? `Invoice ${detail.number}` : 'Invoice'}
        description={detail ? detail.customerName : undefined}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setViewing(null)}>
              Close
            </Button>
            {detail && canSend && ['draft', 'sent', 'partial', 'overdue'].includes(detail.status) ? (
              <Button
                icon={<Send size={14} />}
                loading={sendMutation.isPending}
                onClick={() => sendMutation.mutate(detail)}
              >
                Send invoice
              </Button>
            ) : null}
            {detail && detail.balance > 0 ? (
              <Button
                variant="outline"
                icon={<Link2 size={14} />}
                loading={checkoutMutation.isPending}
                onClick={() => checkoutMutation.mutate(detail)}
              >
                Checkout link
              </Button>
            ) : null}
          </>
        }
      >
        {detailQuery.isLoading && !detail ? <Spinner label="Loading invoice…" /> : null}
        {detailQuery.isError ? <ErrorBanner error={detailQuery.error} /> : null}
        {detail ? (
          <dl className="detail-list">
            <KeyValue label="Status">
              <StatusBadge status={detail.status} />
            </KeyValue>
            <KeyValue label="Customer">{detail.customerName}</KeyValue>
            <KeyValue label="Total">{formatMoney(detail.total, detail.currency)}</KeyValue>
            <KeyValue label="Amount paid">{formatMoney(detail.amountPaid, detail.currency)}</KeyValue>
            <KeyValue label="Balance">{formatMoney(detail.balance, detail.currency)}</KeyValue>
            <KeyValue label="Due date">{formatDate(detail.dueDate)}</KeyValue>
            <KeyValue label="Invoice id">
              <InlineCode>{detail.id}</InlineCode>
            </KeyValue>
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(checkout)}
        onClose={() => setCheckout(null)}
        title="Hosted payment checkout"
        description="Share this provider checkout link with the customer. Amount and currency come from the invoice."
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
              <KeyValue label="Checkout id">
                <InlineCode>{checkout.checkoutId}</InlineCode>
              </KeyValue>
              <KeyValue label="Amount">{formatMoney(checkout.amount, checkout.currency)}</KeyValue>
              <KeyValue label="Checkout URL">
                <a href={checkout.checkoutUrl} target="_blank" rel="noreferrer" className="inline-link break-all">
                  {checkout.checkoutUrl}
                </a>
              </KeyValue>
            </dl>
            <CopyButton value={checkout.checkoutUrl} label="Copy checkout URL" />
            <p className="muted small">
              The MVP payment provider is a deterministic local stand-in; replacing it with a live provider requires
              no frontend changes.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function InvoiceCreateModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: () => void
}) {
  const toast = useToast()
  const [customerName, setCustomerName] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [issueDate, setIssueDate] = useState(todayIso())
  const [dueDate, setDueDate] = useState(addDaysIso(15))
  const [currency, setCurrency] = useState('INR')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([blankLine()])
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: () =>
      financeApi.createInvoice({
        customerName: customerName.trim(),
        customerId: customerId.trim() || null,
        issueDate,
        dueDate,
        currency: currency.trim().toUpperCase(),
        notes: notes.trim() || null,
        lines: lines.map((line) => ({
          description: line.description.trim(),
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
        })),
      }),
    onSuccess: (invoice) => {
      toast.success('Invoice created', `${invoice.number} for ${invoice.customerName} is a draft.`)
      setCustomerName('')
      setCustomerId('')
      setIssueDate(todayIso())
      setDueDate(addDaysIso(15))
      setCurrency('INR')
      setNotes('')
      setLines([blankLine()])
      setError(null)
      onCreated()
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!customerName.trim()) {
      setError('Customer name is required.')
      return
    }
    if (!issueDate || !dueDate) {
      setError('Issue date and due date are required.')
      return
    }
    if (!currency.trim()) {
      setError('Currency is required.')
      return
    }
    if (lines.length === 0) {
      setError('Add at least one invoice line.')
      return
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!line.description.trim()) {
        setError(`Line ${i + 1}: description is required.`)
        return
      }
      if (!Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0) {
        setError(`Line ${i + 1}: quantity must be a positive number.`)
        return
      }
      if (!Number.isFinite(Number(line.unitPrice)) || Number(line.unitPrice) < 0) {
        setError(`Line ${i + 1}: unit price must be zero or more.`)
        return
      }
    }
    setError(null)
    mutation.mutate()
  }

  const total = lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0,
  )

  const updateLine = (key: number, patch: Partial<LineDraft>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New invoice"
      description="Creates a draft invoice with a generated number. Totals are recalculated by the server."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="invoice-create-form" loading={mutation.isPending}>
            Create draft invoice
          </Button>
        </>
      }
    >
      <form id="invoice-create-form" className="form-stack" onSubmit={submit} noValidate>
        {error ? <p className="field-error">{error}</p> : null}
        <div className="form-grid-2">
          <Field label="Customer name" htmlFor="inv-customer" required>
            <TextInput
              id="inv-customer"
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              placeholder="Acme Industries"
            />
          </Field>
          <Field label="Customer record id" htmlFor="inv-customer-id" hint="Optional link to an engine customer record.">
            <TextInput
              id="inv-customer-id"
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              placeholder="UUID (optional)"
            />
          </Field>
          <Field label="Issue date" htmlFor="inv-issue" required>
            <TextInput id="inv-issue" type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} />
          </Field>
          <Field label="Due date" htmlFor="inv-due" required>
            <TextInput id="inv-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
          <Field label="Currency" htmlFor="inv-currency" required>
            <SelectInput id="inv-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="Notes" htmlFor="inv-notes">
            <TextInput
              id="inv-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional payment terms or reference"
            />
          </Field>
        </div>

        <div>
          <div className="section-title-row">
            <h3 className="section-title">Lines</h3>
            <Button
              variant="outline"
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => setLines((current) => [...current, blankLine()])}
            >
              Add line
            </Button>
          </div>
          <div className="line-draft-list">
            {lines.map((line, index) => {
              const lineAmount = (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0)
              return (
                <div key={line.key} className="line-draft-row">
                  <TextInput
                    aria-label={`Line ${index + 1} description`}
                    placeholder="Description"
                    value={line.description}
                    onChange={(event) => updateLine(line.key, { description: event.target.value })}
                  />
                  <TextInput
                    aria-label={`Line ${index + 1} quantity`}
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Qty"
                    value={line.quantity}
                    onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                  />
                  <TextInput
                    aria-label={`Line ${index + 1} unit price`}
                    type="number"
                    step="any"
                    min="0"
                    placeholder="Unit price"
                    value={line.unitPrice}
                    onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })}
                  />
                  <span className="line-amount">{formatMoney(lineAmount, currency)}</span>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    aria-label={`Remove line ${index + 1}`}
                    onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}
                    disabled={lines.length <= 1}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )
            })}
          </div>
          <div className="line-total-row">
            <span className="muted">Estimated total</span>
            <strong>{formatMoney(total, currency)}</strong>
          </div>
        </div>
      </form>
    </Modal>
  )
}

function RecordPaymentModal({
  invoice,
  onClose,
  onRecorded,
}: {
  invoice: InvoiceResponse | null
  onClose: () => void
  onRecorded: () => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank-transfer')
  const [providerPaymentId, setProviderPaymentId] = useState('')
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: () => {
      if (!invoice) throw new Error('No invoice selected.')
      return financeApi.createPayment({
        invoiceId: invoice.id,
        amount: Number(amount),
        method: method.trim(),
        providerPaymentId: method === 'razorpay' ? providerPaymentId.trim() || null : null,
      })
    },
    onSuccess: (payment) => {
      toast.success('Payment recorded', `${formatMoney(payment.amount, invoice?.currency ?? 'INR')} applied to ${invoice?.number}.`)
      setAmount('')
      setProviderPaymentId('')
      setError(null)
      onRecorded()
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!invoice) return
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter a positive payment amount.')
      return
    }
    if (value > invoice.balance + 0.0001) {
      setError(`Amount exceeds the outstanding balance of ${formatMoney(invoice.balance, invoice.currency)}.`)
      return
    }
    if (!method.trim()) {
      setError('Payment method is required.')
      return
    }
    setError(null)
    mutation.mutate()
  }

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={invoice ? `Record payment for ${invoice.number}` : 'Record payment'}
      description={
        invoice
          ? `${invoice.customerName} · balance ${formatMoney(invoice.balance, invoice.currency)}`
          : undefined
      }
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="payment-record-form" loading={mutation.isPending}>
            Record payment
          </Button>
        </>
      }
    >
      <form id="payment-record-form" className="form-stack" onSubmit={submit} noValidate>
        {error ? <p className="field-error">{error}</p> : null}
        <Field label="Amount" htmlFor="pay-amount" required>
          <TextInput
            id="pay-amount"
            type="number"
            step="any"
            min="0"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder={invoice ? String(invoice.balance) : '0'}
          />
        </Field>
        <Field label="Method" htmlFor="pay-method" required hint="For example bank-transfer, cash, razorpay.">
          <SelectInput id="pay-method" value={method} onChange={(event) => setMethod(event.target.value)}>
            <option value="bank-transfer">Bank transfer</option>
            <option value="cash">Cash</option>
            <option value="cheque">Cheque</option>
            <option value="razorpay">Razorpay</option>
          </SelectInput>
        </Field>
        {method === 'razorpay' ? (
          <Field
            label="Provider payment id"
            htmlFor="pay-provider-id"
            hint="The provider status is verified server-side; pending or failed payments are rejected."
          >
            <TextInput
              id="pay-provider-id"
              value={providerPaymentId}
              onChange={(event) => setProviderPaymentId(event.target.value)}
              placeholder="pay_..."
            />
          </Field>
        ) : null}
        <div className="notice notice-info">
          <div className="notice-body">
            <Badge tone="info">Status rule</Badge> The response status reflects the resulting invoice status
            (partial or paid). The stored payment row is recorded.
          </div>
        </div>
      </form>
    </Modal>
  )
}
