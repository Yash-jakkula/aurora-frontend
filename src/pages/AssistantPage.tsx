import { useSearchParams } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { AskPanel } from '../components/AskPanel'
import { Card, Notice, PageHeader } from '../components/ui'

const CAPABILITIES = [
  ['Receivables', 'Which invoices are still unpaid and how much is outstanding?'],
  ['Overdue invoices', 'Which invoices are past due and what do they owe?'],
  ['Top customers', 'Which customers contribute the most revenue?'],
  ['Project profitability', 'How do project budgets compare with billed milestones?'],
  ['Expense trend', 'How are expenses trending over time?'],
  ['Payables', 'How much do we owe vendors?'],
  ['Active projects', 'Which projects are currently active?'],
  ['Sales pipeline', 'What open opportunities make up the pipeline?'],
]

export function AssistantPage() {
  const [searchParams] = useSearchParams()
  const initialQuestion = searchParams.get('q') ?? undefined

  return (
    <div className="page-stack">
      <PageHeader
        title="Ask Aurora"
        subtitle="Natural-language business questions answered from authorized finance and relationship data. Read-only by design."
      />
      <Card>
        <AskPanel initialQuestion={initialQuestion} autoAsk={Boolean(initialQuestion)} />
      </Card>
      <div className="two-col">
        <Card title="Supported questions" subtitle="Answers respect tenant isolation and your permissions.">
          <ul className="capability-list">
            {CAPABILITIES.map(([title, description]) => (
              <li key={title}>
                <Sparkles size={15} aria-hidden="true" />
                <div>
                  <strong>{title}</strong>
                  <span>{description}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="How answers work">
          <Notice tone="info" title="Facts first">
            Answers come from deterministic finance and record calculations. Optional inference is shown separately when
            present, so you can always tell what was calculated from what was suggested.
          </Notice>
          <ul className="bullet-list pad-top">
            <li>Questions never mutate data.</li>
            <li>Unauthorized sources are excluded or surface a clear permission error.</li>
            <li>Source links take you to the underlying invoices, records or dashboards.</li>
            <li>The universal command bar can also route questions and navigation (Ctrl/Cmd + K).</li>
          </ul>
        </Card>
      </div>
    </div>
  )
}
