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
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import { AccountBindings } from '../account-bindings'

afterEach(() => {
  cleanup()
  useAuthStore.getState().auth.reset()
  vi.restoreAllMocks()
})
it('isolates account bindings after switching users while a lookup is pending', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    custom_oauth_providers: [{ id: 5, name: 'Example', slug: 'example' }],
  })
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const response = (value: string) => ({
    data: {
      success: true,
      data: [{ provider_id: 5, provider_user_id: value }],
    },
  })
  vi.spyOn(api, 'get')
    .mockImplementationOnce(async () => {
      await pending
      return response('old-binding')
    })
    .mockResolvedValue(response('current-binding'))
  const account = (id: number) => ({
    id,
    username: 'member',
    role: 1,
    display_name: 'member',
    group: 'default',
    quota: 0,
    used_quota: 0,
    request_count: 0,
    status: 1,
    aff_count: 0,
    aff_quota: 0,
    aff_history_quota: 0,
    created_time: 1,
  })
  const viewFor = (id: number) => (
    <QueryClientProvider client={client}>
      <AccountBindings profile={account(id)} onUpdate={vi.fn()} />
    </QueryClientProvider>
  )
  useAuthStore.getState().auth.setUser(account(1))
  const view = render(viewFor(1))
  act(() => useAuthStore.getState().auth.setUser(account(2)))
  view.rerender(viewFor(2))
  await act(async () => {
    finish()
    await pending
  })
  expect(screen.queryByText('old-binding')).toBeNull()
  expect(await screen.findByText('current-binding')).toBeVisible()
  view.unmount()
  client.clear()
})
