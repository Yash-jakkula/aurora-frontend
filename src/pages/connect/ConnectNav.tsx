import { NavLink } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'

const ITEMS = [
  { to: '/connect/connections', label: 'Connections', permission: 'connect.integrations.manage' },
  { to: '/connect/webhooks', label: 'Webhooks', permission: 'connect.integrations.manage' },
  { to: '/connect/api-clients', label: 'API clients', permission: 'connect.integrations.manage' },
  { to: '/connect/checkouts', label: 'Payment checkouts', permission: 'connect.payments.manage' },
]

export function ConnectNav() {
  const { can } = useAuth()
  const visible = ITEMS.filter((item) => can(item.permission))
  if (visible.length <= 1) return null
  return (
    <nav className="section-tabs" aria-label="Connect sections">
      {visible.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => `section-tab ${isActive ? 'section-tab-active' : ''}`}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}
