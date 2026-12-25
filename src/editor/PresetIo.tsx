import { Button, Dialog } from '@weasel-js/ui'
import { useState } from 'react'
import { type Repair, repairsOf } from '../preset/repairs'
import { getSample, SAMPLES } from '../preset/samples'
import { decodePreset, parsePreset } from '../preset/storage'
import type { Preset } from '../preset/types'

export type PresetIoProps = {
  preset: Preset
  onImport: (preset: Preset) => void
  /** Export writes the tricks out in full, so a locked editor cannot offer it. */
  showExport: boolean
}

/** The parts of a preset a locked editor doesn't admit to. */
const HIDDEN = new Set(['tricks', 'branches', 'spin'])

/** A file read for import and not yet loaded: one that can't be, or one that would lose something. */
type Held = { file: string } & ({ refused: string } | { preset: Preset; repairs: Repair[] })

export function PresetIo({ preset, onImport, showExport }: PresetIoProps) {
  const json = JSON.stringify(preset, null, 2)
  const [held, setHeld] = useState<Held | null>(null)

  const importFile = async (file: File) => {
    const decoded = decodePreset(await file.text())
    if ('refused' in decoded) return setHeld({ file: file.name, refused: decoded.refused })
    const { preset: read, authored } = decoded
    const repairs = repairsOf(authored, read).filter(
      ({ path }) => showExport || !HIDDEN.has(path[0]),
    )
    if (repairs.length > 0) setHeld({ file: file.name, preset: read, repairs })
    else onImport(read)
  }

  const href = `data:application/json;charset=utf-8,${encodeURIComponent(json)}`

  return (
    <div className="preset-io">
      {showExport ? (
        <a href={href} download={`wod-${preset.name}.json`}>
          Export
        </a>
      ) : null}
      <label className="preset-io__import">
        <span>Import</span>
        <input
          type="file"
          accept="application/json,.json"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (!file) return
            await importFile(file)
            event.target.value = ''
          }}
        />
      </label>
      <label className="preset-io__sample">
        <span>Sample</span>
        {/* Held at the placeholder: loading is the act, and a select that keeps
            the last one loaded reads as the wheel currently on screen. */}
        <select
          value=""
          onChange={(event) => {
            const sample = getSample(event.target.value)
            // Through the same parser an import takes, so a sample cannot ship
            // a shape the app would not accept from a file — and the editor
            // gets a copy of its own to edit rather than the module's.
            if (sample) onImport(parsePreset(JSON.stringify(sample.preset)))
          }}
        >
          <option value="">Load a sample…</option>
          {SAMPLES.map((sample) => (
            <option key={sample.id} value={sample.id}>
              {sample.name} — {sample.about}
            </option>
          ))}
        </select>
      </label>
      <Dialog
        open={held !== null}
        onOpenChange={(open) => {
          if (!open) setHeld(null)
        }}
        role="alertdialog"
        title={held && 'refused' in held ? 'Not imported' : 'Import with changes?'}
        footer={
          held && 'preset' in held ? (
            <>
              <Button onClick={() => setHeld(null)}>Cancel</Button>
              <Button
                onClick={() => {
                  onImport(held.preset)
                  setHeld(null)
                }}
              >
                Import anyway
              </Button>
            </>
          ) : (
            <Button onClick={() => setHeld(null)}>OK</Button>
          )
        }
      >
        {held && 'refused' in held ? (
          <p>
            Couldn’t read {held.file}. {held.refused}
          </p>
        ) : null}
        {held && 'preset' in held ? (
          <>
            <p>This editor can’t read all of {held.file}:</p>
            <ul>
              {held.repairs.map(({ path, what }) => (
                <li key={`${path.join('/')} ${what}`}>
                  <strong>{path.join(' › ')}</strong> {what}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Dialog>
    </div>
  )
}
