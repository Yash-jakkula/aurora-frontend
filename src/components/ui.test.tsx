import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '../api/client'
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  CopyButton,
  EmptyState,
  ErrorBanner,
  Field,
  JsonBlock,
  Notice,
  PageHeader,
  StatusBadge,
  TabBar,
  TextInput,
} from './ui'
import { ConfirmDialog, Modal } from './Modal'
import { ErrorBoundary } from './ErrorBoundary'

describe('UI primitives', () => {
  it('renders button states and handles clicks', async () => {
    const onClick = vi.fn()
    const { rerender } = render(
      <Button onClick={onClick} loading>
        Save
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()

    rerender(<Button onClick={onClick}>Save</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders headers, cards, fields and badges', () => {
    render(
      <div>
        <PageHeader title="Invoices" subtitle="Manage billing" actions={<button type="button">New</button>} />
        <Card title="Summary" subtitle="This month">
          <Field label="Name" htmlFor="name" error="Required" required hint="Legal name">
            <TextInput id="name" />
          </Field>
        </Card>
        <Badge tone="success">Active</Badge>
        <StatusBadge status="pending" />
        <StatusBadge status={null} />
      </div>,
    )
    expect(screen.getByRole('heading', { name: 'Invoices', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Summary', level: 2 })).toBeInTheDocument()
    expect(screen.getByLabelText(/Name/)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Required')
    expect(screen.getByText('Active')).toHaveClass('badge-success')
    expect(screen.getByText('Pending')).toHaveClass('badge-warning')
  })

  it('renders error banners with role-specific hints and retry', async () => {
    const onRetry = vi.fn()
    render(<ErrorBanner error={new ApiError(403, 'Forbidden')} onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Forbidden')
    expect(screen.getByText(/does not include the permission/i)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /retry/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('renders empty state, notices and JSON blocks', () => {
    render(
      <div>
        <EmptyState title="Nothing here" description="Create one to get started" action={<a href="/new">New</a>} />
        <Notice tone="warning" title="Heads up">
          Careful
        </Notice>
        <JsonBlock value={{ a: 1 }} />
        <JsonBlock value="raw text" />
      </div>,
    )
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument()
    expect(screen.getByText('Heads up')).toBeInTheDocument()
    expect(screen.getByText(/"a": 1/)).toBeInTheDocument()
    expect(screen.getByText('raw text')).toBeInTheDocument()
  })

  it('switches tabs and toggles checkboxes', async () => {
    const onChange = vi.fn()
    const renderTabs = () =>
      render(
        <TabBar
          tabs={[
            { id: 'one', label: 'One', count: 2 },
            { id: 'two', label: 'Two' },
          ]}
          value="one"
          onChange={onChange}
        />,
      )
    const first = renderTabs()
    expect(screen.getByRole('tab', { name: /One/ })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('tab', { name: 'Two' }))
    expect(onChange).toHaveBeenCalledWith('two')
    first.unmount()

    const onToggle = vi.fn()
    render(
      <CheckboxField label="Accept terms" hint="Required" checked={false} onChange={onToggle} />,
    )
    await userEvent.click(screen.getByRole('checkbox', { name: 'Accept terms' }))
    expect(onToggle).toHaveBeenCalledWith(true)
  })

  it('copies text using the clipboard API', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<CopyButton value="copy-me" label="Copy link" />)
    await userEvent.click(screen.getByRole('button', { name: /copy link/i }))
    expect(writeText).toHaveBeenCalledWith('copy-me')
    expect(await screen.findByRole('button', { name: /copied/i })).toBeInTheDocument()
  })
})

describe('Modal and ConfirmDialog', () => {
  it('renders dialog with title, closes by Escape and backdrop', async () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <Modal open onClose={onClose} title="Details" description="Extra context" footer={<button type="button">Done</button>}>
        Content
      </Modal>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Details' })
    expect(dialog).toHaveTextContent('Content')
    expect(document.body.style.overflow).toBe('hidden')
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }))
    expect(onClose).toHaveBeenCalledTimes(2)

    rerender(
      <Modal open onClose={onClose} title="Details">
        Content
      </Modal>,
    )
    await userEvent.click(screen.getByRole('presentation'))
    expect(onClose).toHaveBeenCalledTimes(3)

    rerender(
      <Modal open={false} onClose={onClose} title="Details">
        Content
      </Modal>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders confirm dialog actions and busy state', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    const { rerender } = render(
      <ConfirmDialog
        open
        title="Delete record?"
        message="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )
    expect(screen.getByRole('dialog', { name: 'Delete record?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)

    rerender(
      <ConfirmDialog
        open
        title="Delete record?"
        message="This cannot be undone."
        busy
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )
    expect(screen.getByRole('button', { name: /working/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
})

describe('ErrorBoundary', () => {
  it('shows a fallback when a child throws', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function Boom(): never {
      throw new Error('Exploded')
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByText('Exploded')).toBeInTheDocument()
    consoleSpy.mockRestore()
  })

  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('All good')).toBeInTheDocument()
  })
})
