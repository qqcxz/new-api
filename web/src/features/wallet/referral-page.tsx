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
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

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
    setUserLoading(true)
    try {
      const response = requireServerSuccess(await getSelf())
      const wallet: UserWalletData = response.data
      if (!wallet) throw new Error(t('Failed to fetch user information'))
      setUser(wallet)
      const { auth } = useAuthStore.getState()
      if (auth.user?.id === wallet.id) {
        auth.setUser({
          ...auth.user,
          quota: wallet.quota,
          aff_quota: wallet.aff_quota,
          aff_history_quota: wallet.aff_history_quota,
          aff_count: wallet.aff_count,
        })
      }
    } catch (error) {
      handleServerError(error, t('Failed to fetch user information'))
    } finally {
      setUserLoading(false)
    }
  }, [t])

  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) void fetchUser()
    })
    return () => {
      cancelled = true
    }
  }, [fetchUser])

  const handleTransfer = async (quota: number) => {
    const success = await transferQuota(quota)
    if (!success) return false
    // A failed balance refresh must not invite a second transfer.
    setUser(
      (current) =>
        current && {
          ...current,
          aff_quota: current.aff_quota - quota,
          quota: current.quota + quota,
        }
    )
    void fetchUser()
    return true
  }

  return (
    <>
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
              loading={affiliateLoading || (userLoading && !user)}
              transferPending={transferring || userLoading}
            />
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>
      <TransferDialog
        open={transferDialogOpen}
        onOpenChange={setTransferDialogOpen}
        onConfirm={handleTransfer}
        availableQuota={user?.aff_quota ?? 0}
        transferring={transferring}
      />
    </>
  )
}
