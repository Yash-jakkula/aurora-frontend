import { NavLink } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'

const ITEMS = [
  { to: '/finance', label: 'Overview', permission: 'finance.dashboard', end: true },
  { to: '/finance/invoices', label: 'Invoices', permission: 'invoices.read' },
  { to: '/finance/payments', label: 'Payments', permission: 'payments.read' },
  { to: '/finance/expenses', label: 'Expenses', permission: 'expenses.read' },
  { to: '/finance/vendors', label: 'Vendors & bills', permission: 'records.read' },
  { to: '/billing', label: 'Billing runs', permission: '' },
]

export function FinanceNav() {
  const { can } = useAuth()
  const visible = ITEMS.filter((item) => can(item.permission))
  if (visible.length <= 1) return null
  return (
    <nav className="section-tabs" aria-label="Finance sections">
      {visible.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `section-tab ${isActive ? 'section-tab-active' : ''}`}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
