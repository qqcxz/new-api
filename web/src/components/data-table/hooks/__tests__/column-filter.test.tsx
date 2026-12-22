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

import type { ColumnFiltersState, OnChangeFn } from '@tanstack/react-table'
import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { useTableUrlState } from '@/hooks/use-table-url-state'

import { useDebouncedColumnFilter } from '../use-debounced-column-filter'

afterEach(() => vi.useRealTimers())
it('discards a pending search on an external filter change without writing stale values back', () => {
  vi.useFakeTimers()
  const update = vi.fn<OnChangeFn<ColumnFiltersState>>()
  const hook = renderHook(
    (value: string) =>
      useDebouncedColumnFilter({
        columnFilters: [{ id: 'model', value }],
        columnId: 'model',
        onColumnFiltersChange: update,
      }),
    { initialProps: 'one' }
  )
  act(() => hook.result.current.setInputValue('local'))
  hook.rerender('external')
  act(() => {
    vi.advanceTimersByTime(500)
  })
  expect(hook.result.current.inputValue).toBe('external')
  expect(update).not.toHaveBeenCalled()
  act(() => hook.result.current.resetInput())
  act(() => {
    vi.advanceTimersByTime(500)
  })
  expect(update).toHaveBeenCalledOnce()
})

it('waits for composition to finish and merges the settled filter with other columns', () => {
  vi.useFakeTimers()
  let filters: ColumnFiltersState = [{ id: 'tag', value: 'team' }]
  const hook = renderHook(() =>
    useDebouncedColumnFilter({
      columnFilters: filters,
      columnId: 'model',
      onColumnFiltersChange: (next) => {
        filters = typeof next === 'function' ? next(filters) : next
      },
    })
  )
  act(() => {
    hook.result.current.onCompositionStart()
    hook.result.current.setInputValue('mo')
  })
  act(() => {
    vi.advanceTimersByTime(500)
  })
  expect(filters).toHaveLength(1)
  act(() =>
    hook.result.current.onCompositionEnd({
      currentTarget: { value: '模型' },
    } as React.CompositionEvent<HTMLInputElement>)
  )
  act(() => {
    vi.advanceTimersByTime(500)
  })
  expect(filters).toEqual([
    { id: 'tag', value: 'team' },
    { id: 'model', value: '模型' },
  ])
})

it('clears absent or malformed array filters while preserving unrelated URL keys', () => {
  const initialSearch = {}
  const navigate = vi.fn()
  const hook = renderHook(() =>
    useTableUrlState({
      search: initialSearch,
      navigate,
      columnFilters: [{ columnId: 'group', searchKey: 'group', type: 'array' }],
    })
  )
  for (const filters of [
    [],
    [{ id: 'group', value: null }],
    [{ id: 'group', value: ['a'] }],
  ]) {
    act(() => hook.result.current.onColumnFiltersChange(filters))
    const search = navigate.mock.lastCall?.[0].search
    expect(search({ other: 1, page: 3 })).toEqual({
      other: 1,
      page: undefined,
      group: filters.length && filters[0].value ? ['a'] : undefined,
    })
  }
})
