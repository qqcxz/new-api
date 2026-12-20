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
import { formatQuotaWithCurrency } from '@/lib/currency'
import { parseQuotaFromDollars, quotaUnitsToDollars } from '@/lib/format'

// ============================================================================
// Affiliate Functions
// ============================================================================

/**
 * Generate affiliate registration link
 */
export function generateAffiliateLink(affCode: string): string {
  if (typeof window === 'undefined') return ''
  return `${window.location.origin}/sign-up?aff=${affCode}`
}

const REFERRAL_DIGITS = 8

/** Match the displayed balance without rounding away transferable units. */
export function referralInputAmount(quota: number): number {
  const amount = quotaUnitsToDollars(quota)
  const rounded = Number(amount.toFixed(REFERRAL_DIGITS))
  return parseQuotaFromDollars(rounded) === quota ? rounded : amount
}

/** Keep a single transferable quota unit visible, including on larger balances. */
export function formatReferralQuota(quota: number, locale?: string): string {
  return formatQuotaWithCurrency(quota, {
    locale,
    digitsLarge: REFERRAL_DIGITS,
    digitsSmall: REFERRAL_DIGITS,
    abbreviate: false,
  })
}
