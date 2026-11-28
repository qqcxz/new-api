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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { useStatus } from '@/hooks/use-status'
import { api } from '@/lib/api'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { useUpdateOption } from '../use-update-option'

afterEach(() => {
  localStorage.clear()
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

describe('saving the default Auto group setting', () => {
  test.each([true, false])(
    'updates the cached default to %s immediately after a successful save',
    async (enabled) => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      })
      const previousStatus = { default_use_auto_group: !enabled }
      queryClient.setQueryData(['status'], previousStatus)
      localStorage.setItem('status', JSON.stringify(previousStatus))
      let serverEnabled = !enabled
      vi.spyOn(api, 'get').mockImplementation(async (url) => {
        expect(url).toBe('/api/status')
        return {
          data: {
            success: true,
            data: { default_use_auto_group: serverEnabled },
          },
        }
      })
      vi.spyOn(api, 'put').mockImplementation(async (url, payload) => {
        expect(url).toBe('/api/option/')
        expect(payload).toEqual({ key: 'DefaultUseAutoGroup', value: enabled })
        serverEnabled = enabled
        return { data: { success: true } }
      })

      const view = renderHook(
        () => ({ status: useStatus().status, update: useUpdateOption() }),
        {
          wrapper: (props: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>
              {props.children}
            </QueryClientProvider>
          ),
        }
      )
      expect(view.result.current.status?.default_use_auto_group).toBe(!enabled)

      try {
        await act(async () => {
          await view.result.current.update.mutateAsync({
            key: 'DefaultUseAutoGroup',
            value: enabled,
          })
        })
        await waitFor(() => {
          expect(view.result.current.status?.default_use_auto_group).toBe(
            enabled
          )
        })
        expect(JSON.parse(localStorage.getItem('status') ?? '{}')).toEqual({
          default_use_auto_group: enabled,
        })
      } finally {
        view.unmount()
        queryClient.clear()
      }
    }
  )
})
