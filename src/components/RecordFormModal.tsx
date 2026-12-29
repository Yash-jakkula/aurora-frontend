import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { FieldDefinition, JsonObject, ObjectDefinition, RecordEnvelope } from '../api/types'
import { titleCase } from '../lib/format'
import { Button, CheckboxField, Field, SelectInput, TextInput, TextareaInput } from './ui'
import { Modal } from './Modal'

type FormValues = Record<string, string | boolean>

function initialValues(definition: ObjectDefinition, record?: RecordEnvelope | null): FormValues {
  const values: FormValues = {}
  for (const field of definition.fields) {
    const raw = record ? record.data[field.name] : field.defaultValue
    if (field.type === 'boolean') {
      values[field.name] = typeof raw === 'boolean' ? raw : raw === 'true'
    } else if (raw === null || raw === undefined) {
      values[field.name] = ''
    } else if (typeof raw === 'object') {
      values[field.name] = JSON.stringify(raw)
    } else {
      values[field.name] = String(raw)
    }
  }
  return values
}

function fieldLabel(field: FieldDefinition): string {
  return field.label?.trim() || titleCase(field.name)
}

function isLongField(field: FieldDefinition): boolean {
  return ['textarea', 'longtext', 'richtext', 'json', 'object', 'array'].includes(field.type.toLowerCase())
}

function optionsFor(field: FieldDefinition): string[] {
  return Array.isArray(field.options) ? field.options : []
}

function coerceValue(field: FieldDefinition, value: string | boolean): unknown {
  if (field.type === 'boolean') return Boolean(value)
  const text = String(value ?? '')
  if (!text.trim()) return undefined
  const type = field.type.toLowerCase()
  if (type === 'number' || type === 'currency' || type === 'decimal' || type === 'integer' || type === 'percent') {
    const numeric = Number(text)
    return Number.isFinite(numeric) ? numeric : text
  }
  if (type === 'json' || type === 'object' || type === 'array') {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  if (type === 'in' || type === 'multiselect') {
    return text
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
  }
  return text
}

export function RecordFormModal({
  open,
  onClose,
  definition,
  record,
  onSubmit,
  submitting,
}: {
  open: boolean
  onClose: () => void
  definition: ObjectDefinition
  record?: RecordEnvelope | null
  onSubmit: (values: JsonObject) => Promise<void> | void
  submitting?: boolean
}) {
  const editableFields = useMemo(
    () => definition.fields.filter((field) => !field.readOnly),
    [definition.fields],
  )
  const [values, setValues] = useState<FormValues>(() => initialValues(definition, record))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setValues(initialValues(definition, record))
      setErrors({})
      setFormError(null)
    }
  }, [open, definition, record])

  if (!open) return null

  const setValue = (name: string, value: string | boolean) => {
    setValues((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    for (const field of editableFields) {
      if (field.required) {
        const value = values[field.name]
        if (field.type === 'boolean' ? value !== true : !String(value ?? '').trim()) {
          nextErrors[field.name] = `${fieldLabel(field)} is required.`
        }
      }
      if (['json', 'object', 'array'].includes(field.type.toLowerCase()) && String(values[field.name] ?? '').trim()) {
        try {
          JSON.parse(String(values[field.name]))
        } catch {
          nextErrors[field.name] = 'Enter valid JSON.'
        }
      }
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Please fix the highlighted fields.')
      return
    }
    setFormError(null)
    const payload: JsonObject = {}
    for (const field of editableFields) {
      const coerced = coerceValue(field, values[field.name] ?? '')
      if (coerced !== undefined) {
        payload[field.name] = coerced as JsonObject[string]
      } else if (record && field.type !== 'boolean') {
        payload[field.name] = null
      }
    }
    try {
      await onSubmit(payload)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save record.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={record ? `Edit ${definition.label}` : `New ${definition.label}`}
      description={record ? `Record ${record.id}` : `Create a ${definition.label.toLowerCase()} in ${definition.developerName}.`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="record-form" loading={submitting}>
            {record ? 'Save changes' : `Create ${definition.label.toLowerCase()}`}
          </Button>
        </>
      }
    >
      <form id="record-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <p className="field-error" role="alert">
            {formError}
          </p>
        ) : null}
        {editableFields.length === 0 ? (
          <p className="muted">This object has no editable fields.</p>
        ) : null}
        <div className="form-grid-2">
          {editableFields.map((field) => {
            const id = `record-field-${field.name}`
            const value = values[field.name] ?? ''
            const label = fieldLabel(field)
            if (field.type === 'boolean') {
              return (
                <div key={field.name} className="field-span-2">
                  <CheckboxField
                    label={label}
                    checked={Boolean(value)}
                    onChange={(checked) => setValue(field.name, checked)}
                  />
                </div>
              )
            }
            if (optionsFor(field).length > 0) {
              return (
                <Field key={field.name} label={label} htmlFor={id} required={field.required} error={errors[field.name]}>
                  <SelectInput
                    id={id}
                    value={String(value)}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  >
                    <option value="">Select {label.toLowerCase()}…</option>
                    {optionsFor(field).map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </SelectInput>
                </Field>
              )
            }
            if (isLongField(field)) {
              return (
                <Field
                  key={field.name}
                  label={label}
                  htmlFor={id}
                  required={field.required}
                  error={errors[field.name]}
                  className="field-span-2"
                  hint={field.type.toLowerCase() === 'json' ? 'Enter valid JSON.' : undefined}
                >
                  <TextareaInput
                    id={id}
                    rows={4}
                    value={String(value)}
                    onChange={(event) => setValue(field.name, event.target.value)}
                  />
                </Field>
              )
            }
            const type = field.type.toLowerCase()
            const inputType =
              type === 'number' || type === 'currency' || type === 'decimal' || type === 'integer' || type === 'percent'
                ? 'number'
                : type === 'date'
                  ? 'date'
                  : type === 'email'
                    ? 'email'
                    : type === 'url'
                      ? 'url'
                      : 'text'
            return (
              <Field
                key={field.name}
                label={label}
                htmlFor={id}
                required={field.required}
                error={errors[field.name]}
                hint={
                  ['relation', 'user', 'lookup'].includes(type)
                    ? `${field.relatedObject ? `Related to ${field.relatedObject}. ` : ''}Enter the related record or user id.`
                    : undefined
                }
              >
                <TextInput
                  id={id}
                  type={inputType}
                  step={inputType === 'number' ? 'any' : undefined}
                  value={String(value)}
                  onChange={(event) => setValue(field.name, event.target.value)}
                  aria-invalid={Boolean(errors[field.name])}
                />
              </Field>
            )
          })}
        </div>
      </form>
    </Modal>
  )
}

export { fieldLabel, isLongField }
