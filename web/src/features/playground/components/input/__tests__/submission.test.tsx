/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { act, fireEvent, render, screen } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import {
  DEFAULT_CONFIG,
  DEFAULT_PARAMETER_ENABLED,
} from '@/features/playground/constants'

import { PlaygroundInput } from '../playground-input'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function renderInput(submit: (text: string) => void, hasModels = true) {
  render(
    <TooltipProvider>
      <PlaygroundInput
        config={DEFAULT_CONFIG}
        models={hasModels ? [{ value: 'm', label: 'm' }] : []}
        modelValue={hasModels ? 'm' : ''}
        groups={[]}
        groupValue=''
        onGroupChange={vi.fn()}
        onModelChange={vi.fn()}
        onConfigChange={vi.fn()}
        parameterEnabled={DEFAULT_PARAMETER_ENABLED}
        onParameterEnabledChange={vi.fn()}
        onSubmit={submit}
      />
    </TooltipProvider>
  )
  return screen.getByPlaceholderText('Ask anything')
}

it.each(['drop', 'paste'])(
  'rejects a file on %s without blocking the text message',
  async (action) => {
    const submit = vi.fn()
    const notify = vi.spyOn(toast, 'info').mockReturnValue('notice')
    const createObjectURL = vi.fn(() => 'blob:unavailable')
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, {
        createObjectURL,
        revokeObjectURL: vi.fn(),
      })
    )
    const input = renderInput(submit)
    fireEvent.change(input, { target: { value: 'draft' } })
    const file = new File(['abc'], 'sample.txt')
    if (action === 'drop') {
      fireEvent.drop(input, {
        dataTransfer: { types: ['Files'], files: [file] },
      })
    } else {
      fireEvent.paste(input, {
        clipboardData: { items: [{ kind: 'file', getAsFile: () => file }] },
      })
    }
    expect(notify).toHaveBeenCalledWith('Attachments not supported')
    expect(createObjectURL).not.toHaveBeenCalled()
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' })
    })
    expect(submit).toHaveBeenCalledWith('draft')
    expect(input).toHaveValue('')
  }
)

it('keeps edits made while the submitted playground text is pending', async () => {
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const submit = vi.fn(() => pending)
  const input = renderInput(submit)
  fireEvent.change(input, { target: { value: 'draft' } })
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.change(input, { target: { value: 'replacement' } })
  })
  expect(submit).toHaveBeenCalledWith('draft')
  expect(input).toHaveValue('replacement')
  await act(async () => {
    finish()
    await pending
  })
  expect(input).toHaveValue('replacement')
})

it('does not submit with Enter when the model list is empty', async () => {
  const submit = vi.fn()
  const input = renderInput(submit, false)
  fireEvent.change(input, { target: { value: 'draft' } })
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter' })
  })
  expect(submit).not.toHaveBeenCalled()
  expect(input).toHaveValue('draft')
})
