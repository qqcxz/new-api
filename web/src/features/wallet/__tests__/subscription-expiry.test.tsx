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

import { SubscriptionPlansCard } from '../components/subscription-plans-card'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
it('updates remaining days, active count and status together after resuming', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const now = 1700000000
  vi.setSystemTime(now * 1000)
  const record = {
    subscription: {
      id: 1,
      plan_id: 123,
      status: 'active',
      end_time: now + 86402,
    },
  }
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: {
      success: true,
      data:
        url === '/api/subscription/self'
          ? { subscriptions: [record], all_subscriptions: [record] }
          : [],
    },
  }))
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <SubscriptionPlansCard topupInfo={null} />
    </QueryClientProvider>
  )
  expect(await screen.findByText('2 days remaining')).toBeVisible()
  vi.setSystemTime((now + 3) * 1000)
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(screen.getByText('1 days remaining')).toBeVisible()
  vi.setSystemTime((now + 86403) * 1000)
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(screen.getByText('Expired')).toBeVisible()
  expect(screen.queryByText('1 active')).toBeNull()
})

it('updates the active badge at the expiry threshold while the tab remains open', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  const now = 1700000000
  vi.setSystemTime(now * 1000)
  const record = {
    subscription: { id: 1, plan_id: 123, status: 'active', end_time: now + 2 },
  }
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: {
      success: true,
      data:
        url === '/api/subscription/self'
          ? { subscriptions: [record], all_subscriptions: [record] }
          : [],
    },
  }))
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  })
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <SubscriptionPlansCard topupInfo={null} />
      </QueryClientProvider>
    )
  })
  expect(screen.getByText('Active')).toBeVisible()
  act(() => {
    vi.advanceTimersByTime(2001)
  })
  expect(screen.getByText('Expired')).toBeVisible()
  expect(screen.queryByText('1 active')).toBeNull()
})
