import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Search } from 'lucide-react'
import { analyticsApi } from '../api/aurora'
import { Button, Card, EmptyState, ErrorBanner, PageHeader, Spinner, TextInput } from '../components/ui'
import { searchResultRoute } from '../lib/links'
import { titleCase } from '../lib/format'

const EXAMPLES = [
  'invoices over 1 lakh that are overdue',
  'Acme',
  'active projects',
  'leads',
  'vendors',
]

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const q = (searchParams.get('q') ?? '').trim()
  const [text, setText] = useState(q)

  useEffect(() => {
    setText(q)
  }, [q])

  const query = useQuery({
    queryKey: ['search', q],
    queryFn: () => analyticsApi.search(q),
    enabled: q.length > 0,
    retry: false,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const value = text.trim()
    if (!value) return
    setSearchParams({ q: value })
  }

  const results = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Universal search"
        subtitle="Find customers, contacts, leads, opportunities, projects, employees, vendors, invoices, payments and expenses."
      />
      <Card>
        <form onSubmit={submit} className="search-page-form">
          <Search size={18} aria-hidden="true" />
          <TextInput
            className="search-page-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Try “invoices over 1 lakh that are overdue”"
            aria-label="Search query"
          />
          <Button type="submit" disabled={!text.trim()}>
            Search
          </Button>
        </form>
        <div className="chip-row pad-top">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              className="chip"
              onClick={() => {
                setText(example)
                setSearchParams({ q: example })
              }}
            >
              {example}
            </button>
          ))}
        </div>
      </Card>
      {q ? (
        <Card title={`Results for “${q}”`} subtitle={query.data ? `${results.length} result(s)` : undefined}>
          {query.isLoading ? <Spinner label="Searching authorized records…" /> : null}
          {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}
          {query.isSuccess && results.length === 0 ? (
            <EmptyState
              icon={<Search size={22} />}
              title="No matches found"
              description="Try a broader term, a customer name, an invoice number or a natural-language filter such as “overdue invoices”."
            />
          ) : null}
          {results.length > 0 ? (
            <ul className="search-results">
              {results.map((item, index) => {
                const route = searchResultRoute(item)
                return (
                  <li key={`${item.objectName}-${item.recordId}-${index}`} className="search-result">
                    <div className="search-result-main">
                      <span className="search-result-type">{titleCase(item.objectName)}</span>
                      <strong className="search-result-title">{item.title}</strong>
                      <span className="search-result-sub">{item.subtitle}</span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!route}
                      onClick={() => {
                        if (route) navigate(route)
                      }}
                    >
                      Open <ArrowRight size={14} />
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </Card>
      ) : (
        <EmptyState
          icon={<Search size={22} />}
          title="Search across your workspace"
          description="Enter a customer, invoice number, project name or a natural-language filter to get started."
        />
      )}
    </div>
  )
}
