import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Plus, RefreshCw } from 'lucide-react'
import { financeApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Modal } from '../../components/Modal'
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { formatDateTime, formatMoney } from '../../lib/format'
import { FinanceNav } from './FinanceNav'

export function PaymentsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [invoiceId, setInvoiceId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bank-transfer')
  const [providerPaymentId, setProviderPaymentId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const canCreate = auth.can('payments.create')
  const canReadInvoices = auth.can('invoices.read')

  const query = useQuery({
    queryKey: ['finance', 'payments'],
    queryFn: () => financeApi.payments(),
    retry: false,
  })
  const invoicesQuery = useQuery({
    queryKey: ['finance', 'invoices', 'all'],
    queryFn: () => financeApi.invoices(),
    enabled: canReadInvoices,
    retry: false,
  })

  const mutation = useMutation({
    mutationFn: () =>
      financeApi.createPayment({
        invoiceId: invoiceId.trim(),
        amount: Number(amount),
        method: method.trim(),
        providerPaymentId: method === 'razorpay' ? providerPaymentId.trim() || null : null,
      }),
    onSuccess: (payment) => {
      toast.success('Payment recorded', `${formatMoney(payment.amount)} applied; invoice status: ${payment.status}.`)
      queryClient.invalidateQueries({ queryKey: ['finance', 'payments'] })
      queryClient.invalidateQueries({ queryKey: ['finance', 'invoices'] })
      queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
      setOpen(false)
      setInvoiceId('')
      setAmount('')
      setMethod('bank-transfer')
      setProviderPaymentId('')
      setError(null)
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const payments = query.data ?? []
  const openInvoices = (invoicesQuery.data ?? []).filter((invoice) => invoice.balance > 0)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!invoiceId.trim()) {
      setError('Select or enter an invoice id.')
      return
    }
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Enter a positive amount.')
      return
    }
    if (!method.trim()) {
      setError('Method is required.')
      return
    }
    setError(null)
    mutation.mutate()
  }

  const selectedInvoice = openInvoices.find((invoice) => invoice.id === invoiceId)

  return (
    <div className="page-stack">
      <PageHeader
        title="Payments"
        subtitle="Cash application against invoices. Recording a payment updates the invoice balance and status."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            {canCreate ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  setInvoiceId('')
                  setAmount('')
                  setMethod('bank-transfer')
                  setProviderPaymentId('')
                  setError(null)
                  setOpen(true)
                }}
              >
                Record payment
              </Button>
            ) : null}
          </>
        }
      />
      <FinanceNav />

      {query.isLoading ? <Spinner label="Loading payments…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card padded={false}>
        {query.isSuccess && payments.length === 0 ? (
          <EmptyState
            icon={<CreditCard size={22} />}
            title="No payments recorded"
            description="Record an offline payment or apply a provider payment against an invoice."
            action={
              canCreate ? (
                <Button icon={<Plus size={15} />} onClick={() => setOpen(true)}>
                  Record payment
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {payments.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th className="align-right">Amount</th>
                  <th>Provider payment</th>
                  <th>Received</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <InlineCode>{payment.invoiceId}</InlineCode>
                    </td>
                    <td>{payment.method}</td>
                    <td>
                      <StatusBadge status={payment.status} />
                    </td>
                    <td className="align-right">{formatMoney(payment.amount)}</td>
                    <td>{payment.providerPaymentId ?? '—'}</td>
                    <td>{formatDateTime(payment.receivedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record payment"
        description="The invoice is updated to partial or paid. The returned status reflects the invoice status."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="payment-form" loading={mutation.isPending}>
              Record payment
            </Button>
          </>
        }
      >
        <form id="payment-form" className="form-stack" onSubmit={submit} noValidate>
          {error ? <p className="field-error">{error}</p> : null}
          <Field label="Invoice" htmlFor="payment-invoice" required>
            {canReadInvoices && openInvoices.length > 0 ? (
              <SelectInput
                id="payment-invoice"
                value={invoiceId}
                onChange={(event) => {
                  setInvoiceId(event.target.value)
                  const match = openInvoices.find((invoice) => invoice.id === event.target.value)
                  if (match) setAmount(String(match.balance))
                }}
              >
                <option value="">Select an invoice with a balance…</option>
                {openInvoices.map((invoice) => (
                  <option key={invoice.id} value={invoice.id}>
                    {invoice.number} · {invoice.customerName} · balance {formatMoney(invoice.balance, invoice.currency)}
                  </option>
                ))}
              </SelectInput>
            ) : (
              <TextInput
                id="payment-invoice"
                value={invoiceId}
                onChange={(event) => setInvoiceId(event.target.value)}
                placeholder="Invoice UUID"
              />
            )}
          </Field>
          {selectedInvoice ? (
            <p className="muted small">
              {selectedInvoice.customerName} · balance {formatMoney(selectedInvoice.balance, selectedInvoice.currency)}
            </p>
          ) : null}
          <Field label="Amount" htmlFor="payment-amount" required>
            <TextInput
              id="payment-amount"
              type="number"
              step="any"
              min="0"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          <Field label="Method" htmlFor="payment-method" required>
            <SelectInput id="payment-method" value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="bank-transfer">Bank transfer</option>
              <option value="cash">Cash</option>
              <option value="cheque">Cheque</option>
              <option value="razorpay">Razorpay</option>
            </SelectInput>
          </Field>
          {method === 'razorpay' ? (
            <Field
              label="Provider payment id"
              htmlFor="payment-provider"
              hint="Required for Razorpay verification; pending or failed provider payments are rejected."
            >
              <TextInput
                id="payment-provider"
                value={providerPaymentId}
                onChange={(event) => setProviderPaymentId(event.target.value)}
                placeholder="pay_..."
              />
            </Field>
          ) : null}
        </form>
      </Modal>
    </div>
  )
}
