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
import { Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { formatQuota } from '@/lib/format'

import type { UserWalletData } from '../types'

interface AffiliateRewardsCardProps {
  user: UserWalletData | null
  affiliateLink: string
  rewardPercentage: number
  invitedUsers: { username: string; created_at: number }[]
  onTransfer: () => void
  complianceConfirmed?: boolean
  loading?: boolean
}

export function AffiliateRewardsCard({
  user,
  affiliateLink,
  rewardPercentage,
  invitedUsers,
  onTransfer,
  complianceConfirmed = true,
  loading,
}: AffiliateRewardsCardProps) {
  const { t } = useTranslation()
  if (loading) {
    return (
      <Card
        id='referral-program'
        data-card-hover='false'
        className='bg-muted/20 py-0'
      >
        <CardContent className='grid gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(220px,1fr)_minmax(220px,0.72fr)_minmax(320px,1.15fr)] lg:items-center'>
          <div>
            <Skeleton className='h-5 w-32' />
            <Skeleton className='mt-2 h-4 w-48' />
          </div>
          <Skeleton className='h-14 rounded-lg' />
          <Skeleton className='h-10 rounded-lg' />
        </CardContent>
      </Card>
    )
  }

  const hasRewards = (user?.aff_quota ?? 0) > 0
  const stats = [
    [t('Total Earned'), formatQuota(user?.aff_history_quota ?? 0)],
    [t('Invitation recharge reward'), `${rewardPercentage}%`],
    [t('Invites'), String(user?.aff_count ?? 0)],
    [t('Pending'), formatQuota(user?.aff_quota ?? 0)],
  ]

  return (
    <div className='space-y-4'>
      <Card data-card-hover='false' className='py-0'>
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
                  'Earn rewards when users join through your referral link. Transfer accumulated rewards to your balance anytime.'
                )}
              </p>
            </div>
          </div>

          <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
            {stats.map(([label, value]) => (
              <div key={label} className='rounded-lg border p-4'>
                <div className='text-muted-foreground text-xs'>{label}</div>
                <div className='mt-2 text-xl font-semibold tabular-nums'>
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
                {t('Share the referral link with new users.')}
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

          <div className='flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center'>
            <div className='min-w-0 flex-1'>
              <div className='text-sm font-medium'>{t('Pending')}</div>
              <p className='text-muted-foreground mt-1 text-xs'>
                {t('Transfer referral rewards to your balance anytime.')}
              </p>
            </div>
            <div className='flex items-center gap-3'>
              <span className='text-lg font-semibold tabular-nums'>
                {formatQuota(user?.aff_quota ?? 0)}
              </span>
              {hasRewards && (
                <Button
                  onClick={onTransfer}
                  disabled={!complianceConfirmed}
                  size='sm'
                >
                  {t('Transfer to Balance')}
                </Button>
              )}
            </div>
          </div>
          {!complianceConfirmed ? (
            <p className='text-muted-foreground text-xs'>
              {t(
                'Referral reward transfer is disabled until the administrator confirms compliance terms.'
              )}
            </p>
          ) : null}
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
