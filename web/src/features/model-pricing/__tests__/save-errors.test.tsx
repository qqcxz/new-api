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
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosAdapter } from 'axios'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/http-client'
import { createAppQueryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth-store'
import { usePricingPreferencesStore } from '@/stores/pricing-preferences-store'

import type { ModelPricingConfig } from '../api'
import { ModelPricingPanel } from '../model-pricing-panel'
import { pricingOptions } from '../pricing'

const originalAdapter = api.defaults.adapter
let client: QueryClient | undefined

afterEach(() => {
  client?.clear()
  api.defaults.adapter = originalAdapter
  useAuthStore.getState().auth.setUser(null)
  localStorage.clear()
  vi.restoreAllMocks()
})

it.each([200, 400])(
  'shows the backend pricing error once, preserves the draft, and reports a new attempt separately (HTTP %i)',
  async (status) => {
    useAuthStore
      .getState()
      .auth.setUser({ id: 1, username: 'administrator', role: 100 })
    usePricingPreferencesStore.setState({ currency: 'USD' })
    const values = {
      'billing_setting.billing_mode': 'tiered_expr',
      'billing_setting.billing_expr': 'tier("standard", p * 1 + c * 2)',
    }
    const snapshot: ModelPricingConfig = {
      billing_groups: ['premium'],
      entries: [
        {
          model_name: 'example',
          version: 'v1',
          configured: values,
          effective: values,
        },
      ],
      options: pricingOptions({}),
      empty_version: 'empty',
    }
    const message = 'model_pricing: expression validation failed (1:18)'
    const notify = vi.spyOn(toast, 'error').mockReturnValue('pricing-error')
    const requests: unknown[] = []
    let finishReload: (() => void) | undefined
    const adapter: AxiosAdapter = async (config) => {
      if (
        config.method === 'get' &&
        ['/api/status', '/api/pricing'].includes(config.url ?? '')
      ) {
        const data =
          config.url === '/api/status'
            ? { success: true, data: {} }
            : { success: true, data: [], vendors: [] }
        return { data, status: 200, statusText: 'OK', headers: {}, config }
      }
      if (
        config.method === 'get' &&
        config.url === '/api/option/model_pricing'
      ) {
        if (requests.length) {
          await new Promise<void>((resolve) => {
            finishReload = resolve
          })
        }
        return {
          data: { success: true, data: snapshot },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      if (
        config.method === 'patch' &&
        config.url === '/api/option/model_pricing'
      ) {
        requests.push(config.data)
        const response = {
          data: { success: false, message },
          status,
          statusText: 'Error',
          headers: {},
          config,
        }
        if (status === 400) {
          throw new AxiosError(
            'Request failed with status code 400',
            'ERR_BAD_REQUEST',
            config,
            undefined,
            response
          )
        }
        return response
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`)
    }
    api.defaults.adapter = adapter
    client = createAppQueryClient()
    render(
      <QueryClientProvider client={client}>
        <ModelPricingPanel modelName='example' />
      </QueryClientProvider>
    )
    const user = userEvent.setup()
    const price = await screen.findByRole('textbox', {
      name: 'Input price',
    })
    await user.clear(price)
    await user.type(price, '3')
    const save = screen.getByRole('button', { name: 'Save model prices' })
    await user.click(save)
    await waitFor(() =>
      expect(notify.mock.calls.map(([text]) => text)).toEqual([message])
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(price).toHaveValue('3')
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    await waitFor(() =>
      expect(notify.mock.calls.map(([text]) => text)).toEqual([
        message,
        message,
      ])
    )
    expect(requests).toHaveLength(2)
    expect(requests[0]).toContain('p * 3')
    await user.click(screen.getByRole('button', { name: 'Reload pricing' }))
    await waitFor(() => expect(finishReload).toBeDefined())
    const scope = screen.getByRole('combobox', { name: 'Pricing scope' })
    expect(scope).toBeDisabled()
    expect(save).toBeDisabled()
    finishReload?.()
    await waitFor(() => expect(scope).toBeEnabled())
  }
)

it('saves only the edited provider while keeping the global model and other provider prices inherited', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'admin', role: 100 })
  usePricingPreferencesStore.setState({ currency: 'USD' })
  const expression = 'tier("base", u("seconds") * 0.4)'
  const effective = {
    'billing_setting.billing_mode': 'tiered_expr',
    'billing_setting.billing_expr': expression,
    'billing_setting.plugin_billing_expr': {
      alpha: 'tier("base", u("seconds") * 0.7)',
    },
  }
  const schema = { seconds: { type: 'number', unit: 'second' } }
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url !== '/api/option/model_pricing') {
      return { data: { success: true, data: [], vendors: [] } }
    }
    const scoped =
      config?.params instanceof URLSearchParams &&
      config.params.get('group') === 'premium'
    return {
      data: {
        success: true,
        data: {
          billing_groups: ['premium'],
          entries: [
            {
              model_name: 'shared',
              version: scoped ? 'group-version' : 'global-version',
              configured: scoped ? {} : effective,
              effective,
              usage_schema: schema,
              plugin_variants: ['alpha', 'beta'].map((key) => ({
                plugin_key: key,
                plugin_name: key,
                usage_schema: schema,
                configured: '',
                effective:
                  key === 'alpha'
                    ? effective['billing_setting.plugin_billing_expr'].alpha
                    : expression,
                compatible: true,
              })),
            },
          ],
          options: pricingOptions({}),
          empty_version: 'empty',
        },
      },
    }
  })
  const patch = vi
    .spyOn(api, 'patch')
    .mockResolvedValue({ data: { success: true } })
  client = createAppQueryClient()
  render(
    <QueryClientProvider client={client}>
      <ModelPricingPanel modelName='shared' />
    </QueryClientProvider>
  )
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('combobox', { name: 'Pricing scope' })
  )
  await user.click(await screen.findByRole('option', { name: /premium$/ }))
  await screen.findByText('Inherited global pricing')
  await user.click(screen.getByRole('tab', { name: 'beta' }))
  const panel = within(screen.getByRole('tabpanel', { name: 'beta' }))
  await user.click(
    panel.getByRole('switch', { name: 'Set separately for this provider' })
  )
  const price = panel.getByRole('textbox', { name: 'seconds' })
  await user.clear(price)
  await user.type(price, '1.5')
  await user.click(screen.getByRole('button', { name: 'Save model prices' }))
  await waitFor(() => expect(patch).toHaveBeenCalledOnce())
  expect(patch.mock.calls[0][1]).toEqual({
    changes: [
      {
        model_name: 'shared',
        scope_group: 'premium',
        expected_version: 'group-version',
        pricing: {
          'billing_setting.plugin_billing_expr': {
            beta: 'tier("base", u("seconds") * 1.5)',
          },
        },
        reset: false,
      },
    ],
  })
})

it('isolates group drafts and saves and restores only the selected price', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'admin', role: 100 })
  usePricingPreferencesStore.setState({ currency: 'USD' })
  const global = {
    'billing_setting.billing_mode': 'tiered_expr',
    'billing_setting.billing_expr': 'tier("standard", p * 1 + c * 2)',
  }
  const prices = new Map<string, typeof global>()
  const user = userEvent.setup()
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url !== '/api/option/model_pricing') {
      return { data: { success: true, data: [], vendors: [] } }
    }
    const group =
      config?.params instanceof URLSearchParams
        ? (config.params.get('group') ?? '')
        : ''
    const saved = group ? prices.get(group) : global
    return {
      data: {
        success: true,
        data: {
          billing_groups: ['A', 'B', 'C'],
          entries: [
            {
              model_name: 'example',
              version: `${group}-v1`,
              configured: saved ?? {},
              effective: saved ?? global,
            },
          ],
          options: pricingOptions({}),
          empty_version: 'empty',
        },
      },
    }
  })
  const patch = vi.spyOn(api, 'patch').mockImplementation(async (_, body) => {
    const {
      changes: [change],
    } = body as {
      changes: { scope_group: string; pricing: typeof global; reset: boolean }[]
    }
    if (change.reset) prices.delete(change.scope_group)
    else prices.set(change.scope_group, change.pricing)
    return { data: { success: true } }
  })
  client = createAppQueryClient()
  render(
    <QueryClientProvider client={client}>
      <ModelPricingPanel modelName='example' />
    </QueryClientProvider>
  )
  const choose = async (group: string) => {
    await user.click(
      await screen.findByRole('combobox', { name: 'Pricing scope' })
    )
    await user.click(
      await screen.findByRole('option', { name: new RegExp(`${group}$`) })
    )
  }
  const input = () => screen.findByRole('textbox', { name: 'Input price' })
  await user.type(await input(), '9')
  await choose('A')
  await user.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(await input()).toHaveValue('19')
  await choose('A')
  await user.click(await screen.findByRole('button', { name: 'Discard' }))
  for (const [group, value] of [
    ['A', '3'],
    ['B', '4'],
    ['C', '5'],
  ] as const) {
    if (group !== 'A') await choose(group)
    expect(await screen.findByText('Inherited global pricing')).toBeVisible()
    const price = await input()
    expect(price).toHaveValue('1')
    await user.clear(price)
    await user.type(price, value)
    await user.click(screen.getByRole('button', { name: 'Save model prices' }))
    expect(await screen.findByText('Group-specific pricing')).toBeVisible()
    expect(prices.get(group)?.['billing_setting.billing_expr']).toContain(
      `p * ${value}`
    )
  }
  await choose('A')
  expect(await input()).toHaveValue('3')
  await user.click(
    await screen.findByRole('button', { name: 'Restore global pricing' })
  )
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Restore global pricing',
    })
  )
  expect(await screen.findByText('Inherited global pricing')).toBeVisible()
  expect(await input()).toHaveValue('1')
  expect([...prices.keys()]).toEqual(['B', 'C'])
  expect(patch).toHaveBeenCalledTimes(4)
})
