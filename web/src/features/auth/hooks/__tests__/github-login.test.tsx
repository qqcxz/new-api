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
import { act, renderHook } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { useOAuthLogin } from '../use-oauth-login'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})
it('keeps the GitHub redirect and timeout when the interface language changes', async () => {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'en',
    resources: {
      en: { translation: {} },
      fr: {
        translation: {
          'Redirecting to GitHub...': 'redirect-fr',
          'Request timed out, please refresh and restart GitHub login':
            'timeout-fr',
        },
      },
    },
  })
  vi.useFakeTimers()
  const post = vi
    .spyOn(api, 'post')
    .mockImplementation(() => new Promise(() => {}))
  const { result } = renderHook(
    () => useOAuthLogin({ github_client_id: 'fixture' }),
    {
      wrapper: ({ children }) => (
        <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
      ),
    }
  )
  act(() => {
    void result.current.handleGitHubLogin()
  })
  expect(result.current.githubButtonText).toBe('Redirecting to GitHub...')
  act(() => {
    vi.advanceTimersByTime(10000)
  })
  await act(async () => {
    await i18n.changeLanguage('fr')
  })
  expect(result.current.githubButtonText).toBe('redirect-fr')
  expect(result.current.githubButtonDisabled).toBe(true)
  act(() => {
    vi.advanceTimersByTime(10000)
  })
  expect(result.current.githubButtonText).toBe('timeout-fr')
  expect(result.current.isLoading).toBe(false)
  expect(post).toHaveBeenCalledOnce()
})
