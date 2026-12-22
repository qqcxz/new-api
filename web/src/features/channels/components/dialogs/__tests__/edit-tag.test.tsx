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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { ChannelsProvider, useChannels } from '../../channels-provider'
import { EditTagDialog } from '../edit-tag-dialog'

function TagEditor({ open }: { open: boolean }) {
  const { setCurrentTag } = useChannels()
  useEffect(() => setCurrentTag('original'), [setCurrentTag])
  return <EditTagDialog open={open} onOpenChange={vi.fn()} />
}
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  vi.restoreAllMocks()
})
it('fills late models without overwriting the edited name and resets after closing', async () => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/channel/tag/models') return new Promise(() => {})
    return { data: { success: true, data: [] } }
  })
  const editor = (open: boolean) => (
    <QueryClientProvider client={client}>
      <ChannelsProvider>
        <TagEditor open={open} />
      </ChannelsProvider>
    </QueryClientProvider>
  )
  const view = render(editor(true))
  const name = await screen.findByLabelText(/Tag Name/)
  fireEvent.change(name, { target: { value: 'edited' } })
  act(() => {
    client.setQueryData(['tag-models', 'original'], {
      success: true,
      data: 'alpha',
    })
  })
  await screen.findByText(/alpha/)
  expect(name).toHaveValue('edited')
  fireEvent.click(screen.getByText(/alpha/))
  act(() => {
    client.setQueryData(['tag-models', 'original'], {
      success: true,
      data: 'beta',
    })
  })
  await act(async () => {
    await client.cancelQueries({ queryKey: ['tag-models'] })
  })
  expect(screen.queryByText(/beta/)).toBeNull()
  view.rerender(editor(false))
  view.rerender(editor(true))
  expect(await screen.findByLabelText(/Tag Name/)).toHaveValue('original')
  view.unmount()
  client.clear()
})
