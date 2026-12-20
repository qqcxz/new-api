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
import {
  CircleDollarSign,
  Percent,
  Share2,
  UsersRound,
  Wallet,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { formatReferralQuota } from '../lib/affiliate'
import type { UserWalletData } from '../types'

interface AffiliateRewardsCardProps {
  user: UserWalletData | null
  affiliateLink: string
  rewardPercentage: number
  invitedUsers: { username: string; created_at: number }[]
  onTransfer: () => void
  transferPending: boolean
  complianceConfirmed?: boolean
  loading?: boolean
}

export function AffiliateRewardsCard({
  user,
  affiliateLink,
  rewardPercentage,
  invitedUsers,
  onTransfer,
  transferPending,
  complianceConfirmed = true,
  loading,
}: AffiliateRewardsCardProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  if (loading) {
    return (
      <div className='space-y-4'>
        <Card id='referral-program' data-card-hover='false' className='py-0'>
          <CardContent className='space-y-5 p-4 sm:p-6'>
            <div>
              <Skeleton className='h-5 w-32' />
              <Skeleton className='mt-2 h-4 w-64 max-w-full' />
            </div>
            <div className='grid gap-3 sm:grid-cols-3'>
              {['total', 'percentage', 'invitees'].map((key) => (
                <Skeleton key={key} className='h-20 rounded-lg' />
              ))}
            </div>
            <Skeleton className='h-16 rounded-lg' />
          </CardContent>
        </Card>
        <Skeleton className='h-24 rounded-lg' />
        <Card data-card-hover='false' className='py-0'>
          <CardContent className='space-y-2 p-4 sm:p-5'>
            <Skeleton className='h-5 w-32' />
            <Skeleton className='h-4 w-48' />
          </CardContent>
        </Card>
      </div>
    )
  }

  const hasRewards = (user?.aff_quota ?? 0) > 0
  const stats = [
    {
      label: t('Total Rebate Quota'),
      value: formatReferralQuota(user?.aff_history_quota ?? 0, locale),
      icon: CircleDollarSign,
      highlighted: false,
    },
    {
      label: t('Invitation recharge reward'),
      value: `${rewardPercentage}%`,
      icon: Percent,
      highlighted: true,
    },
    {
      label: t('Number of Invitees'),
      value: formatNumber(user?.aff_count ?? 0, locale),
      icon: UsersRound,
      highlighted: false,
    },
  ]

  return (
    <div className='space-y-4'>
      <Card id='referral-program' data-card-hover='false' className='py-0'>
        <CardContent className='space-y-5 p-4 sm:p-6'>
          <div className='flex items-center gap-3'>
            <IconBadge tone='info' size='title'>
              <Share2 />
            </IconBadge>
            <div className='min-w-0'>
              <h3 className='text-base font-semibold'>
                {t('Invitation Rewards')}
              </h3>
              <p className='text-muted-foreground text-sm'>
                {t(
                  'Earn a reward when an invited user completes a recharge. The reward is based on the recharge amount and your referral rate.'
                )}
              </p>
            </div>
          </div>

          <div className='grid gap-3 sm:grid-cols-3'>
            {stats.map(({ label, value, icon: Icon, highlighted }) => (
              <div key={label} className='rounded-lg border p-4'>
                <div className='text-muted-foreground flex items-center gap-2 text-xs'>
                  <IconBadge tone='info' size='xs'>
                    <Icon />
                  </IconBadge>
                  {label}
                </div>
                <div
                  className={`mt-2 font-semibold tabular-nums ${highlighted ? 'text-primary text-3xl' : 'text-xl'}`}
                >
                  {value}
                </div>
              </div>
            ))}
          </div>

          <div className='flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center'>
            <div className='min-w-0 flex-1'>
              <div className='text-sm font-medium'>
                {t('Your Referral Link')}
              </div>
              <p className='text-muted-foreground mt-1 text-xs'>
                {t('Share your referral link to invite new users to register.')}
              </p>
            </div>
            <div className='flex min-w-0 flex-1 items-center gap-2'>
              <Input
                value={affiliateLink}
                readOnly
                aria-label={t('Your Referral Link')}
                className='min-w-0 font-mono text-xs'
              />
              <CopyButton
                value={affiliateLink}
                variant='outline'
                className='size-9 shrink-0'
                tooltip={t('Copy referral link')}
                aria-label={t('Copy referral link')}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card data-card-hover='false' className='py-0'>
        <CardContent className='flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5'>
          <div className='flex-1'>
            <div className='flex items-center gap-3'>
              <IconBadge tone='info' size='md'>
                <Wallet />
              </IconBadge>
              <div>
                <h3 className='text-sm font-semibold'>
                  {t('Transferable Rebate Quota')}
                </h3>
                <p className='text-muted-foreground mt-1 text-xs'>
                  {t(
                    'Use the button to transfer available rebate quota to your account balance.'
                  )}
                </p>
              </div>
            </div>
            {!hasRewards ? (
              <p className='text-warning mt-2 text-xs'>
                {t('No rebate quota is currently available to transfer.')}
              </p>
            ) : null}
            {hasRewards && !complianceConfirmed ? (
              <p className='text-muted-foreground mt-2 text-xs'>
                {t(
                  'Referral reward transfer is disabled until the administrator confirms compliance terms.'
                )}
              </p>
            ) : null}
          </div>
          <div className='flex items-center justify-between gap-3 sm:justify-end'>
            <span className='text-lg font-semibold tabular-nums'>
              {formatReferralQuota(user?.aff_quota ?? 0, locale)}
            </span>
            <Button
              onClick={onTransfer}
              disabled={!hasRewards || !complianceConfirmed || transferPending}
              size='sm'
            >
              <CircleDollarSign aria-hidden='true' />
              {t('Transfer to Balance')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card data-card-hover='false' className='gap-0 overflow-hidden py-0'>
        <CardContent className='p-0'>
          <div className='border-b p-4 sm:p-5'>
            <h3 className='text-sm font-semibold'>{t('Invited Users')}</h3>
            <p className='text-muted-foreground mt-1 text-xs'>
              {t('View the users who joined through your referral link.')}
            </p>
          </div>
          {invitedUsers.length ? (
            <ul className='divide-y'>
              {invitedUsers.map((invitee) => (
                <li
                  key={`${invitee.username}-${invitee.created_at}`}
                  className='px-4 py-3 text-sm sm:px-5'
                >
                  {invitee.username}
                </li>
              ))}
            </ul>
          ) : (
            <p className='text-muted-foreground p-8 text-center text-sm'>
              {t('No invited users yet.')}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
