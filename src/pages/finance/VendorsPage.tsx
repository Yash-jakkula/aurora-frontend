import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Plus, RefreshCw } from 'lucide-react'
import { financeApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { BillResponse } from '../../api/types'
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
import { addDaysIso, formatDate, formatMoney, todayIso } from '../../lib/format'
import { FinanceNav } from './FinanceNav'

export function VendorsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canCreateVendor = auth.can('vendors.create')
  const canCreateBill = auth.can('bills.create')

  const [vendorOpen, setVendorOpen] = useState(false)
  const [vendorName, setVendorName] = useState('')
  const [vendorEmail, setVendorEmail] = useState('')
  const [vendorGstin, setVendorGstin] = useState('')
  const [vendorError, setVendorError] = useState<string | null>(null)

  const [billOpen, setBillOpen] = useState(false)
  const [billVendorId, setBillVendorId] = useState('')
  const [billNumber, setBillNumber] = useState('')
  const [billDueDate, setBillDueDate] = useState(addDaysIso(30))
  const [billAmount, setBillAmount] = useState('')
  const [billCurrency, setBillCurrency] = useState('INR')
  const [billError, setBillError] = useState<string | null>(null)
  const [createdBills, setCreatedBills] = useState<BillResponse[]>([])

  const query = useQuery({
    queryKey: ['finance', 'vendors'],
    queryFn: () => financeApi.vendors(),
    retry: false,
  })

  const vendorMutation = useMutation({
    mutationFn: () =>
      financeApi.createVendor({
        name: vendorName.trim(),
        email: vendorEmail.trim() || null,
        gstin: vendorGstin.trim() || null,
      }),
    onSuccess: (vendor) => {
      toast.success('Vendor created', vendor.name)
      queryClient.invalidateQueries({ queryKey: ['finance', 'vendors'] })
      setVendorOpen(false)
      setVendorName('')
      setVendorEmail('')
      setVendorGstin('')
      setVendorError(null)
    },
    onError: (err) => setVendorError(errorMessage(err)),
  })

  const billMutation = useMutation({
    mutationFn: () =>
      financeApi.createBill({
        vendorId: billVendorId,
        number: billNumber.trim(),
        dueDate: billDueDate,
        amount: Number(billAmount),
        currency: billCurrency,
      }),
    onSuccess: (bill) => {
      toast.success('Vendor bill created', `${bill.number} is open for ${formatMoney(bill.amount, bill.currency)}.`)
      setCreatedBills((current) => [bill, ...current])
      queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
      setBillOpen(false)
      setBillNumber('')
      setBillAmount('')
      setBillDueDate(addDaysIso(30))
      setBillError(null)
    },
    onError: (err) => setBillError(errorMessage(err)),
  })

  const submitVendor = (event: FormEvent) => {
    event.preventDefault()
    if (!vendorName.trim()) {
      setVendorError('Vendor name is required.')
      return
    }
    setVendorError(null)
    vendorMutation.mutate()
  }

  const submitBill = (event: FormEvent) => {
    event.preventDefault()
    if (!billVendorId) {
      setBillError('Choose a vendor.')
      return
    }
    if (!billNumber.trim()) {
      setBillError('Bill number is required.')
      return
    }
    if (!billDueDate) {
      setBillError('Due date is required.')
      return
    }
    const amount = Number(billAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setBillError('Amount must be a positive number.')
      return
    }
    setBillError(null)
    billMutation.mutate()
  }

  const vendors = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Vendors & bills"
        subtitle="Vendor master data and accounts-payable bills that feed outstanding payables."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            {canCreateBill ? (
              <Button
                variant="outline"
                icon={<Plus size={15} />}
                disabled={vendors.length === 0}
                title={vendors.length === 0 ? 'Create a vendor first' : undefined}
                onClick={() => {
                  setBillVendorId(vendors[0]?.id ?? '')
                  setBillNumber('')
                  setBillAmount('')
                  setBillDueDate(addDaysIso(30))
                  setBillCurrency('INR')
                  setBillError(null)
                  setBillOpen(true)
                }}
              >
                New bill
              </Button>
            ) : null}
            {canCreateVendor ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  setVendorError(null)
                  setVendorOpen(true)
                }}
              >
                New vendor
              </Button>
            ) : null}
          </>
        }
      />
      <FinanceNav />

      {query.isLoading ? <Spinner label="Loading vendors…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card title="Vendors" subtitle={`${vendors.length} vendor(s)`} padded={false}>
        {query.isSuccess && vendors.length === 0 ? (
          <EmptyState
            icon={<Building2 size={22} />}
            title="No vendors yet"
            description="Add a vendor to start tracking bills and outstanding payables."
            action={
              canCreateVendor ? (
                <Button icon={<Plus size={15} />} onClick={() => setVendorOpen(true)}>
                  New vendor
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {vendors.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>GSTIN</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {vendors.map((vendor) => (
                  <tr key={vendor.id}>
                    <td>
                      <strong>{vendor.name}</strong>
                      <div className="muted small">
                        <InlineCode>{vendor.id}</InlineCode>
                      </div>
                    </td>
                    <td>{vendor.email ?? '—'}</td>
                    <td>{vendor.gstin ?? '—'}</td>
                    <td>
                      <div className="row-actions">
                        {canCreateBill ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setBillVendorId(vendor.id)
                              setBillNumber('')
                              setBillAmount('')
                              setBillDueDate(addDaysIso(30))
                              setBillCurrency('INR')
                              setBillError(null)
                              setBillOpen(true)
                            }}
                          >
                            Create bill
                          </Button>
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

      {createdBills.length > 0 ? (
        <Card title="Bills created in this session" subtitle="The API exposes bill creation; these are the bills you created here.">
          <div className="stack">
            {createdBills.map((bill) => (
              <div key={bill.id} className="recent-row">
                <div>
                  <strong>{bill.number}</strong>
                  <div className="muted small">
                    Vendor <InlineCode>{bill.vendorId}</InlineCode> · due {formatDate(bill.dueDate)}
                  </div>
                </div>
                <div className="row-gap">
                  <strong>{formatMoney(bill.amount, bill.currency)}</strong>
                  <StatusBadge status={bill.status} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Modal
        open={vendorOpen}
        onClose={() => setVendorOpen(false)}
        title="New vendor"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setVendorOpen(false)} disabled={vendorMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="vendor-form" loading={vendorMutation.isPending}>
              Create vendor
            </Button>
          </>
        }
      >
        <form id="vendor-form" className="form-stack" onSubmit={submitVendor} noValidate>
          {vendorError ? <p className="field-error">{vendorError}</p> : null}
          <Field label="Name" htmlFor="vendor-name" required>
            <TextInput id="vendor-name" value={vendorName} onChange={(event) => setVendorName(event.target.value)} />
          </Field>
          <Field label="Email" htmlFor="vendor-email">
            <TextInput
              id="vendor-email"
              type="email"
              value={vendorEmail}
              onChange={(event) => setVendorEmail(event.target.value)}
            />
          </Field>
          <Field label="GSTIN" htmlFor="vendor-gstin">
            <TextInput id="vendor-gstin" value={vendorGstin} onChange={(event) => setVendorGstin(event.target.value)} />
          </Field>
        </form>
      </Modal>

      <Modal
        open={billOpen}
        onClose={() => setBillOpen(false)}
        title="New vendor bill"
        description="Bills are created with open status and immediately contribute to outstanding payables."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setBillOpen(false)} disabled={billMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="bill-form" loading={billMutation.isPending}>
              Create bill
            </Button>
          </>
        }
      >
        <form id="bill-form" className="form-stack" onSubmit={submitBill} noValidate>
          {billError ? <p className="field-error">{billError}</p> : null}
          <Field label="Vendor" htmlFor="bill-vendor" required>
            <SelectInput id="bill-vendor" value={billVendorId} onChange={(event) => setBillVendorId(event.target.value)}>
              {vendors.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <div className="form-grid-2">
            <Field label="Bill number" htmlFor="bill-number" required>
              <TextInput
                id="bill-number"
                value={billNumber}
                onChange={(event) => setBillNumber(event.target.value)}
                placeholder="BILL-2026-001"
              />
            </Field>
            <Field label="Due date" htmlFor="bill-due" required>
              <TextInput
                id="bill-due"
                type="date"
                min={todayIso()}
                value={billDueDate}
                onChange={(event) => setBillDueDate(event.target.value)}
              />
            </Field>
            <Field label="Amount" htmlFor="bill-amount" required>
              <TextInput
                id="bill-amount"
                type="number"
                step="any"
                min="0"
                value={billAmount}
                onChange={(event) => setBillAmount(event.target.value)}
              />
            </Field>
            <Field label="Currency" htmlFor="bill-currency" required>
              <SelectInput id="bill-currency" value={billCurrency} onChange={(event) => setBillCurrency(event.target.value)}>
                {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'].map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  )
}
