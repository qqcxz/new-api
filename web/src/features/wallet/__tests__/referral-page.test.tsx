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
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { toast } from 'sonner'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { ReferralPage } from '../referral-page'

async function renderReferralPage(available: number, confirmed = true) {
  const user = userEvent.setup()
  const account = {
    id: 1,
    username: 'alice',
    quota: 0,
    aff_quota: available,
    aff_history_quota: 250000,
    aff_count: 1,
  }
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    const responses: Record<string, unknown> = {
      '/api/user/self': { ...account },
      '/api/user/aff': {
        code: 'aB8d',
        percentage: 5,
        invited_users: [{ username: 'bob', created_at: 1 }],
      },
      '/api/user/topup/info': { payment_compliance_confirmed: confirmed },
    }
    if (!(url in responses)) throw new Error(`Unexpected GET ${url}`)
    return { data: { success: true, data: responses[url] } }
  })
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  render(<ReferralPage />)
  const button = await screen.findByRole('button', {
    name: 'Transfer to Balance',
  })
  return { user, account, button, post }
}

it('renders invitation reward details and keeps transfer disabled until compliance is confirmed', async () => {
  const { button } = await renderReferralPage(250000, false)
  expect(
    screen.getByRole('heading', { name: 'Invitation Rewards', level: 2 })
  ).toBeVisible()
  expect(document.querySelector('#referral-program')).toBeInTheDocument()
  expect(
    screen.getByText(
      'Earn a reward when an invited user completes a recharge. The reward is based on the recharge amount and your referral rate.'
    )
  ).toBeVisible()
  expect(screen.getByText('Total Rebate Quota')).toBeVisible()
  expect(screen.getByText('Invitation recharge reward')).toBeVisible()
  expect(screen.getByText('Number of Invitees')).toBeVisible()
  expect(screen.getByText('Transferable Rebate Quota')).toBeVisible()
  expect(
    screen.getByText(
      'Share your referral link to invite new users to register.'
    )
  ).toBeVisible()
  expect(
    screen.getByText(
      'Use the button to transfer available rebate quota to your account balance.'
    )
  ).toBeVisible()
  expect(
    screen.getByDisplayValue(`${window.location.origin}/sign-up?aff=aB8d`)
  ).toBeVisible()
  expect(screen.getByText('bob')).toBeVisible()
  expect(button).toBeDisabled()
})

it('shows a disabled transfer action when no rebate quota is available', async () => {
  const { button } = await renderReferralPage(0)

  expect(
    await screen.findByText(
      'No rebate quota is currently available to transfer.'
    )
  ).toBeVisible()
  expect(button).toBeDisabled()
})

it.each([
  [125000, 0.25],
  [250000, 0.5],
  [1, 0.000002],
])(
  'opens with the full %i units and refreshes the available balance after transfer',
  async (quota, amount) => {
    const { user, account, button, post } = await renderReferralPage(quota)
    await user.click(button)
    expect(
      screen.getByRole('dialog', { name: 'Transfer Rewards' })
    ).toBeVisible()
    expect(
      screen.getByRole('spinbutton', { name: 'Transfer Amount' })
    ).toHaveValue(amount)
    account.aff_quota = 0
    account.quota = quota
    await user.click(screen.getByRole('button', { name: 'Transfer' }))
    expect(post).toHaveBeenCalledExactlyOnceWith('/api/user/aff_transfer', {
      quota,
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(button).toBeDisabled()
    expect(screen.getByText('$0.5')).toBeVisible()
  }
)

it('blocks invalid amounts and repeated confirmation while a partial transfer is pending', async () => {
  const { user, account, button, post } = await renderReferralPage(250000)
  await user.click(button)
  const input = screen.getByRole('spinbutton', { name: 'Transfer Amount' })
  const confirm = screen.getByRole('button', { name: 'Transfer' })
  for (const value of ['0', '-1', '0.000001', '0.51']) {
    await user.clear(input)
    await user.type(input, value)
    expect(confirm).toBeDisabled()
  }
  await user.clear(input)
  await user.type(input, '0.000003')
  expect(input).toHaveAccessibleDescription(/\$0\.000004/)
  await user.clear(input)
  await user.type(input, '0.25')
  let finishTransfer!: () => void
  post.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishTransfer = () => resolve({ data: { success: true } })
      })
  )
  await user.dblClick(confirm)
  expect(confirm).toBeDisabled()
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/user/aff_transfer', {
    quota: 125000,
  })
  account.aff_quota = 125000
  account.quota = 125000
  let finishRefresh!: () => void
  vi.mocked(api.get).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishRefresh = () =>
          resolve({ data: { success: true, data: account } })
      })
  )
  finishTransfer()
  expect(await screen.findByText('$0.25')).toBeVisible()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(button).toBeDisabled()
  finishRefresh()
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
  expect(screen.getByRole('spinbutton')).toHaveValue(0.25)
})

it('shows the server rejection and leaves the transfer available for correction', async () => {
  const { user, button, post } = await renderReferralPage(125000)
  const error = vi.spyOn(toast, 'error')
  post.mockResolvedValueOnce({
    data: { success: false, message: 'Invitation quota is insufficient!' },
  })
  await user.click(button)
  await user.click(screen.getByRole('button', { name: 'Transfer' }))
  expect(error).toHaveBeenCalledExactlyOnceWith(
    'Invitation quota is insufficient!'
  )
  expect(screen.getByRole('button', { name: 'Transfer' })).toBeEnabled()
  expect(screen.getByRole('spinbutton')).toHaveValue(0.25)
})

it('keeps a committed transfer when refreshing the wallet fails', async () => {
  const { user, button, post } = await renderReferralPage(125000)
  const error = vi.spyOn(toast, 'error')
  await user.click(button)
  vi.mocked(api.get).mockRejectedValueOnce(new Error('Refresh unavailable'))
  await user.click(screen.getByRole('button', { name: 'Transfer' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(button).toBeDisabled()
  expect(post).toHaveBeenCalledTimes(1)
  expect(error).toHaveBeenCalledTimes(1)
  expect(error).not.toHaveBeenCalledWith('Transfer failed')
})

it('keeps one transferable unit visible across interface languages and fallback', async () => {
  const original = i18next.language
  const { user, button } = await renderReferralPage(1)
  await user.click(button)
  const dialog = within(screen.getByRole('dialog'))
  try {
    for (const lang of [
      'zhCN',
      'zhTW',
      'en',
      'fr',
      'ru',
      'ja',
      'vi',
      'invalid_locale',
    ]) {
      await act(async () => {
        await i18next.changeLanguage(lang)
      })
      const decimal = ['fr', 'ru', 'vi'].includes(lang)
        ? /0,000002/
        : /0\.000002/
      expect(dialog.getByRole('spinbutton')).toHaveAccessibleDescription(
        decimal
      )
      expect(dialog.getByRole('spinbutton')).toHaveValue(0.000002)
    }
  } finally {
    await act(async () => {
      await i18next.changeLanguage(original)
    })
  }
})

it.each([
  ['CNY', 175000, 2.45],
  ['CUSTOM', 75000, 0.45],
  ['TOKENS', 125000, 125000],
] as const)(
  'transfers the full rebate in %s display mode',
  async (quotaDisplayType, quota, amount) => {
    const { config, setConfig } = useSystemConfigStore.getState()
    try {
      setConfig({
        currency: {
          ...config.currency,
          quotaDisplayType,
          usdExchangeRate: 7,
          customCurrencyExchangeRate: 3,
        },
      })
      const { user, button, post, account } = await renderReferralPage(quota)
      await user.click(button)
      const input = screen.getByRole('spinbutton')
      expect(input).toHaveValue(amount)
      if (quotaDisplayType === 'TOKENS') {
        await user.clear(input)
        await user.type(input, '1.5')
        expect(screen.getByRole('button', { name: 'Transfer' })).toBeDisabled()
      }
      await user.clear(input)
      await user.type(input, String(amount))
      expect(input).toBeValid()
      account.aff_quota = 0
      account.quota = quota
      await user.click(screen.getByRole('button', { name: 'Transfer' }))
      expect(post).toHaveBeenCalledExactlyOnceWith('/api/user/aff_transfer', {
        quota,
      })
    } finally {
      setConfig(config)
    }
  }
)
