import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CreditCard, Plus, Search } from 'lucide-react'
import { connectApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { CheckoutResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  KeyValue,
  Notice,
  PageHeader,
  SelectInput,
  TextInput,
} from '../../components/ui'
import { formatDateTime, formatMoney } from '../../lib/format'
import { ConnectNav } from './ConnectNav'

export function CheckoutsPage() {
  const auth = useAuth()
  const toast = useToast()
  const canManage = auth.can('connect.payments.manage')

  const [referenceId, setReferenceId] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState('INR')
  const [description, setDescription] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [created, setCreated] = useState<CheckoutResponse | null>(null)

  const [lookupId, setLookupId] = useState('')
  const [lookupError, setLookupError] = useState<unknown>(null)
  const [lookedUp, setLookedUp] = useState<CheckoutResponse | null>(null)

  const createMutation = useMutation({
    mutationFn: () =>
      connectApi.createCheckout({
        referenceId: referenceId.trim(),
        amount: Number(amount),
        currency: currency.trim().toUpperCase(),
        description: description.trim(),
      }),
    onSuccess: (checkout) => {
      setCreated(checkout)
      setCreateError(null)
      setLookupId(checkout.id)
      toast.success('Checkout created', `${checkout.provider} checkout ${checkout.checkoutId} for ${formatMoney(checkout.amount, checkout.currency)}.`)
    },
    onError: (error) => setCreateError(errorMessage(error)),
  })

  const lookupMutation = useMutation({
    mutationFn: () => connectApi.checkout(lookupId.trim()),
    onSuccess: (checkout) => {
      setLookedUp(checkout)
      setLookupError(null)
    },
    onError: (error) => {
      setLookedUp(null)
      setLookupError(error)
    },
  })

  const submitCreate = (event: FormEvent) => {
    event.preventDefault()
    if (!referenceId.trim()) {
      setCreateError('Reference id is required (for example an invoice or order id).')
      return
    }
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setCreateError('Amount must be a number greater than zero.')
      return
    }
    if (!currency.trim()) {
      setCreateError('Currency is required.')
      return
    }
    if (!description.trim()) {
      setCreateError('Description is required.')
      return
    }
    setCreateError(null)
    createMutation.mutate()
  }

  const submitLookup = (event: FormEvent) => {
    event.preventDefault()
    if (!lookupId.trim()) {
      setLookupError(new Error('Enter a checkout id to look up.'))
      return
    }
    setLookupError(null)
    lookupMutation.mutate()
  }

  if (!canManage) {
    return (
      <div className="page-stack">
        <PageHeader title="Payment checkouts" subtitle="Hosted checkout creation and status lookup through Connect." />
        <EmptyState
          icon={<CreditCard size={24} />}
          title="Payment checkouts require connect.payments.manage"
          description="Ask an Owner or Admin if you need to create or reconcile hosted checkouts."
        />
      </div>
    )
  }

  const renderCheckout = (checkout: CheckoutResponse) => (
    <div className="form-stack">
      <dl className="detail-list detail-list-grid">
        <KeyValue label="Aurora checkout id">
          <InlineCode>{checkout.id}</InlineCode>
        </KeyValue>
        <KeyValue label="Status">
          <Badge tone={checkout.status === 'captured' || checkout.status === 'paid' ? 'success' : 'warning'}>
            {checkout.status}
          </Badge>
        </KeyValue>
        <KeyValue label="Provider">{checkout.provider}</KeyValue>
        <KeyValue label="Provider checkout id">
          <InlineCode>{checkout.checkoutId}</InlineCode>
        </KeyValue>
        <KeyValue label="Amount">{formatMoney(checkout.amount, checkout.currency)}</KeyValue>
        <KeyValue label="Created">{formatDateTime(checkout.createdAt)}</KeyValue>
      </dl>
      <Field label="Checkout URL" htmlFor="checkout-url">
        <TextInput id="checkout-url" readOnly value={checkout.checkoutUrl} className="mono-input" />
      </Field>
      <div className="row-gap">
        <CopyButton value={checkout.checkoutUrl} label="Copy checkout URL" />
        <CopyButton value={checkout.id} label="Copy checkout id" />
        <a href={checkout.checkoutUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
          Open checkout
        </a>
      </div>
    </div>
  )

  return (
    <div className="page-stack">
      <PageHeader
        title="Payment checkouts"
        subtitle="Create a hosted checkout through the injected payment provider and reconcile by Aurora checkout id."
      />
      <ConnectNav />

      <Notice tone="info" title="Deterministic local payment provider">
        Checkout creation and lookup use the configured provider boundary. In this MVP the provider is a deterministic
        local stand-in that makes no outbound network call; no provider secret is returned.
      </Notice>

      <div className="two-col">
        <Card title="Create checkout" subtitle="Amount must be greater than zero. Currency is fixed on the checkout.">
          <form className="form-stack" onSubmit={submitCreate} noValidate>
            {createError ? <p className="field-error">{createError}</p> : null}
            <Field label="Reference id" htmlFor="checkout-ref" required hint="Caller reference, e.g. an invoice or order id.">
              <TextInput
                id="checkout-ref"
                value={referenceId}
                onChange={(event) => setReferenceId(event.target.value)}
                placeholder="INV-2026-001"
              />
            </Field>
            <div className="form-grid-2">
              <Field label="Amount" htmlFor="checkout-amount" required>
                <TextInput
                  id="checkout-amount"
                  type="number"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="1250"
                />
              </Field>
              <Field label="Currency" htmlFor="checkout-currency" required>
                <SelectInput
                  id="checkout-currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'].map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </SelectInput>
              </Field>
            </div>
            <Field label="Description" htmlFor="checkout-description" required>
              <TextInput
                id="checkout-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Annual subscription"
              />
            </Field>
            <div className="row-gap">
              <Button type="submit" icon={<Plus size={15} />} loading={createMutation.isPending}>
                Create checkout
              </Button>
            </div>
          </form>
        </Card>

        <Card title="Look up checkout" subtitle="Retrieve a stored checkout by its Aurora id.">
          <form className="form-stack" onSubmit={submitLookup} noValidate>
            <Field label="Aurora checkout id" htmlFor="checkout-lookup-id" required>
              <TextInput
                id="checkout-lookup-id"
                value={lookupId}
                onChange={(event) => setLookupId(event.target.value)}
                placeholder="Checkout UUID"
              />
            </Field>
            <div className="row-gap">
              <Button
                type="submit"
                variant="outline"
                icon={<Search size={15} />}
                loading={lookupMutation.isPending}
                disabled={!lookupId.trim()}
              >
                Look up checkout
              </Button>
            </div>
            {lookupError ? <ErrorBanner error={lookupError} /> : null}
          </form>
          {lookedUp ? (
            <div className="pad-top">
              <h3 className="section-title">Checkout status</h3>
              <div className="pad-top-xs">{renderCheckout(lookedUp)}</div>
            </div>
          ) : null}
        </Card>
      </div>

      {created ? (
        <Card
          title="Checkout created"
          subtitle={`Reference: ${referenceId || 'n/a'}`}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setCreated(null)}>
              Dismiss
            </Button>
          }
        >
          {renderCheckout(created)}
        </Card>
      ) : null}
    </div>
  )
}
