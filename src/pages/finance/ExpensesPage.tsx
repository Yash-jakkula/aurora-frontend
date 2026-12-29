import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, Wallet } from 'lucide-react'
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
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { formatDate, formatMoney, todayIso } from '../../lib/format'
import { FinanceNav } from './FinanceNav'

export function ExpensesPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canCreate = auth.can('expenses.create')
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState('INR')
  const [category, setCategory] = useState('Travel')
  const [date, setDate] = useState(todayIso())
  const [receiptKey, setReceiptKey] = useState('')
  const [error, setError] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['finance', 'expenses'],
    queryFn: () => financeApi.expenses(),
    retry: false,
  })

  const mutation = useMutation({
    mutationFn: () =>
      financeApi.createExpense({
        title: title.trim(),
        amount: Number(amount),
        currency: currency.trim().toUpperCase(),
        category: category.trim(),
        date,
        receiptKey: receiptKey.trim() || null,
      }),
    onSuccess: (expense) => {
      toast.success('Expense submitted', `${expense.title} starts in draft status.`)
      queryClient.invalidateQueries({ queryKey: ['finance', 'expenses'] })
      queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
      setOpen(false)
      setTitle('')
      setAmount('')
      setCategory('Travel')
      setDate(todayIso())
      setReceiptKey('')
      setError(null)
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setError('Title is required.')
      return
    }
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Amount must be a positive number.')
      return
    }
    if (!category.trim()) {
      setError('Category is required.')
      return
    }
    if (!date) {
      setError('Date is required.')
      return
    }
    setError(null)
    mutation.mutate()
  }

  const expenses = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Expenses"
        subtitle="Expense claims start as drafts and feed finance metrics once approved."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            {canCreate ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  setError(null)
                  setOpen(true)
                }}
              >
                New expense
              </Button>
            ) : null}
          </>
        }
      />
      <FinanceNav />

      {query.isLoading ? <Spinner label="Loading expenses…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card padded={false}>
        {query.isSuccess && expenses.length === 0 ? (
          <EmptyState
            icon={<Wallet size={22} />}
            title="No expenses yet"
            description="Submit an expense claim to start tracking spend."
            action={
              canCreate ? (
                <Button icon={<Plus size={15} />} onClick={() => setOpen(true)}>
                  New expense
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {expenses.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th className="align-right">Amount</th>
                  <th>Date</th>
                  <th>Receipt key</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>
                      <strong>{expense.title}</strong>
                    </td>
                    <td>{expense.category}</td>
                    <td>
                      <StatusBadge status={expense.status} />
                    </td>
                    <td className="align-right">{formatMoney(expense.amount, expense.currency)}</td>
                    <td>{formatDate(expense.date)}</td>
                    <td>{expense.receiptKey ?? '—'}</td>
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
        title="New expense claim"
        description="Claims are created with draft status."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="expense-form" loading={mutation.isPending}>
              Submit expense
            </Button>
          </>
        }
      >
        <form id="expense-form" className="form-stack" onSubmit={submit} noValidate>
          {error ? <p className="field-error">{error}</p> : null}
          <Field label="Title" htmlFor="expense-title" required>
            <TextInput
              id="expense-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Client travel"
            />
          </Field>
          <div className="form-grid-2">
            <Field label="Amount" htmlFor="expense-amount" required>
              <TextInput
                id="expense-amount"
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </Field>
            <Field label="Currency" htmlFor="expense-currency" required>
              <SelectInput id="expense-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'].map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Category" htmlFor="expense-category" required>
              <TextInput
                id="expense-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder="Travel"
              />
            </Field>
            <Field label="Date" htmlFor="expense-date" required>
              <TextInput id="expense-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
          </div>
          <Field label="Receipt key" htmlFor="expense-receipt" hint="Optional object key for a stored receipt file.">
            <TextInput
              id="expense-receipt"
              value={receiptKey}
              onChange={(event) => setReceiptKey(event.target.value)}
              placeholder="receipts/2026/travel.pdf"
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
