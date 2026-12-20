import { Link } from '@tanstack/react-router'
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
import { ArrowRight, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { formatReferralQuota } from '../lib/affiliate'
import type { UserWalletData } from '../types'

export function ReferralSummaryCard({ user }: { user: UserWalletData | null }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)

  return (
    <Link
      to='/referral'
      className='focus-visible:ring-ring block rounded-xl focus-visible:ring-2 focus-visible:outline-none'
    >
      <Card
        data-card-hover='false'
        className='hover:bg-muted/30 py-0 transition-colors'
      >
        <CardContent className='flex flex-wrap items-center gap-4 p-3 sm:p-4'>
          <IconBadge tone='info'>
            <Share2 />
          </IconBadge>
          <div className='min-w-48 flex-1'>
            <h3 className='text-sm font-semibold'>{t('Referral Program')}</h3>
            <p className='text-muted-foreground text-xs'>
              {t(
                'Earn a reward when an invited user completes a recharge. The reward is based on the recharge amount and your referral rate.'
              )}
            </p>
          </div>
          <div className='grid min-w-64 flex-1 grid-cols-3 gap-3 text-sm'>
            <div>
              <div className='text-muted-foreground text-xs'>
                {t('Transferable Rebate Quota')}
              </div>
              <div className='font-semibold'>
                {formatReferralQuota(user?.aff_quota ?? 0, locale)}
              </div>
            </div>
            <div>
              <div className='text-muted-foreground text-xs'>
                {t('Total Rebate Quota')}
              </div>
              <div className='font-semibold'>
                {formatReferralQuota(user?.aff_history_quota ?? 0, locale)}
              </div>
            </div>
            <div>
              <div className='text-muted-foreground text-xs'>
                {t('Number of Invitees')}
              </div>
              <div className='font-semibold'>
                {formatNumber(user?.aff_count ?? 0, locale)}
              </div>
            </div>
          </div>
          <span className='inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium'>
            {t('View invitation rewards')}
            <ArrowRight className='size-4' />
          </span>
        </CardContent>
      </Card>
    </Link>
  )
}
