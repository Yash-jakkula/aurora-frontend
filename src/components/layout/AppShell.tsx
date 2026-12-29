import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  Boxes,
  Building2,
  Check,
  ClipboardCheck,
  Command,
  CreditCard,
  Database,
  FileText,
  GitPullRequest,
  Globe,
  Image,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LayoutTemplate,
  Link2,
  LogOut,
  Menu,
  Plug,
  Receipt,
  Repeat,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
  Users,
  Wallet,
  Webhook,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react'
import { analyticsApi, notificationsApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { CommandResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { formatDateTime } from '../../lib/format'
import { toAppRoute } from '../../lib/links'
import { Badge, Button, Spinner } from '../ui'
import { Modal } from '../Modal'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  permission?: string | string[]
  portalOnly?: boolean
}

interface NavGroup {
  title: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/assistant', label: 'Ask Aurora', icon: Sparkles },
      { to: '/search', label: 'Search', icon: Search },
      { to: '/objects', label: 'Objects', icon: Boxes },
      { to: '/records', label: 'Records', icon: Database, permission: 'records.read' },
      { to: '/workflows', label: 'Workflows', icon: Workflow },
      { to: '/approvals', label: 'Approvals', icon: ClipboardCheck },
      { to: '/proposals', label: 'Proposals', icon: GitPullRequest },
      { to: '/templates', label: 'Templates', icon: LayoutTemplate },
      { to: '/import', label: 'Import', icon: Upload, permission: 'records.create' },
    ],
  },
  {
    title: 'Finance',
    items: [
      { to: '/finance', label: 'Finance overview', icon: Landmark, permission: 'finance.dashboard' },
      { to: '/finance/invoices', label: 'Invoices', icon: Receipt, permission: 'invoices.read' },
      { to: '/finance/payments', label: 'Payments', icon: CreditCard, permission: 'payments.read' },
      { to: '/finance/expenses', label: 'Expenses', icon: Wallet, permission: 'expenses.read' },
      { to: '/finance/vendors', label: 'Vendors & bills', icon: Building2, permission: 'records.read' },
      { to: '/billing', label: 'Billing runs', icon: Repeat },
    ],
  },
  {
    title: 'Customer',
    items: [{ to: '/portal', label: 'Customer portal', icon: UserRound, permission: 'portal.invite' }],
  },
  {
    title: 'Content',
    items: [
      { to: '/content', label: 'Documents', icon: FileText },
      { to: '/sites', label: 'Sites', icon: Globe },
      { to: '/media', label: 'Media', icon: Image, permission: 'manage_content' },
    ],
  },
  {
    title: 'Integrations',
    items: [
      {
        to: '/connect/connections',
        label: 'Connections',
        icon: Plug,
        permission: 'connect.integrations.manage',
      },
      {
        to: '/connect/webhooks',
        label: 'Webhooks',
        icon: Webhook,
        permission: 'connect.integrations.manage',
      },
      {
        to: '/connect/api-clients',
        label: 'API clients',
        icon: KeyRound,
        permission: 'connect.integrations.manage',
      },
      {
        to: '/connect/checkouts',
        label: 'Checkouts',
        icon: Link2,
        permission: 'connect.payments.manage',
      },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/team', label: 'Team', icon: Users },
      { to: '/roles', label: 'Roles & permissions', icon: ShieldCheck },
      { to: '/sharing', label: 'Sharing & access', icon: Share2 },
      { to: '/audit', label: 'Audit log', icon: ScrollText },
      { to: '/notifications', label: 'Notifications', icon: Bell },
    ],
  },
]

const PORTAL_NAV: NavGroup[] = [
  {
    title: 'Portal',
    items: [
      { to: '/portal', label: 'My invoices', icon: Receipt, portalOnly: true },
      { to: '/notifications', label: 'Notifications', icon: Bell, portalOnly: true },
    ],
  },
]

function Sidebar({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { canAny, isPortalUser, me } = useAuth()
  const groups = isPortalUser ? PORTAL_NAV : NAV_GROUPS

  return (
    <>
      {open ? <button type="button" className="sidebar-overlay" aria-label="Close navigation" onClick={onClose} /> : null}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            A
          </div>
          <div>
            <p className="brand-name">Aurora</p>
            <p className="brand-sub">Business platform</p>
          </div>
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>
        {me ? (
          <div className="sidebar-tenant">
            <span className="tenant-dot" aria-hidden="true" />
            <span className="tenant-slug">{me.slug}</span>
          </div>
        ) : null}
        <nav className="sidebar-nav">
          {groups.map((group) => {
            const visibleItems = group.items.filter((item) => {
              if (isPortalUser) return Boolean(item.portalOnly)
              if (!item.permission) return true
              return canAny(Array.isArray(item.permission) ? item.permission : [item.permission])
            })
            if (visibleItems.length === 0) return null
            return (
              <div key={group.title} className="nav-group">
                <p className="nav-group-title">{group.title}</p>
                <ul className="nav-list">
                  {visibleItems.map((item) => {
                    const Icon = item.icon
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                          onClick={onClose}
                        >
                          <Icon size={17} aria-hidden="true" />
                          <span>{item.label}</span>
                        </NavLink>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>
        <div className="sidebar-footer">
          <a className="sidebar-foot-link" href="/swagger" target="_blank" rel="noreferrer">
            API reference <span aria-hidden="true">↗</span>
          </a>
          <a className="sidebar-foot-link" href="/health" target="_blank" rel="noreferrer">
            Service health <span aria-hidden="true">↗</span>
          </a>
        </div>
      </aside>
    </>
  )
}

function NotificationsBell() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const containerRef = useRef<HTMLDivElement>(null)

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list(false),
    refetchInterval: 30_000,
  })

  const markRead = useMutation({
    mutationFn: (messageId: string) => notificationsApi.markRead(messageId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const notifications = query.data ?? []
  const unread = notifications.filter((item) => !item.isRead)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  const openNotification = (messageId: string, link: string | null, isRead: boolean) => {
    if (!isRead) markRead.mutate(messageId)
    setOpen(false)
    const route = toAppRoute(link)
    if (route) navigate(route)
  }

  const markAll = async () => {
    try {
      await Promise.all(unread.map((item) => notificationsApi.markRead(item.messageId)))
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
    } catch (error) {
      toast.error('Could not mark notifications as read', errorMessage(error))
    }
  }

  return (
    <div className="bell-wrap" ref={containerRef}>
      <button
        type="button"
        className="icon-btn topbar-icon-btn"
        aria-label={`Notifications${unread.length ? ` (${unread.length} unread)` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={19} />
        {unread.length > 0 ? <span className="bell-count">{unread.length > 9 ? '9+' : unread.length}</span> : null}
      </button>
      {open ? (
        <div className="notification-panel" role="dialog" aria-label="Notifications">
          <div className="notification-panel-head">
            <h3>Notifications</h3>
            {unread.length > 0 ? (
              <button type="button" className="text-btn" onClick={markAll}>
                Mark all read
              </button>
            ) : null}
          </div>
          <div className="notification-list">
            {query.isLoading ? (
              <Spinner label="Loading notifications…" />
            ) : query.isError ? (
              <p className="muted pad-sm">Unable to load notifications.</p>
            ) : notifications.length === 0 ? (
              <p className="muted pad-sm">You’re all caught up.</p>
            ) : (
              notifications.slice(0, 8).map((item) => (
                <button
                  key={item.messageId}
                  type="button"
                  className={`notification-item ${item.isRead ? '' : 'notification-unread'}`}
                  onClick={() => openNotification(item.messageId, item.link, item.isRead)}
                >
                  <div className="notification-title-row">
                    <span className="notification-title">{item.title}</span>
                    {!item.isRead ? <span className="unread-dot" aria-label="Unread" /> : null}
                  </div>
                  {item.body ? <p className="notification-body">{item.body}</p> : null}
                  <p className="notification-meta">
                    {item.type} · {formatDateTime(item.createdAt)}
                  </p>
                </button>
              ))
            )}
          </div>
          <div className="notification-panel-foot">
            <button
              type="button"
              className="text-btn"
              onClick={() => {
                setOpen(false)
                navigate('/notifications')
              }}
            >
              View all notifications
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('')
  const [result, setResult] = useState<CommandResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setText('')
      setResult(null)
      setError(null)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open])

  const mutation = useMutation({
    mutationFn: (value: string) => analyticsApi.command({ text: value }),
    onSuccess: (data) => {
      setResult(data)
      setError(null)
    },
    onError: (err) => {
      setResult(null)
      setError(errorMessage(err))
    },
  })

  const run = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return
    mutation.mutate(trimmed)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    run(text)
  }

  const targetRoute = result ? toAppRoute(result.link) ?? toAppRoute(result.endpoint) : null

  const openTarget = () => {
    if (targetRoute) {
      onClose()
      navigate(targetRoute)
    }
  }

  const openInAssistant = () => {
    onClose()
    navigate(`/assistant?q=${encodeURIComponent(text.trim())}`)
  }

  const suggestions = [
    'Which invoices are overdue?',
    'Show finance dashboard',
    'Create invoice for Acme',
    'Search customers',
  ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Universal command"
      description="Route a request to search, analysis, navigation, configuration or a guided mutation. Nothing is executed automatically."
      size="lg"
    >
      <form onSubmit={submit} className="command-form">
        <div className="command-input-row">
          <Command size={18} aria-hidden="true" className="command-icon" />
          <input
            ref={inputRef}
            className="input command-input"
            placeholder="Try “Which invoices are overdue?” or “create invoice for Acme”…"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label="Command text"
          />
          <Button type="submit" loading={mutation.isPending} disabled={!text.trim()}>
            Run
          </Button>
        </div>
      </form>
      {!result && !error ? (
        <div className="command-suggestions">
          <p className="muted">Suggestions</p>
          <div className="chip-row">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="chip"
                onClick={() => {
                  setText(suggestion)
                  run(suggestion)
                }}
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {error ? <p className="field-error pad-top">{error}</p> : null}
      {result ? (
        <div className="command-result">
          <div className="command-result-head">
            <Badge tone={result.requiresConfirmation ? 'warning' : 'info'}>{result.intent}</Badge>
            <span className="muted">Executed: {result.executed ? 'yes' : 'no'}</span>
          </div>
          <p className="command-summary">{result.summary}</p>
          <p className="muted">
            <strong>Next action:</strong> {result.nextAction}
          </p>
          {result.requiresConfirmation ? (
            <p className="notice notice-warning">
              This command requires confirmation. Aurora never runs mutations from the command bar.
            </p>
          ) : null}
          <div className="modal-actions-row">
            {targetRoute ? (
              <Button onClick={openTarget}>Open suggested screen</Button>
            ) : null}
            <Button variant="outline" onClick={openInAssistant}>
              Ask Aurora
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}

function Topbar({ onOpenNav }: { onOpenNav: () => void }) {
  const { user, me, roleNames, logout, isPortalUser, token } = useAuth()
  const navigate = useNavigate()
  const [searchText, setSearchText] = useState('')
  const [commandOpen, setCommandOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    const q = searchText.trim()
    if (!q) return
    navigate(`/search?q=${encodeURIComponent(q)}`)
  }

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || user.username.slice(0, 2).toUpperCase()
    : 'AU'

  return (
    <header className="topbar">
      <button type="button" className="icon-btn nav-toggle" onClick={onOpenNav} aria-label="Open navigation">
        <Menu size={20} />
      </button>
      {!isPortalUser ? (
        <form className="topbar-search" onSubmit={submitSearch} role="search">
          <Search size={17} aria-hidden="true" className="topbar-search-icon" />
          <input
            type="search"
            className="topbar-search-input"
            placeholder="Search customers, invoices, projects…"
            aria-label="Universal search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </form>
      ) : (
        <div className="topbar-portal-title">Customer portal</div>
      )}
      <div className="topbar-actions">
        {!isPortalUser ? (
          <button
            type="button"
            className="command-trigger"
            onClick={() => setCommandOpen(true)}
            aria-label="Open universal command"
          >
            <Command size={15} aria-hidden="true" />
            <span className="command-trigger-label">Command</span>
            <kbd>Ctrl K</kbd>
          </button>
        ) : null}
        {token ? <NotificationsBell /> : null}
        <div className="user-chip" title={`${user?.email ?? ''}`}>
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <div className="user-chip-text">
            <span className="user-chip-name">
              {user ? `${user.firstName} ${user.lastName}` : 'Aurora user'}
            </span>
            <span className="user-chip-meta">{roleNames.length ? roleNames.join(', ') : me?.slug ?? 'Member'}</span>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn topbar-icon-btn"
          onClick={() => {
            logout()
            navigate('/login')
          }}
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut size={18} />
        </button>
      </div>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </header>
  )
}

export function AppShell() {
  const [navOpen, setNavOpen] = useState(false)
  const { isLoadingIdentity, isAuthenticated } = useAuth()
  const location = useLocation()

  useEffect(() => {
    setNavOpen(false)
  }, [location.pathname])

  if (isAuthenticated && isLoadingIdentity) {
    return (
      <div className="app-loading">
        <Spinner label="Loading your workspace…" />
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <div className="app-main">
        <Topbar onOpenNav={() => setNavOpen(true)} />
        <main className="app-content" id="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export function AccessDenied({ message }: { message?: string }) {
  const navigate = useNavigate()
  return (
    <div className="access-denied">
      <div className="access-denied-card">
        <ShieldCheck size={36} aria-hidden="true" />
        <h1>Access restricted</h1>
        <p>
          {message ??
            'Your role does not include the permission required for this screen. Contact an Owner or Admin if you need access.'}
        </p>
        <div className="modal-actions-row">
          <Button onClick={() => navigate('/dashboard')}>Back to dashboard</Button>
          <Button variant="outline" onClick={() => navigate('/roles')}>
            View roles
          </Button>
        </div>
      </div>
    </div>
  )
}

export function InlineLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink to={to} className="inline-link">
      {children}
    </NavLink>
  )
}

export function AckIcon() {
  return <Check size={14} aria-hidden="true" />
}
