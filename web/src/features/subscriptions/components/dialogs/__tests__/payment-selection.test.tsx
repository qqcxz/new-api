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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { subscriptionPlanSchema } from '../../../types'
import { SubscriptionPurchaseDialog } from '../subscription-purchase-dialog'

const plan = {
  plan: subscriptionPlanSchema.parse({
    id: 5,
    title: 'Plan',
    price_amount: 1,
    duration_unit: 'day',
    duration_value: 1,
    quota_reset_period: 'never',
    enabled: true,
    sort_order: 0,
    max_purchase_per_user: 0,
    total_amount: 1,
  }),
}
it('preserves a valid method on refresh and requires reselection if removed until the next open', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  })
  const user = userEvent.setup()
  const dialog = (methods: string[], open = true) => (
    <QueryClientProvider client={client}>
      <SubscriptionPurchaseDialog
        open={open}
        onOpenChange={vi.fn()}
        plan={plan}
        enableOnlineTopUp
        epayMethods={methods.map((name) => ({ type: name, name }))}
      />
    </QueryClientProvider>
  )
  const view = render(dialog(['Card', 'Bank']))
  const field = screen.getByRole('combobox')
  await user.click(field)
  await user.click(await screen.findByText('Bank'))
  expect(field).toHaveValue('Bank')
  view.rerender(dialog(['Card', 'Bank']))
  expect(field).toHaveValue('Bank')
  view.rerender(dialog(['Card']))
  expect(screen.getByRole('button', { name: 'Pay' })).toBeDisabled()
  view.rerender(dialog(['Card', 'Bank']))
  expect(screen.getByRole('button', { name: 'Pay' })).toBeDisabled()
  view.rerender(dialog(['Card'], false))
  view.rerender(dialog(['Card']))
  expect(screen.getByRole('combobox')).toHaveValue('Card')
})
