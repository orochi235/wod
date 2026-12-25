import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PRESET } from '../preset/defaults'
import { getSample } from '../preset/samples'
import { PresetIo } from './PresetIo'

describe('PresetIo', () => {
  it('offers a download link carrying the preset as JSON', () => {
    render(<PresetIo preset={DEFAULT_PRESET} onImport={vi.fn()} showExport={true} />)
    const link = screen.getByRole('link', { name: /export/i })
    expect(link).toHaveAttribute('download', 'wod-standup.json')
    expect(link.getAttribute('href')).toContain('application/json')
  })

  it('drops the download link, but not import, when export is withheld', () => {
    render(<PresetIo preset={DEFAULT_PRESET} onImport={vi.fn()} showExport={false} />)
    expect(screen.queryByRole('link', { name: /export/i })).not.toBeInTheDocument()
    expect(screen.getByLabelText(/import/i)).toBeInTheDocument()
  })

  it('imports a valid file through the defensive parser', async () => {
    const onImport = vi.fn()
    render(<PresetIo preset={DEFAULT_PRESET} onImport={onImport} showExport={true} />)
    const file = new File([JSON.stringify({ ...DEFAULT_PRESET, name: 'beer' })], 'p.json', {
      type: 'application/json',
    })
    await userEvent.upload(screen.getByLabelText(/import/i), file)
    await waitFor(() => expect(onImport).toHaveBeenCalled())
    expect(onImport.mock.calls[0][0].name).toBe('beer')
  })

  const importing = async (content: string, showExport = true) => {
    const onImport = vi.fn()
    render(<PresetIo preset={DEFAULT_PRESET} onImport={onImport} showExport={showExport} />)
    const file = new File([content], 'p.json', { type: 'application/json' })
    await userEvent.upload(screen.getByLabelText(/import/i), file)
    return onImport
  }

  it('refuses a file it cannot read, saying why, and leaves the show alone', async () => {
    const onImport = await importing('{not json')
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Couldn’t read p.json. It isn’t JSON.')
    await userEvent.click(screen.getByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onImport).not.toHaveBeenCalled()
  })

  it('lists what a file would lose, and loads it only when told to', async () => {
    const onImport = await importing(JSON.stringify({ ...DEFAULT_PRESET, theme: 'neon' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('theme left out: "neon"')
    expect(onImport).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Import anyway' }))
    expect(onImport).toHaveBeenCalledWith(DEFAULT_PRESET)
  })

  it('drops the file on Cancel', async () => {
    const onImport = await importing(JSON.stringify({ ...DEFAULT_PRESET, theme: 'neon' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(onImport).not.toHaveBeenCalled()
  })

  it('says nothing of tricks in a locked editor', async () => {
    const tricks = [{ id: 't1', name: 'Rig it', recipe: 'gone', params: {}, enabled: true }]
    const onImport = await importing(JSON.stringify({ ...DEFAULT_PRESET, tricks }), false)
    await waitFor(() => expect(onImport).toHaveBeenCalled())
    expect(screen.queryByText(/Rig it/)).not.toBeInTheDocument()
  })

  it('loads a sample, and hands over a copy of it', async () => {
    const onImport = vi.fn()
    render(<PresetIo preset={DEFAULT_PRESET} onImport={onImport} showExport={true} />)

    await userEvent.selectOptions(screen.getByLabelText(/sample/i), 'cash-wheel')

    const loaded = onImport.mock.calls[0][0]
    expect(loaded.name).toBe('cash wheel')
    expect(loaded.segments).toHaveLength(24)
    // The module's own object would be edited in place by whatever comes next.
    expect(loaded).not.toBe(getSample('cash-wheel')?.preset)
  })

  it('comes back to the placeholder, so the select never names the live wheel', async () => {
    render(<PresetIo preset={DEFAULT_PRESET} onImport={vi.fn()} showExport={true} />)
    const select = screen.getByLabelText(/sample/i)

    await userEvent.selectOptions(select, 'cash-wheel')

    expect(select).toHaveValue('')
  })
})
