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
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { handleServerError } from '@/lib/handle-server-error'

import {
  PromptInput,
  PromptInputProvider,
  usePromptInputController,
  PromptInputTextarea,
  PromptInputAttachments,
  type PromptInputProps,
} from '../prompt-input'

const revoke = vi.fn()
const fetchFile = vi.fn()
beforeEach(() => {
  let count = 0
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: () => `blob:test-${++count}`,
      revokeObjectURL: revoke,
    })
  )
  vi.stubGlobal('fetch', fetchFile)
  fetchFile.mockImplementation(async () => ({
    ok: true,
    blob: async () => new Blob(['abc'], { type: 'text/plain' }),
  }))
  vi.spyOn(toast, 'error').mockReturnValue('notice')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  revoke.mockReset()
  fetchFile.mockReset()
})

function compose(submit: PromptInputProps['onSubmit'], provider = false) {
  const form = (
    <PromptInput onSubmit={submit} multiple>
      <PromptInputTextarea />
      <PromptInputAttachments>
        {(file) => <span>{file.filename}</span>}
      </PromptInputAttachments>
      <button type='submit'>Send</button>
    </PromptInput>
  )
  const view = render(
    provider ? <PromptInputProvider>{form}</PromptInputProvider> : form
  )
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'draft' } })
  const upload = (name: string) =>
    fireEvent.change(screen.getByLabelText('Upload files'), {
      target: { files: [new File(['abc'], name)] },
    })
  return {
    input,
    upload,
    send: () => fireEvent.click(screen.getByRole('button')),
    unmount: view.unmount,
  }
}

it.each([false, true])(
  'keeps edits and new files and prevents duplicate requests with provider %s',
  async (provider) => {
    let finish: () => void = () => {}
    const promise = new Promise<void>((resolve) => {
      finish = resolve
    })
    const submit = vi.fn(() => promise)
    const { input, send, upload, unmount } = compose(submit, provider)
    upload('a.txt')
    upload('b.txt')
    expect(revoke).not.toHaveBeenCalled()
    send()
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    expect(submit).toHaveBeenCalledWith(
      {
        text: 'draft',
        files: [
          expect.objectContaining({
            filename: 'a.txt',
            url: 'data:text/plain;base64,YWJj',
          }),
          expect.objectContaining({
            filename: 'b.txt',
            url: 'data:text/plain;base64,YWJj',
          }),
        ],
      },
      expect.anything()
    )
    fireEvent.change(input, { target: { value: 'next' } })
    upload('next.txt')
    await act(async () => {
      finish()
      await promise
    })
    expect(input).toHaveValue('next')
    expect(screen.getByText('next.txt')).toBeVisible()
    expect(screen.queryByText('a.txt')).toBeNull()
    expect(revoke.mock.calls).toEqual([['blob:test-1'], ['blob:test-2']])
    unmount()
    expect(revoke).toHaveBeenLastCalledWith('blob:test-3')
  }
)

it.each(['fetch', 'http', 'error', 'abort', 'invalid'])(
  'keeps the whole message and retries after a partial %s failure',
  async (failure) => {
    const submit = vi.fn()
    const { input, upload, send } = compose(submit)
    upload('a.txt')
    upload('b.txt')
    if (failure === 'fetch') {
      fetchFile.mockRejectedValueOnce(new Error('private detail'))
    } else if (failure === 'http') {
      fetchFile.mockResolvedValueOnce({ ok: false })
    } else {
      vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementationOnce(
        function (this: FileReader) {
          this.dispatchEvent(
            new ProgressEvent(failure === 'invalid' ? 'load' : failure)
          )
          this.dispatchEvent(new ProgressEvent('loadend'))
        }
      )
    }
    send()
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to read attachments. Please try again.'
      )
    )
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(submit).not.toHaveBeenCalled()
    expect(input).toHaveValue('draft')
    expect(screen.getByText('a.txt')).toBeVisible()
    expect(revoke).not.toHaveBeenCalled()
    send()
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    expect(input).toHaveValue('')
    expect(revoke).toHaveBeenCalledTimes(2)
  }
)

it.each(['throw', 'reject', 'reported'])(
  'preserves text and allows retry after submit failure %s',
  async (mode) => {
    const error = new Error('private detail')
    const submit = vi.fn().mockImplementationOnce(() => {
      if (mode === 'throw') throw error
      if (mode === 'reported') {
        handleServerError(error, undefined, { title: 'already shown' })
      }
      return Promise.reject(error)
    })
    const { input, send } = compose(submit)
    await act(async () => {
      send()
    })
    expect(input).toHaveValue('draft')
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith(
      mode === 'reported'
        ? 'already shown'
        : 'Failed to send message. Please try again.'
    )
    await act(async () => {
      send()
    })
    expect(submit).toHaveBeenCalledTimes(2)
    expect(input).toHaveValue('')
  }
)

it('clears submitted provider text and files when the form unmounts before success', async () => {
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const submit = vi.fn(() => pending)
  const editor = (open: boolean) => (
    <PromptInputProvider initialInput='draft'>
      {open && (
        <PromptInput onSubmit={submit}>
          <PromptInputTextarea />
          <PromptInputAttachments>
            {(file) => <span>{file.filename}</span>}
          </PromptInputAttachments>
        </PromptInput>
      )}
    </PromptInputProvider>
  )
  const view = render(editor(true))
  fireEvent.change(screen.getByLabelText('Upload files'), {
    target: { files: [new File(['abc'], 'sent.txt')] },
  })
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
  await waitFor(() => expect(submit).toHaveBeenCalledOnce())
  view.rerender(editor(false))
  await act(async () => {
    finish()
    await pending
  })
  view.rerender(editor(true))
  expect(screen.getByRole('textbox')).toHaveValue('')
  expect(screen.queryByText('sent.txt')).toBeNull()
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:test-1')
})

function ReplaceDraft() {
  const { textInput } = usePromptInputController()
  return (
    <button type='button' onClick={() => textInput.setInput('replacement')}>
      Replace
    </button>
  )
}
it('preserves a provider draft set programmatically during submission', async () => {
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  render(
    <PromptInputProvider initialInput='first'>
      <ReplaceDraft />
      <PromptInput onSubmit={() => pending}>
        <PromptInputTextarea />
      </PromptInput>
    </PromptInputProvider>
  )
  const input = screen.getByRole('textbox')
  await act(async () => {
    fireEvent.keyDown(input, { key: 'Enter' })
  })
  fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
  await act(async () => {
    finish()
    await pending
  })
  expect(input).toHaveValue('replacement')
})
