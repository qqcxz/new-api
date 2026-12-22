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
import {
  createRootRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from '@tanstack/react-router'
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

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { Wallet } from '../index'

let client: QueryClient
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['status'], {})
  useAuthStore.getState().auth.setUser({ id: 1, username: 'one', role: 1 })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: '1' },
  })
})
afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
  useAuthStore.getState().auth.reset()
})
async function renderWallet(
  self: () => Promise<{ request_count: number }>,
  history = false
) {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/user/self') {
      return { data: { success: true, data: await self() } }
    }
    if (url === '/api/user/topup/info') {
      return {
        data: { success: true, data: { pay_methods: [], min_topup: 1 } },
      }
    }
    if (url.includes('/topup/self')) {
      return { data: { success: true, data: { items: [], total: 0 } } }
    }
    return { data: { success: true, data: [] } }
  })
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <Wallet initialShowHistory={history} />,
    }),
    history: createMemoryHistory(),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
it('opens history and reports wallet load failure without logging the request', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  const error = Object.assign(new Error('private'), {
    config: { headers: { Authorization: 'redacted fixture' } },
  })
  const notify = vi.spyOn(toast, 'error').mockReturnValue('notice')
  await renderWallet(async () => {
    throw error
  }, true)
  expect(
    await screen.findByRole('dialog', { name: 'Billing History' })
  ).toBeVisible()
  expect(logged).not.toHaveBeenCalledWith(expect.anything(), error)
  await waitFor(() => expect(notify).toHaveBeenCalledOnce())
  expect(notify).not.toHaveBeenCalledWith('private')
})
it('does not apply an old profile response to the next user', async () => {
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const self = vi
    .fn()
    .mockImplementationOnce(async () => {
      await pending
      return { request_count: 731 }
    })
    .mockResolvedValue({ request_count: 942 })
  await renderWallet(self)
  act(() =>
    useAuthStore.getState().auth.setUser({ id: 2, username: 'two', role: 1 })
  )
  await act(async () => {
    finish()
    await pending
  })
  expect(screen.queryByText('731')).toBeNull()
  expect(await screen.findByText('942')).toBeVisible()
})

it('refreshes after redemption even when initial wallet data is still loading', async () => {
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const self = vi
    .fn()
    .mockImplementationOnce(async () => {
      await pending
      return { request_count: 731 }
    })
    .mockResolvedValue({ request_count: 942 })
  await renderWallet(self)
  const field = await screen.findByPlaceholderText('Enter your redemption code')
  fireEvent.change(field, { target: { value: 'test-code' } })
  fireEvent.click(screen.getByRole('button', { name: 'Redeem' }))
  await waitFor(() => expect(field).toHaveValue(''))
  await act(async () => {
    finish()
    await pending
  })
  expect(await screen.findByText('942')).toBeVisible()
  expect(screen.queryByText('731')).toBeNull()
})
