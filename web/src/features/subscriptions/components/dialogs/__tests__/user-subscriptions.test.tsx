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
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { UserSubscriptionsDialog } from '../user-subscriptions-dialog'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('shows a newly added subscription even if the initial list arrives last', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  let finish!: () => void
  const initialList = new Promise<void>((resolve) => {
    finish = resolve
  })
  const plan = { id: 2, title: 'Standard', price_amount: 1 }
  const subscription = {
    id: 7,
    plan_id: plan.id,
    source: 'admin',
    status: 'active',
    start_time: 1,
    end_time: 2,
  }
  let created = false
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/plans')) {
      return { data: { success: true, data: [{ plan }] } }
    }
    if (!created) {
      await initialList
      return { data: { success: true, data: [] } }
    }
    return { data: { success: true, data: [{ subscription }] } }
  })
  vi.spyOn(api, 'post').mockImplementation(async () => {
    created = true
    return { data: { success: true } }
  })
  render(
    <QueryClientProvider client={client}>
      <UserSubscriptionsDialog user={{ id: 1 }} open onOpenChange={vi.fn()} />
    </QueryClientProvider>
  )
  await user.click(screen.getByRole('combobox'))
  await user.click(await screen.findByRole('option', { name: /Standard/ }))
  await user.click(screen.getByRole('button', { name: 'Add subscription' }))
  expect(await screen.findByText(/Source: admin/)).toBeVisible()
  await act(async () => {
    finish()
    await initialList
  })
  expect(screen.getByText(/Source: admin/)).toBeVisible()
})

it('ignores results from a previously opened user when subscriptions arrive out of order', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/plans')) return { data: { success: true, data: [] } }
    const first = url.includes('/users/1/')
    if (first) await pending
    return {
      data: {
        success: true,
        data: [
          {
            subscription: {
              id: 1,
              plan_id: 2,
              source: first ? 'old-account' : 'current-account',
              status: 'active',
              start_time: 1,
              end_time: 2,
            },
          },
        ],
      },
    }
  })
  const viewFor = (id: number) => (
    <QueryClientProvider client={client}>
      <UserSubscriptionsDialog user={{ id }} open onOpenChange={vi.fn()} />
    </QueryClientProvider>
  )
  const view = render(viewFor(1))
  view.rerender(viewFor(2))
  await screen.findByText(/current-account/)
  await act(async () => {
    finish()
    await pending
  })
  expect(screen.queryByText(/old-account/)).toBeNull()
  expect(screen.getByText(/current-account/)).toBeVisible()
  view.unmount()
  client.clear()
})

it('starts a fresh load when reopening the same user with a previous request pending', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  let request = 0
  let firstSignal: AbortSignal | undefined
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url.endsWith('/plans')) return { data: { success: true, data: [] } }
    if (request === 0 && config?.signal instanceof AbortSignal) {
      firstSignal = config.signal
    }
    request++
    if (request === 1) return new Promise(() => {})
    return {
      data: {
        success: true,
        data: [
          {
            subscription: {
              id: 2,
              plan_id: 3,
              source: 'reopened',
              status: 'active',
              start_time: 1,
              end_time: 2,
            },
          },
        ],
      },
    }
  })
  const editor = (open: boolean) => (
    <QueryClientProvider client={client}>
      <UserSubscriptionsDialog
        user={{ id: 1 }}
        open={open}
        onOpenChange={vi.fn()}
      />
    </QueryClientProvider>
  )
  const view = render(editor(true))
  view.rerender(editor(false))
  view.rerender(editor(true))
  expect(firstSignal?.aborted).toBe(true)
  expect(request).toBe(2)
  expect(await screen.findByText(/reopened/)).toBeVisible()
  view.unmount()
  client.clear()
})
