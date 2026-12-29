import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, ScrollText, Search } from 'lucide-react'
import { platformApi } from '../../api/aurora'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  InlineCode,
  PageHeader,
  SelectInput,
  Spinner,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { formatDateTime } from '../../lib/format'

const LIMITS = [50, 100, 250, 500]

export function AuditPage() {
  const [limit, setLimit] = useState(100)
  const [search, setSearch] = useState('')

  const query = useQuery({
    queryKey: ['platform', 'audit-events', limit],
    queryFn: () => platformApi.auditEvents(limit),
    retry: false,
  })

  const events = useMemo(() => query.data ?? [], [query.data])
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return events
    return events.filter(
      (event) =>
        event.action.toLowerCase().includes(term) ||
        event.objectType.toLowerCase().includes(term) ||
        event.actorId.toLowerCase().includes(term) ||
        (event.objectId ?? '').toLowerCase().includes(term),
    )
  }, [events, search])

  return (
    <div className="page-stack">
      <PageHeader
        title="Audit log"
        subtitle="Reverse-chronological tenant audit trail for configuration changes, records, invoices, payments, workflows, proposals and rollbacks."
        actions={
          <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
            Refresh
          </Button>
        }
      />

      <Card>
        <div className="toolbar-row">
          <div className="search-field-inline">
            <Search size={15} aria-hidden="true" />
            <TextInput
              aria-label="Filter audit events"
              placeholder="Filter by action, object type, actor or object id…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="row-gap">
            <label className="muted small" htmlFor="audit-limit">
              Show latest
            </label>
            <SelectInput
              id="audit-limit"
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
              className="select-inline"
            >
              {LIMITS.map((value) => (
                <option key={value} value={value}>
                  {value} events
                </option>
              ))}
            </SelectInput>
          </div>
        </div>
      </Card>

      {query.isLoading ? <Spinner label="Loading audit events…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card padded={false}>
        {query.isSuccess && events.length === 0 ? (
          <EmptyState
            icon={<ScrollText size={22} />}
            title="No audit events yet"
            description="Actions performed in this organisation will be recorded here automatically."
          />
        ) : null}
        {query.isSuccess && events.length > 0 && filtered.length === 0 ? (
          <EmptyState
            icon={<Search size={22} />}
            title="No matching events"
            description={`No audit event matches “${search}”.`}
            action={
              <Button variant="outline" onClick={() => setSearch('')}>
                Clear filter
              </Button>
            }
          />
        ) : null}
        {filtered.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Occurred</th>
                  <th>Action</th>
                  <th>Object type</th>
                  <th>Object id</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((event) => (
                  <tr key={event.id}>
                    <td className="nowrap">{formatDateTime(event.occurredAt)}</td>
                    <td>
                      <Badge tone="info">{event.action}</Badge>
                    </td>
                    <td>
                      <InlineCode>{event.objectType}</InlineCode>
                    </td>
                    <td className="small">{event.objectId ? <InlineCode>{event.objectId}</InlineCode> : '—'}</td>
                    <td className="small">
                      <InlineCode>{event.actorId}</InlineCode>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>
      <p className="muted small">
        Showing {filtered.length} of {events.length} event(s); the API clamps the limit between 1 and 500.
      </p>
    </div>
  )
}
