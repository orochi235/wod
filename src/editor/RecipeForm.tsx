import { PropertyField, PropertyList, PropertyRow } from '@weasel-js/labkit'
import type { Field } from '../form/fields'
import { SELECTOR_TOKENS, type SelectorToken } from '../tricks/targets'
import type { TrickParams } from '../tricks/types'
import type { Segment } from '../wheel/types'
import { FontField } from './FontField'
import { PartsField } from './PartsField'
import { SliderField } from './SliderField'

/**
 * Operator-facing wording. The tokens themselves are internal.
 *
 * The roster labels say "wedge", not "everyone in the meeting": `composeBase`
 * skips excluded items and lets a static wedge claim a feed id first, so a
 * selector reaches the wedges a feed produced, not every attendee. Promising
 * the latter would surprise anyone who had just excluded someone.
 */
const SELECTOR_LABELS: Record<SelectorToken, string> = {
  '@all': 'Everything on the wheel',
  '@static': 'All authored wedges',
  '@external': 'All roster wedges',
  '@computed': 'All trick wedges',
  '@randomExternal': 'One random roster wedge',
}

function firstNumber(...values: unknown[]): number | undefined {
  return values.find((value) => typeof value === 'number' && Number.isFinite(value)) as
    | number
    | undefined
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value) => typeof value === 'string') as string | undefined
}

export type RecipeFormProps = {
  fields: Field[]
  params: TrickParams
  /** What each param runs as while `params` leaves it out, so its control shows that value. */
  defaults: TrickParams
  segments: Segment[]
  onChange: (params: TrickParams) => void
}

export function RecipeForm({ fields, params, defaults, segments, onChange }: RecipeFormProps) {
  const set = (key: string, value: unknown) => onChange({ ...params, [key]: value })

  const row = (field: Field) => {
    const value = params[field.key]
    const fallback = defaults[field.key]

    switch (field.kind) {
      case 'slider':
        return (
          <SliderField
            key={field.key}
            label={field.label}
            min={field.min}
            max={field.max}
            step={field.step}
            value={firstNumber(value, fallback) ?? field.min}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'number':
        return (
          <PropertyField
            kind="number"
            key={field.key}
            label={field.label}
            min={field.min}
            max={field.max}
            value={firstNumber(value, fallback) ?? 0}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'color':
        return (
          <PropertyField
            kind="color"
            key={field.key}
            label={field.label}
            value={firstString(value, fallback) || '#888888'}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'text':
        return (
          <PropertyField
            kind="string"
            key={field.key}
            label={field.label}
            value={firstString(value, fallback) ?? ''}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'font':
        return (
          <FontField
            key={field.key}
            label={field.label}
            value={firstString(value, fallback) || undefined}
            onChange={(next) => set(field.key, next ?? '')}
          />
        )
      case 'toggle':
        return (
          <PropertyField
            kind="boolean"
            key={field.key}
            label={field.label}
            value={(value ?? fallback) === true}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'select':
        return (
          <PropertyField
            kind="enum"
            key={field.key}
            label={field.label}
            options={field.options}
            value={firstString(value, fallback) ?? field.options[0]?.value ?? ''}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'segment':
        return (
          <PropertyField
            kind="enum"
            key={field.key}
            label={field.label}
            // The empty choice is not padding: '' is what an unchosen field
            // holds, and without a matching option the browser would show the
            // first wedge while the params still said nothing was picked.
            options={[
              { value: '', label: 'Choose a wedge…' },
              ...segments.map((segment) => ({ value: segment.id, label: segment.label })),
            ]}
            value={typeof value === 'string' ? value : ''}
            onChange={(next) => set(field.key, next)}
          />
        )
      case 'segments':
        // No labkit multi-select exists. PropertyRow still provides the label
        // association and the panel's row styling.
        return (
          <PropertyRow key={field.key} label={field.label}>
            <select
              multiple
              value={Array.isArray(value) ? (value as string[]) : []}
              onChange={(event) =>
                set(
                  field.key,
                  [...event.target.selectedOptions].map((option) => option.value),
                )
              }
            >
              {/* Grouped so a wedge someone labeled "Everything" cannot be
                  mistaken for the selector of nearly the same name. */}
              <optgroup label="Selectors">
                {SELECTOR_TOKENS.map((token) => (
                  <option key={token} value={token}>
                    {SELECTOR_LABELS[token]}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Wedges">
                {segments.map((segment) => (
                  <option key={segment.id} value={segment.id}>
                    {segment.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </PropertyRow>
        )
      case 'parts':
        return (
          <PartsField
            key={field.key}
            label={field.label}
            max={field.max}
            value={value}
            onChange={(next) => set(field.key, next)}
          />
        )
    }
  }

  return <PropertyList pack="pairs">{fields.map(row)}</PropertyList>
}
