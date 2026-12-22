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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { ChannelSelectorDialog } from '../channel-selector-dialog'

const channels = ['Alpha', 'Beta', 'Gamma'].map((name, id) => ({
  name,
  id: id + 1,
  status: 1,
  base_url: `https://${name}.example`,
}))
function renderSelection() {
  const confirm = vi.fn()
  const props = {
    channels,
    selectedChannelIds: [1],
    channelEndpoints: {},
    onOpenChange: vi.fn(),
    onChannelEndpointsChange: vi.fn(),
    onSelectedChannelIdsChange: vi.fn(),
    onConfirm: confirm,
  }
  return {
    ...render(<ChannelSelectorDialog {...props} open />),
    props,
    confirm,
  }
}
it('retains hidden selections on confirmation after searching for another source', async () => {
  const user = userEvent.setup()
  const { confirm } = renderSelection()
  fireEvent.change(screen.getByPlaceholderText('Search by name or URL...'), {
    target: { value: 'beta' },
  })
  await waitFor(() =>
    expect(screen.queryByRole('checkbox', { name: 'Select Alpha' })).toBeNull()
  )
  await user.click(screen.getByRole('checkbox', { name: 'Select Beta' }))
  await user.click(screen.getByRole('button', { name: 'Confirm Selection' }))
  expect(confirm).toHaveBeenCalledWith([1, 2])
})
it('preserves selections on refresh, removes unavailable channels and discards cancelled edits', async () => {
  const user = userEvent.setup()
  const { rerender, props, confirm } = renderSelection()
  await user.click(screen.getByRole('checkbox', { name: 'Select Beta' }))
  rerender(
    <ChannelSelectorDialog {...props} open channels={channels.slice(1)} />
  )
  expect(screen.getByRole('checkbox', { name: 'Select Beta' })).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Confirm Selection' }))
  expect(confirm).toHaveBeenCalledWith([2])
  rerender(<ChannelSelectorDialog {...props} open={false} />)
  rerender(<ChannelSelectorDialog {...props} open />)
  expect(
    screen.getByRole('checkbox', { name: 'Select Beta' })
  ).not.toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Select Alpha' })).toBeChecked()
})
