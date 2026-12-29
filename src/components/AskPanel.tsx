import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { analyticsApi } from '../api/aurora'
import { errorMessage } from '../api/client'
import type { AnalyticsAnswer } from '../api/types'
import { formatMoney, formatNumber } from '../lib/format'
import { toAppRoute } from '../lib/links'
import { Badge, Button, ErrorBanner, TextInput } from './ui'

const SUGGESTIONS = [
  'Which invoices are overdue?',
  'What are my receivables?',
  'Who are my top customers?',
  'What is my sales pipeline?',
  'Which projects are active?',
  'What are my payables?',
  'Show my expense trend',
  'What is project profitability?',
]

export function AskPanel({
  initialQuestion,
  autoAsk = false,
  compact = false,
}: {
  initialQuestion?: string
  autoAsk?: boolean
  compact?: boolean
}) {
  const [question, setQuestion] = useState(initialQuestion ?? '')
  const [answer, setAnswer] = useState<AnalyticsAnswer | null>(null)
  const [error, setError] = useState<unknown>(null)
  const autoRan = useRef(false)

  const mutation = useMutation({
    mutationFn: (value: string) => analyticsApi.ask({ question: value }),
    onSuccess: (data) => {
      setAnswer(data)
      setError(null)
    },
    onError: (err) => {
      setAnswer(null)
      setError(err)
    },
  })

  const ask = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return
    mutation.mutate(trimmed)
  }

  useEffect(() => {
    if (initialQuestion !== undefined) setQuestion(initialQuestion)
  }, [initialQuestion])

  useEffect(() => {
    if (!autoAsk || autoRan.current) return
    const value = (initialQuestion ?? '').trim()
    if (!value) return
    autoRan.current = true
    mutation.mutate(value)
    // mutation.mutate is stable; this effect should run once for the incoming query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAsk, initialQuestion])

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    ask(question)
  }

  return (
    <div className={`ask-panel ${compact ? 'ask-panel-compact' : ''}`}>
      <form onSubmit={onSubmit} className="ask-form">
        <Sparkles size={18} aria-hidden="true" className="ask-icon" />
        <TextInput
          className="ask-input"
          placeholder="Ask a business question, e.g. which invoices are overdue?"
          aria-label="Ask Aurora a business question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button type="submit" loading={mutation.isPending} disabled={!question.trim()}>
          Ask
        </Button>
      </form>
      {!compact ? (
        <div className="chip-row ask-suggestions">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="chip"
              onClick={() => {
                setQuestion(suggestion)
                ask(suggestion)
              }}
              disabled={mutation.isPending}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      {mutation.isPending ? <p className="muted pad-top">Analysing your authorized finance and record data…</p> : null}
      {error ? (
        <div className="pad-top">
          <ErrorBanner error={error} />
        </div>
      ) : null}
      {answer ? (
        <article className="answer-card" aria-live="polite">
          <div className="answer-head">
            <Badge tone={answer.supported ? 'primary' : 'warning'}>{answer.intent}</Badge>
            {answer.value !== null && answer.value !== undefined ? (
              <span className="answer-value">
                {answer.metric?.toLowerCase().includes('receivable') ||
                answer.metric?.toLowerCase().includes('payable') ||
                answer.metric?.toLowerCase().includes('revenue') ||
                answer.metric?.toLowerCase().includes('profit') ||
                answer.metric?.toLowerCase().includes('expense')
                  ? formatMoney(answer.value)
                  : formatNumber(answer.value)}
              </span>
            ) : null}
          </div>
          <p className="answer-text">{answer.answer}</p>
          {!answer.supported ? (
            <p className="muted small">
              Try asking about receivables, overdue invoices, top customers, project profitability, expenses, payables,
              active projects or the sales pipeline.
            </p>
          ) : null}
          {answer.metric ? <p className="answer-meta">Metric: {answer.metric}</p> : null}
          {answer.links?.length ? (
            <div className="answer-links">
              <p className="answer-meta">Sources</p>
              <ul>
                {answer.links.map((link, index) => {
                  const route = toAppRoute(link.href)
                  return (
                    <li key={`${link.href}-${index}`}>
                      {route ? (
                        <a href={route} className="inline-link">
                          {link.label} <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="muted">{link.label}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
          {answer.inference ? (
            <details className="answer-inference">
              <summary>Optional inference</summary>
              <pre className="json-block">{JSON.stringify(answer.inference, null, 2)}</pre>
            </details>
          ) : null}
        </article>
      ) : null}
      {mutation.isError && !error ? <p className="field-error">{errorMessage(mutation.error)}</p> : null}
    </div>
  )
}
