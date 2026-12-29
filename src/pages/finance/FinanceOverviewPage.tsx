import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CreditCard, Landmark, Receipt, RefreshCw, TrendingUp, Wallet } from 'lucide-react'
import { financeApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button, Card, ErrorBanner, PageHeader, Spinner } from '../../components/ui'
import { formatNumber, formatMoney } from '../../lib/format'
import { FinanceNav } from './FinanceNav'

const CARDS: Array<{
  key: 'revenue' | 'outstandingReceivables' | 'outstandingPayables' | 'expenses' | 'overdueInvoices' | 'paidInvoices'
  label: string
  rule: string
  money: boolean
  tone: string
  icon: typeof Landmark
}> = [
  {
    key: 'revenue',
    label: 'Revenue',
    rule: 'Sum of invoice amount paid.',
    money: true,
    tone: 'accent-indigo',
    icon: TrendingUp,
  },
  {
    key: 'outstandingReceivables',
    label: 'Outstanding receivables',
    rule: 'Sum of unpaid invoice balances.',
    money: true,
    tone: 'accent-cyan',
    icon: Receipt,
  },
  {
    key: 'outstandingPayables',
    label: 'Outstanding payables',
    rule: 'Sum of unpaid vendor bills.',
    money: true,
    tone: 'accent-amber',
    icon: Wallet,
  },
  {
    key: 'expenses',
    label: 'Approved expenses',
    rule: 'Sum of expenses with status approved.',
    money: true,
    tone: 'accent-slate',
    icon: CreditCard,
  },
  {
    key: 'overdueInvoices',
    label: 'Overdue invoices',
    rule: 'Unpaid invoices past their due date.',
    money: false,
    tone: 'accent-red',
    icon: AlertTriangle,
  },
  {
    key: 'paidInvoices',
    label: 'Paid invoices',
    rule: 'Count of invoices with status paid.',
    money: false,
    tone: 'accent-indigo',
    icon: Landmark,
  },
]

export function FinanceOverviewPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canSeed = auth.can('manage_metadata')

  const query = useQuery({
    queryKey: ['finance', 'dashboard'],
    queryFn: () => financeApi.dashboard(),
    retry: false,
  })

  const seed = useMutation({
    mutationFn: () => financeApi.seedObjects(),
    onSuccess: (result) => {
      toast.success('Finance objects installed', `${result.published} object definition(s) published.`)
      queryClient.invalidateQueries({ queryKey: ['engine', 'objects'] })
    },
    onError: (error) => toast.error('Could not seed finance objects', errorMessage(error)),
  })

  const data = query.data

  return (
    <div className="page-stack">
      <PageHeader
        title="Finance"
        subtitle="Ledger-backed invoices, payments, expenses, vendors and payables."
        actions={
          <>
            {canSeed ? (
              <Button variant="outline" loading={seed.isPending} onClick={() => seed.mutate()}>
                Seed finance objects
              </Button>
            ) : null}
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
          </>
        }
      />
      <FinanceNav />

      {query.isLoading ? <Spinner label="Loading finance dashboard…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {data ? (
        <div className="metric-grid">
          {CARDS.map((card) => {
            const Icon = card.icon
            const value = data[card.key]
            return (
              <article key={card.key} className={`metric-card ${card.tone}`}>
                <div className="metric-card-top">
                  <span className="metric-label">
                    <Icon size={15} aria-hidden="true" /> {card.label}
                  </span>
                </div>
                <p className="metric-value">{card.money ? formatMoney(value) : formatNumber(value)}</p>
                <p className="metric-rule">{card.rule}</p>
              </article>
            )
          })}
        </div>
      ) : null}

      <div className="two-col">
        <Card title="Receivables workflow" subtitle="Issue invoices, collect payments and keep balances current.">
          <ol className="flow-list">
            <li>
              <strong>Create a draft invoice</strong> with numbered lines. Totals are computed server-side.
            </li>
            <li>
              <strong>Send it</strong> to move it from draft to sent and notify the customer.
            </li>
            <li>
              <strong>Collect</strong> with a hosted checkout link or record an offline payment.
            </li>
            <li>
              <strong>Reconcile</strong> payments against invoice balances and overdue status.
            </li>
          </ol>
          <div className="row-gap pad-top">
            <Link to="/finance/invoices" className="btn btn-primary btn-md">
              Open invoices
            </Link>
            <Link to="/finance/payments" className="btn btn-outline btn-md">
              View payments
            </Link>
          </div>
        </Card>
        <Card title="Payables & spend" subtitle="Track vendor bills and employee expenses.">
          <p className="muted">
            Vendor bills and approved expenses feed the payables and expense metrics above. Finance objects also expose
            typed records to the engine and imports once seeded.
          </p>
          <div className="row-gap pad-top">
            <Link to="/finance/vendors" className="btn btn-outline btn-md">
              Vendors &amp; bills
            </Link>
            <Link to="/finance/expenses" className="btn btn-outline btn-md">
              Expenses
            </Link>
            <Link to="/billing" className="btn btn-ghost btn-md">
              Billing runs
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}
