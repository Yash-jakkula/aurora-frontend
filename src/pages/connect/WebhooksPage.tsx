import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pause, Play, Plus, RefreshCw, RotateCcw, Send, ShieldAlert, Webhook } from 'lucide-react'
import { connectApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type {
  WebhookDeliveryResponse,
  WebhookSubscriptionCreatedResponse,
  WebhookSubscriptionResponse,
} from '../../api/types'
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
  Notice,
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TabBar,
  TableWrap,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { formatDateTime, parseJson } from '../../lib/format'
import { ConnectNav } from './ConnectNav'

type Tab = 'subscriptions' | 'deliveries' | 'events'

export function WebhooksPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('connect.integrations.manage')

  const [tab, setTab] = useState<Tab>('subscriptions')
  const [createOpen, setCreateOpen] = useState(false)
  const [created, setCreated] = useState<WebhookSubscriptionCreatedResponse | null>(null)
  const [deliveryFor, setDeliveryFor] = useState<WebhookSubscriptionResponse | null>(null)

  const [name, setName] = useState('')
  const [connectionId, setConnectionId] = useState('')
  const [objectName, setObjectName] = useState('invoice')
  const [eventTypes, setEventTypes] = useState('invoice.created')
  const [path, setPath] = useState('/hooks/events')
  const [conditionJson, setConditionJson] = useState('')
  const [paused, setPaused] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [deliveryEventType, setDeliveryEventType] = useState('invoice.created')
  const [deliveryPayload, setDeliveryPayload] = useState('{\n  "id": "evt_demo_1",\n  "type": "invoice.created"\n}')
  const [deliveryError, setDeliveryError] = useState<string | null>(null)

  const subscriptionsQuery = useQuery({
    queryKey: ['connect', 'webhooks'],
    queryFn: () => connectApi.webhooks(),
    enabled: canManage,
    retry: false,
  })
  const deliveriesQuery = useQuery({
    queryKey: ['connect', 'webhook-deliveries'],
    queryFn: () => connectApi.deliveries(),
    enabled: canManage,
    retry: false,
  })
  const eventsQuery = useQuery({
    queryKey: ['connect', 'webhook-events'],
    queryFn: () => connectApi.events(),
    enabled: canManage,
    retry: false,
  })
  const connectionsQuery = useQuery({
    queryKey: ['connect', 'connections'],
    queryFn: () => connectApi.connections(),
    enabled: canManage,
    retry: false,
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['connect', 'webhooks'] })
    queryClient.invalidateQueries({ queryKey: ['connect', 'webhook-deliveries'] })
    queryClient.invalidateQueries({ queryKey: ['connect', 'webhook-events'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      connectApi.createWebhook({
        name: name.trim(),
        connectionId: connectionId || null,
        objectName: objectName.trim(),
        events: eventTypes
          .split(',')
          .map((event) => event.trim())
          .filter(Boolean),
        path: path.trim(),
        conditionJson: conditionJson.trim() || null,
        paused,
      }),
    onSuccess: (result) => {
      toast.success('Webhook subscription created', `${result.subscription.name} is active for ${result.subscription.events.join(', ')}.`)
      setCreated(result)
      setCreateOpen(false)
      setError(null)
      invalidateAll()
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const pauseMutation = useMutation({
    mutationFn: (subscription: WebhookSubscriptionResponse) =>
      subscription.paused ? connectApi.resumeWebhook(subscription.id) : connectApi.pauseWebhook(subscription.id),
    onSuccess: (subscription) => {
      toast.success(subscription.paused ? 'Webhook paused' : 'Webhook resumed', subscription.name)
      invalidateAll()
    },
    onError: (err) => toast.error('Could not update subscription', errorMessage(err)),
  })

  const enqueueMutation = useMutation({
    mutationFn: () => {
      if (!deliveryFor) throw new Error('No subscription selected.')
      return connectApi.enqueueDelivery(deliveryFor.id, {
        eventType: deliveryEventType.trim(),
        payloadJson: deliveryPayload.trim(),
      })
    },
    onSuccess: (delivery) => {
      toast.success('Delivery queued', `${delivery.deliveryId} for ${delivery.eventType} (status: ${delivery.status}).`)
      setDeliveryFor(null)
      setDeliveryError(null)
      invalidateAll()
      setTab('deliveries')
    },
    onError: (err) => setDeliveryError(errorMessage(err)),
  })

  const replayMutation = useMutation({
    mutationFn: (eventId: string) => connectApi.replayEvent(eventId),
    onSuccess: (deliveries) => {
      if (deliveries.length === 0) {
        toast.info('No matching subscriptions', 'The event was verified but no active subscription matches its event type.')
      } else {
        toast.success('Event replayed', `${deliveries.length} delivery(ies) queued.`)
      }
      invalidateAll()
      setTab('deliveries')
    },
    onError: (err) => toast.error('Replay failed', errorMessage(err)),
  })

  const subscriptions = subscriptionsQuery.data ?? []
  const deliveries = deliveriesQuery.data ?? []
  const events = eventsQuery.data ?? []
  const connections = useMemo(() => connectionsQuery.data ?? [], [connectionsQuery.data])

  const openCreate = () => {
    setName('')
    setConnectionId('')
    setObjectName('invoice')
    setEventTypes('invoice.created')
    setPath('/hooks/events')
    setConditionJson('')
    setPaused(false)
    setError(null)
    setCreateOpen(true)
  }

  const openDelivery = (subscription: WebhookSubscriptionResponse) => {
    setDeliveryFor(subscription)
    setDeliveryEventType(subscription.events[0] ?? 'invoice.created')
    setDeliveryPayload('{\n  "id": "evt_demo_1",\n  "type": "invoice.created"\n}')
    setDeliveryError(null)
  }

  const submitCreate = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Name is required.')
      return
    }
    if (!objectName.trim()) {
      setError('Object name is required.')
      return
    }
    const eventList = eventTypes
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
    if (eventList.length === 0) {
      setError('Add at least one event type (comma-separated).')
      return
    }
    if (!path.trim()) {
      setError('Delivery path is required.')
      return
    }
    if (conditionJson.trim()) {
      const parsed = parseJson<unknown>(conditionJson.trim())
      if (!parsed.ok) {
        setError(`Condition JSON: ${parsed.error}`)
        return
      }
      if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
        setError('Condition JSON must be a JSON object.')
        return
      }
    }
    setError(null)
    createMutation.mutate()
  }

  const submitDelivery = (event: FormEvent) => {
    event.preventDefault()
    if (!deliveryEventType.trim()) {
      setDeliveryError('Event type is required.')
      return
    }
    const parsed = parseJson<unknown>(deliveryPayload)
    if (!parsed.ok) {
      setDeliveryError(`Payload JSON: ${parsed.error}`)
      return
    }
    setDeliveryError(null)
    enqueueMutation.mutate()
  }

  if (!canManage) {
    return (
      <div className="page-stack">
        <PageHeader title="Webhooks" subtitle="Outbound event subscriptions, delivery queue and inbound provider events." />
        <EmptyState
          icon={<Webhook size={24} />}
          title="Webhooks require connect.integrations.manage"
          description="Ask an Owner or Admin if you need to manage webhook subscriptions."
        />
      </div>
    )
  }

  const activeCount = subscriptions.filter((subscription) => !subscription.paused).length

  return (
    <div className="page-stack">
      <PageHeader
        title="Webhooks"
        subtitle="Subscribe external receivers to object events, inspect the delivery queue and replay verified inbound events."
        actions={
          <>
            <Button
              variant="outline"
              icon={<RefreshCw size={15} />}
              onClick={() => {
                subscriptionsQuery.refetch()
                deliveriesQuery.refetch()
                eventsQuery.refetch()
              }}
            >
              Refresh
            </Button>
            <Button icon={<Plus size={15} />} onClick={openCreate}>
              New subscription
            </Button>
          </>
        }
      />
      <ConnectNav />

      {created ? (
        <Card
          title="Signing secret — shown once"
          subtitle={`Subscription: ${created.subscription.name} (${created.subscription.id})`}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setCreated(null)}>
              Dismiss
            </Button>
          }
        >
          <div className="form-stack">
            <Notice tone="warning" title="Store this secret securely now">
              Only a SHA-256 hash of the signing secret is stored by Aurora. It cannot be retrieved again after you
              dismiss this panel. Compute the <InlineCode>Aurora-Signature</InlineCode> header on deliveries with
              HMAC-SHA256 using this secret.
            </Notice>
            <Field label="Signing secret" htmlFor="webhook-secret">
              <TextInput id="webhook-secret" readOnly value={created.signingSecret} className="mono-input" />
            </Field>
            <div className="row-gap">
              <CopyButton value={created.signingSecret} label="Copy signing secret" />
            </div>
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="toolbar-row">
          <TabBar
            tabs={[
              { id: 'subscriptions', label: 'Subscriptions', count: subscriptions.length },
              { id: 'deliveries', label: 'Deliveries', count: deliveries.length },
              { id: 'events', label: 'Inbound events', count: events.length },
            ]}
            value={tab}
            onChange={setTab}
          />
          <span className="muted small">{activeCount} active subscription(s)</span>
        </div>
      </Card>

      {tab === 'subscriptions' ? (
        <Card padded={false}>
          {subscriptionsQuery.isLoading ? <Spinner label="Loading subscriptions…" /> : null}
          {subscriptionsQuery.isError ? (
            <div className="pad-md">
              <ErrorBanner error={subscriptionsQuery.error} onRetry={() => subscriptionsQuery.refetch()} />
            </div>
          ) : null}
          {subscriptionsQuery.isSuccess && subscriptions.length === 0 ? (
            <EmptyState
              icon={<Webhook size={22} />}
              title="No webhook subscriptions"
              description="Create a subscription to deliver matching object events to an external receiver path."
              action={
                <Button icon={<Plus size={15} />} onClick={openCreate}>
                  New subscription
                </Button>
              }
            />
          ) : null}
          {subscriptions.length > 0 ? (
            <TableWrap>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Object</th>
                    <th>Events</th>
                    <th>Connection</th>
                    <th>Path</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th className="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.map((subscription) => (
                    <tr key={subscription.id}>
                      <td>
                        <strong>{subscription.name}</strong>
                        <div className="muted small">
                          <InlineCode>{subscription.id}</InlineCode>
                        </div>
                      </td>
                      <td>
                        <InlineCode>{subscription.objectName}</InlineCode>
                      </td>
                      <td>
                        <div className="chip-row">
                          {subscription.events.map((eventType) => (
                            <Badge key={eventType} tone="info">
                              {eventType}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="small">
                        {subscription.connectionId ? (
                          <InlineCode>{subscription.connectionId}</InlineCode>
                        ) : (
                          <span className="muted">Not bound</span>
                        )}
                      </td>
                      <td>
                        <InlineCode>{subscription.path}</InlineCode>
                      </td>
                      <td>
                        <Badge tone={subscription.paused ? 'warning' : 'success'}>
                          {subscription.paused ? 'Paused' : 'Active'}
                        </Badge>
                      </td>
                      <td>{formatDateTime(subscription.createdAt)}</td>
                      <td>
                        <div className="row-actions">
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Send size={13} />}
                            disabled={subscription.paused}
                            title={subscription.paused ? 'Resume the subscription before queueing deliveries' : undefined}
                            onClick={() => openDelivery(subscription)}
                          >
                            Enqueue
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={subscription.paused ? <Play size={13} /> : <Pause size={13} />}
                            loading={pauseMutation.isPending && pauseMutation.variables?.id === subscription.id}
                            onClick={() => pauseMutation.mutate(subscription)}
                          >
                            {subscription.paused ? 'Resume' : 'Pause'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : null}
        </Card>
      ) : null}

      {tab === 'deliveries' ? (
        <Card
          title="Delivery queue"
          subtitle="Paused subscriptions reject new deliveries with 409. Delivery order is not guaranteed; receivers deduplicate with Aurora-Delivery-Id."
          padded={false}
          actions={
            <Button variant="ghost" size="sm" icon={<RefreshCw size={13} />} onClick={() => deliveriesQuery.refetch()}>
              Refresh
            </Button>
          }
        >
          {deliveriesQuery.isLoading ? <Spinner label="Loading deliveries…" /> : null}
          {deliveriesQuery.isError ? (
            <div className="pad-md">
              <ErrorBanner error={deliveriesQuery.error} onRetry={() => deliveriesQuery.refetch()} />
            </div>
          ) : null}
          {deliveriesQuery.isSuccess && deliveries.length === 0 ? (
            <EmptyState
              icon={<Send size={22} />}
              title="No deliveries yet"
              description="Enqueue an event from a subscription or replay a verified inbound event."
            />
          ) : null}
          {deliveries.length > 0 ? (
            <TableWrap>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Delivery id</th>
                    <th>Subscription</th>
                    <th>Event</th>
                    <th>Status</th>
                    <th className="align-right">Attempts</th>
                    <th className="align-right">Response</th>
                    <th>Created</th>
                    <th>Delivered</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((delivery: WebhookDeliveryResponse) => (
                    <tr key={delivery.id}>
                      <td>
                        <InlineCode>{delivery.deliveryId}</InlineCode>
                        <div className="muted small">
                          <InlineCode>{delivery.id}</InlineCode>
                        </div>
                      </td>
                      <td className="small">
                        <InlineCode>{delivery.subscriptionId}</InlineCode>
                      </td>
                      <td>
                        <Badge tone="info">{delivery.eventType}</Badge>
                      </td>
                      <td>
                        <StatusBadge status={delivery.status} />
                      </td>
                      <td className="align-right">{delivery.attempts}</td>
                      <td className="align-right">{delivery.responseCode ?? '—'}</td>
                      <td>{formatDateTime(delivery.createdAt)}</td>
                      <td>{formatDateTime(delivery.deliveredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : null}
        </Card>
      ) : null}

      {tab === 'events' ? (
        <Card
          title="Inbound provider events"
          subtitle="Provider webhooks are verified by signature at the provider ingress, hashed and stored per tenant. Unverified events cannot be replayed."
          padded={false}
        >
          {eventsQuery.isLoading ? <Spinner label="Loading events…" /> : null}
          {eventsQuery.isError ? (
            <div className="pad-md">
              <ErrorBanner error={eventsQuery.error} onRetry={() => eventsQuery.refetch()} />
            </div>
          ) : null}
          {eventsQuery.isSuccess && events.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert size={22} />}
              title="No inbound events recorded"
              description="Verified and unverified provider webhook payloads appear here once received by the backend ingress."
            />
          ) : null}
          {events.length > 0 ? (
            <TableWrap>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Event type</th>
                    <th>Provider payment id</th>
                    <th>Verified</th>
                    <th>Body hash</th>
                    <th>Received</th>
                    <th className="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id}>
                      <td>
                        <Badge tone="neutral">{event.provider}</Badge>
                      </td>
                      <td>{event.eventType}</td>
                      <td>{event.providerPaymentId ?? '—'}</td>
                      <td>
                        <Badge tone={event.verified ? 'success' : 'danger'}>
                          {event.verified ? 'Verified' : 'Unverified'}
                        </Badge>
                      </td>
                      <td className="small">
                        <InlineCode>{event.bodyHash.slice(0, 16)}…</InlineCode>
                      </td>
                      <td>{formatDateTime(event.receivedAt)}</td>
                      <td>
                        <div className="row-actions">
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<RotateCcw size={13} />}
                            disabled={!event.verified}
                            title={event.verified ? 'Replay to matching active subscriptions' : 'Unverified events cannot be replayed'}
                            loading={replayMutation.isPending && replayMutation.variables === event.id}
                            onClick={() => replayMutation.mutate(event.id)}
                          >
                            Replay
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : null}
        </Card>
      ) : null}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New webhook subscription"
        description="The signing secret is returned once at creation. Only its hash is stored."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="webhook-create-form" loading={createMutation.isPending}>
              Create subscription
            </Button>
          </>
        }
      >
        <form id="webhook-create-form" className="form-stack" onSubmit={submitCreate} noValidate>
          {error ? <p className="field-error">{error}</p> : null}
          <div className="form-grid-2">
            <Field label="Name" htmlFor="wh-name" required>
              <TextInput
                id="wh-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Invoice events"
              />
            </Field>
            <Field label="Object name" htmlFor="wh-object" required>
              <TextInput
                id="wh-object"
                value={objectName}
                onChange={(event) => setObjectName(event.target.value)}
                placeholder="invoice"
              />
            </Field>
            <Field label="Event types" htmlFor="wh-events" required hint="Comma-separated, e.g. invoice.created, invoice.sent">
              <TextInput
                id="wh-events"
                value={eventTypes}
                onChange={(event) => setEventTypes(event.target.value)}
                placeholder="invoice.created"
              />
            </Field>
            <Field label="Delivery path" htmlFor="wh-path" required hint="Path on the connection base URL or receiver.">
              <TextInput
                id="wh-path"
                value={path}
                onChange={(event) => setPath(event.target.value)}
                placeholder="/hooks/invoices"
              />
            </Field>
            <Field label="Connection" htmlFor="wh-connection" hint="Optional. Bind delivery to a registered connection.">
              <SelectInput
                id="wh-connection"
                value={connectionId}
                onChange={(event) => setConnectionId(event.target.value)}
              >
                <option value="">Not bound</option>
                {connections.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.name} ({connection.baseUrl})
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
          <Field
            label="Condition JSON"
            htmlFor="wh-condition"
            hint='Optional condition object, defaults to {}. Example: {"status":"sent"}'
          >
            <TextareaInput
              id="wh-condition"
              rows={2}
              className="mono-input"
              value={conditionJson}
              onChange={(event) => setConditionJson(event.target.value)}
              placeholder="{}"
            />
          </Field>
          <label className="checkbox-field">
            <input type="checkbox" checked={paused} onChange={(event) => setPaused(event.target.checked)} />
            <span className="checkbox-label">Create paused</span>
          </label>
        </form>
      </Modal>

      <Modal
        open={Boolean(deliveryFor)}
        onClose={() => setDeliveryFor(null)}
        title={deliveryFor ? `Enqueue delivery: ${deliveryFor.name}` : 'Enqueue delivery'}
        description="Stages an outbound delivery in queued status for the background worker. Paused subscriptions reject enqueue with 409."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeliveryFor(null)} disabled={enqueueMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="webhook-delivery-form" loading={enqueueMutation.isPending}>
              Enqueue delivery
            </Button>
          </>
        }
      >
        <form id="webhook-delivery-form" className="form-stack" onSubmit={submitDelivery} noValidate>
          {deliveryError ? <p className="field-error">{deliveryError}</p> : null}
          <Field label="Event type" htmlFor="wh-delivery-event" required>
            <SelectInput
              id="wh-delivery-event"
              value={deliveryEventType}
              onChange={(event) => setDeliveryEventType(event.target.value)}
            >
              {(deliveryFor?.events ?? []).map((eventType) => (
                <option key={eventType} value={eventType}>
                  {eventType}
                </option>
              ))}
              {deliveryFor && !deliveryFor.events.includes(deliveryEventType) ? (
                <option value={deliveryEventType}>{deliveryEventType}</option>
              ) : null}
            </SelectInput>
          </Field>
          <Field label="Payload JSON" htmlFor="wh-delivery-payload" required hint="Stored verbatim and signed when delivered.">
            <TextareaInput
              id="wh-delivery-payload"
              rows={8}
              className="mono-input"
              value={deliveryPayload}
              onChange={(event) => setDeliveryPayload(event.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
