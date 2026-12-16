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
import { EXCLUDED_GROUPS, FILTER_ALL, QUOTA_TYPE_VALUES } from '../constants'
import type { PricingModel, GroupPrice } from '../types'

// ----------------------------------------------------------------------------
// Model Helper Utilities
// ----------------------------------------------------------------------------

/**
 * Get available groups for a model
 */
export function getAvailableGroups(
  model: PricingModel,
  usableGroup: Record<string, { desc: string; ratio: number }>
): string[] {
  const modelEnableGroups = Array.isArray(model.enable_groups)
    ? model.enable_groups
    : []

  return Object.keys(usableGroup)
    .filter((g) => !EXCLUDED_GROUPS.includes(g))
    .filter((g) => modelEnableGroups.includes(g))
}

/**
 * Read a configured group ratio while preserving valid zero ratios.
 */
export function getConfiguredGroupRatio(
  groupRatio: Record<string, number>,
  group: string
): number {
  const ratio = groupRatio[group]
  return typeof ratio === 'number' && Number.isFinite(ratio) ? ratio : 1
}

/**
 * Resolve the group ratio used by model square summary prices.
 *
 * When no specific group is selected, the model square shows the best price
 * available to the viewer. When a group filter is active, it shows that
 * group's price instead.
 */
export function getDisplayGroupRatio(
  model: PricingModel,
  selectedGroup?: string
): number {
  const modelEnableGroups = Array.isArray(model.enable_groups)
    ? model.enable_groups
    : []
  const groupRatio = model.group_ratio || {}

  if (
    selectedGroup &&
    selectedGroup !== FILTER_ALL &&
    modelEnableGroups.includes(selectedGroup)
  ) {
    return getConfiguredGroupRatio(groupRatio, selectedGroup)
  }

  if (modelEnableGroups.length === 0) {
    return 1
  }

  let minRatio = Number.POSITIVE_INFINITY

  for (const group of modelEnableGroups) {
    const ratio = groupRatio[group]
    if (
      typeof ratio === 'number' &&
      Number.isFinite(ratio) &&
      ratio < minRatio
    ) {
      minRatio = ratio
    }
  }

  return minRatio === Number.POSITIVE_INFINITY ? 1 : minRatio
}

/**
 * Replace model placeholder in endpoint path
 */
export function replaceModelInPath(path: string, modelName: string): string {
  return path.replaceAll('{model}', modelName)
}

/**
 * Check if model is token-based pricing
 */
export function isTokenBasedModel(model: PricingModel): boolean {
  return model.quota_type === QUOTA_TYPE_VALUES.TOKEN
}

// A variant is a complete price, including the absence of optional fields.
// Never copy model metadata or channel availability from a price variant.
function priceFields(price: GroupPrice): GroupPrice {
  return {
    quota_type: price.quota_type,
    model_ratio: price.model_ratio,
    model_price: price.model_price,
    completion_ratio: price.completion_ratio,
    cache_ratio: price.cache_ratio,
    create_cache_ratio: price.create_cache_ratio,
    image_ratio: price.image_ratio,
    audio_ratio: price.audio_ratio,
    audio_completion_ratio: price.audio_completion_ratio,
    billing_mode: price.billing_mode,
    billing_expr: price.billing_expr,
    billing_plugin_variants: price.billing_plugin_variants,
    ordinary_pricing: price.ordinary_pricing,
  }
}

export function forBillingGroup(
  model: PricingModel,
  group: string
): PricingModel {
  const price = model.group_pricing?.[group] ?? model
  return {
    ...model,
    ...priceFields(price),
    group_pricing: undefined,
    pricesVary: false,
    enable_groups: [group],
  }
}

export function groupPriceSummary(model: PricingModel): PricingModel {
  const groups = model.enable_groups ?? []
  if (!groups.length) return model
  const ratios = model.group_ratio ?? {}
  const first = groups.reduce((best, g) =>
    getConfiguredGroupRatio(ratios, g) < getConfiguredGroupRatio(ratios, best)
      ? g
      : best
  )
  if (!model.group_pricing) {
    const ratio = getConfiguredGroupRatio(ratios, first)
    return groups.some((g) => getConfiguredGroupRatio(ratios, g) !== ratio)
      ? { ...model, pricesVary: true }
      : model
  }
  const signatures = new Set(
    groups.map((g) => {
      const price = priceFields(model.group_pricing?.[g] ?? model)
      const ratio = getConfiguredGroupRatio(ratios, g)
      if (!price.billing_plugin_variants?.length) {
        if (price.billing_mode === 'tiered_expr') {
          return JSON.stringify([price.billing_expr, ratio])
        }
        if (price.quota_type === 1) {
          return JSON.stringify(['request', (price.model_price ?? 0) * ratio])
        }
        price.model_ratio *= ratio
        return JSON.stringify(price)
      }
      return JSON.stringify([price, ratio])
    })
  )
  const prices = Object.fromEntries(
    groups.map((g) => [g, priceFields(model.group_pricing?.[g] ?? model)])
  )
  return {
    ...model,
    ...prices[first],
    group_pricing: prices,
    pricesVary: signatures.size > 1,
  }
}
