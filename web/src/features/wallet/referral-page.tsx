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
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { getSelf } from '@/lib/api'

import { AffiliateRewardsCard } from './components/affiliate-rewards-card'
import { TransferDialog } from './components/dialogs/transfer-dialog'
import { useAffiliate, useTopupInfo } from './hooks'
import type { UserWalletData } from './types'

export function ReferralPage() {
  const { t } = useTranslation()
  const [user, setUser] = useState<UserWalletData | null>(null)
  const [transferDialogOpen, setTransferDialogOpen] = useState(false)
  const [userLoading, setUserLoading] = useState(true)
  const { topupInfo } = useTopupInfo()
  const {
    affiliateLink,
    rewardPercentage,
    invitedUsers,
    loading: affiliateLoading,
    transferring,
    transferQuota,
  } = useAffiliate()

  const fetchUser = useCallback(async () => {
    try {
      const response = await getSelf()
      if (response.success && response.data) {
        setUser(response.data as UserWalletData)
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Failed to fetch user data:', error)
    } finally {
      setUserLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchUser()
  }, [fetchUser])

  const handleTransfer = async (quota: number) => {
    const success = await transferQuota(quota)
    if (success) await fetchUser()
    return success
  }

  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {t('Invitation Rewards')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Content>
        <div className='mx-auto w-full max-w-6xl space-y-4'>
          <AffiliateRewardsCard
            user={user}
            affiliateLink={affiliateLink}
            rewardPercentage={rewardPercentage}
            invitedUsers={invitedUsers}
            onTransfer={() => setTransferDialogOpen(true)}
            complianceConfirmed={
              topupInfo?.payment_compliance_confirmed === true
            }
            loading={affiliateLoading || userLoading}
          />
        </div>
      </SectionPageLayout.Content>
      <TransferDialog
        open={transferDialogOpen}
        onOpenChange={setTransferDialogOpen}
        onConfirm={handleTransfer}
        availableQuota={user?.aff_quota ?? 0}
        transferring={transferring}
      />
    </SectionPageLayout>
  )
}
