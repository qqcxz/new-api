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
import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'

import en from '@/i18n/locales/en.json'
import { getSelf } from '@/lib/api'

import { useAffiliate, useTopupInfo } from '../hooks'
import { ReferralPage } from '../referral-page'

vi.mock('@/lib/api', () => ({
  getSelf: vi.fn(),
}))
vi.mock('../hooks', () => ({
  useAffiliate: vi.fn(),
  useTopupInfo: vi.fn(),
}))

const i18n = createInstance()

beforeEach(async () => {
  vi.mocked(getSelf).mockResolvedValue({
    success: true,
    data: {
      id: 1,
      username: 'alice',
      quota: 0,
      used_quota: 0,
      request_count: 0,
      aff_quota: 5000,
      aff_history_quota: 9000,
      aff_count: 2,
      group: 'default',
    },
  })
  vi.mocked(useTopupInfo).mockReturnValue({
    topupInfo: {
      enable_online_topup: false,
      enable_stripe_topup: false,
      pay_methods: [],
      min_topup: 1,
      stripe_min_topup: 1,
      amount_options: [],
      discount: {},
      payment_compliance_confirmed: false,
    },
    presetAmounts: [],
    loading: false,
    refetch: vi.fn(),
  })
  vi.mocked(useAffiliate).mockReturnValue({
    affiliateCode: 'abcd',
    affiliateLink: 'https://example.test/register?aff=abcd',
    rewardPercentage: 5,
    invitedUsers: [{ username: 'bob', created_at: 1 }],
    loading: false,
    transferring: false,
    copyAffiliateLink: vi.fn(),
    transferQuota: vi.fn(),
    refetch: vi.fn(),
  })
  await i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en },
    interpolation: { escapeValue: false },
  })
})

it('renders invitation reward details and keeps transfer disabled until compliance is confirmed', async () => {
  render(
    <I18nextProvider i18n={i18n}>
      <ReferralPage />
    </I18nextProvider>
  )

  expect(await screen.findByText('Invitation Rewards')).toBeVisible()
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
    screen.getByDisplayValue('https://example.test/register?aff=abcd')
  ).toBeVisible()
  expect(screen.getByText('bob')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Transfer to Balance' })
  ).toBeDisabled()
})

it('shows a disabled transfer action when no rebate quota is available', async () => {
  vi.mocked(getSelf).mockResolvedValueOnce({
    success: true,
    data: {
      id: 1,
      username: 'alice',
      quota: 0,
      used_quota: 0,
      request_count: 0,
      aff_quota: 0,
      aff_history_quota: 9000,
      aff_count: 2,
      group: 'default',
    },
  })

  render(
    <I18nextProvider i18n={i18n}>
      <ReferralPage />
    </I18nextProvider>
  )

  expect(
    await screen.findByText(
      'No rebate quota is currently available to transfer.'
    )
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Transfer to Balance' })
  ).toBeDisabled()
})
