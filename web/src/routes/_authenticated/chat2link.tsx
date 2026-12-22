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
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useActiveChatKey } from '@/features/chat/hooks/use-active-chat-key'
import { useChatPresets } from '@/features/chat/hooks/use-chat-presets'
import {
  chatWebTarget,
  chatLinkRequiresApiKey,
  resolveChatUrl,
} from '@/features/chat/lib/chat-links'
import { handleServerError } from '@/lib/handle-server-error'

export const Route = createFileRoute('/_authenticated/chat2link')({
  component: Chat2LinkPage,
})

function Chat2LinkPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { chatPresets, serverAddress, pending } = useChatPresets()

  const firstWebPreset = useMemo(
    () => chatPresets.find((p) => p.type === 'web'),
    [chatPresets]
  )

  const valid = firstWebPreset && Boolean(chatWebTarget(firstWebPreset.url))
  const needsKey = Boolean(
    firstWebPreset && valid && chatLinkRequiresApiKey(firstWebPreset.url)
  )
  const { data: activeKey, error: keyError } = useActiveChatKey(needsKey)

  useEffect(() => {
    if (pending) return
    if (!firstWebPreset || !valid) {
      toast.error(t('No available Web chat links'))
      void navigate({ to: '/keys', replace: true })
      return
    }
    if (needsKey && activeKey === undefined && !keyError) return
    if (needsKey && (keyError || !activeKey)) {
      handleServerError(keyError, undefined, {
        title: t(
          'Unable to prepare chat link. Please ensure you have an enabled API key.'
        ),
      })
      void navigate({ to: '/keys', replace: true })
      return
    }
    const url = resolveChatUrl({
      template: firstWebPreset.url,
      apiKey: needsKey ? activeKey : undefined,
      serverAddress,
    })
    if (!url) {
      toast.error(t('Invalid chat link. Please contact your administrator.'))
      void navigate({ to: '/keys', replace: true })
      return
    }
    const link = document.createElement('a')
    link.referrerPolicy = 'no-referrer'
    link.href = url
    link.click()
  }, [
    firstWebPreset,
    activeKey,
    keyError,
    serverAddress,
    pending,
    valid,
    needsKey,
    navigate,
    t,
  ])

  return (
    <div className='flex h-full flex-col items-center justify-center gap-3'>
      <Loader2 className='text-muted-foreground h-8 w-8 animate-spin' />
      <p className='text-muted-foreground text-sm'>
        {t('Redirecting to chat page...')}
      </p>
    </div>
  )
}
