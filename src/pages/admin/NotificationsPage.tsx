import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react'
import { notificationsApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import { useToast } from '../../context/ToastContext'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Spinner,
  TabBar,
} from '../../components/ui'
import { formatDateTime } from '../../lib/format'
import { toAppRoute } from '../../lib/links'

export function NotificationsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  const query = useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: () => notificationsApi.list(false),
    retry: false,
  })

  const markRead = useMutation({
    mutationFn: (messageId: string) => notificationsApi.markRead(messageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
    onError: (error) => toast.error('Could not mark notification as read', errorMessage(error)),
  })

  const notifications = useMemo(() => query.data ?? [], [query.data])
  const unread = notifications.filter((item) => !item.isRead)
  const visible = filter === 'unread' ? unread : notifications

  const markAll = async () => {
    if (unread.length === 0) return
    try {
      await Promise.all(unread.map((item) => notificationsApi.markRead(item.messageId)))
      await queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast.success('All notifications marked read')
    } catch (error) {
      toast.error('Could not mark all as read', errorMessage(error))
    }
  }

  const openLink = (link: string | null) => {
    const route = toAppRoute(link)
    if (route) navigate(route)
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Notifications"
        subtitle="In-app notifications created for you by workflows, background jobs and business events."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            <Button
              variant="outline"
              icon={<CheckCheck size={15} />}
              disabled={unread.length === 0}
              onClick={() => void markAll()}
            >
              Mark all read
            </Button>
          </>
        }
      />

      <Card>
        <div className="toolbar-row">
          <TabBar
            tabs={[
              { id: 'all', label: 'All', count: notifications.length },
              { id: 'unread', label: 'Unread', count: unread.length },
            ]}
            value={filter}
            onChange={setFilter}
          />
          <span className="muted small">{unread.length} unread</span>
        </div>
      </Card>

      {query.isLoading ? <Spinner label="Loading notifications…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {query.isSuccess && visible.length === 0 ? (
        <EmptyState
          icon={<Bell size={24} />}
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? 'You have read every notification.'
              : 'Workflow approvals, billing outcomes and other events will notify you here.'
          }
          action={
            filter === 'unread' && notifications.length > 0 ? (
              <Button variant="outline" onClick={() => setFilter('all')}>
                Show all notifications
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {visible.length > 0 ? (
        <div className="stack">
          {visible.map((item) => (
            <article
              key={item.messageId}
              className={`notification-card ${item.isRead ? '' : 'notification-card-unread'}`}
            >
              <div className="notification-card-main">
                <div className="notification-title-row">
                  <span className="notification-title">
                    {!item.isRead ? <span className="unread-dot" aria-hidden="true" /> : null}
                    {item.title}
                  </span>
                  <div className="row-gap">
                    <Badge tone="neutral">{item.type}</Badge>
                    <Badge tone={item.isRead ? 'neutral' : 'info'}>{item.isRead ? 'Read' : 'Unread'}</Badge>
                  </div>
                </div>
                {item.body ? <p className="notification-body">{item.body}</p> : null}
                <p className="notification-meta">
                  {formatDateTime(item.createdAt)}
                  {item.link ? (
                    <>
                      {' · '}
                      <span className="muted">link target available</span>
                    </>
                  ) : null}
                </p>
              </div>
              <div className="notification-card-actions">
                {item.link && toAppRoute(item.link) ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!item.isRead) markRead.mutate(item.messageId)
                      openLink(item.link)
                    }}
                  >
                    Open
                  </Button>
                ) : null}
                {!item.isRead ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Check size={14} />}
                    loading={markRead.isPending && markRead.variables === item.messageId}
                    onClick={() => markRead.mutate(item.messageId)}
                  >
                    Mark read
                  </Button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <p className="muted small">
        Viewing {location.pathname}; notifications refresh every 30 seconds in the top-bar bell.
      </p>
    </div>
  )
}
