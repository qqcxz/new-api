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
import { QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { createAppQueryClient } from '@/lib/query-client'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { Route } from '@/routes/_authenticated/chat/$chatId'
import { Route as ChatRedirect } from '@/routes/_authenticated/chat2link'
import { useAuthStore } from '@/stores/auth-store'

import { resolveChatUrl } from '../lib/chat-links'

let client: ReturnType<typeof createAppQueryClient>
beforeEach(() => {
  client = createAppQueryClient()
  client.setDefaultOptions({ queries: { retry: false } })
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  useAuthStore.getState().auth.setUser({ id: 1, username: 'one', role: 1 })
})
afterEach(() => {
  cleanup()
  client.clear()
  localStorage.removeItem('status')
  useAuthStore.getState().auth.reset()
  vi.restoreAllMocks()
})

async function renderChat(chatId = '0') {
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const chat = createRoute({
    getParentRoute: () => auth,
    path: 'chat/$chatId',
    component: Route.options.component,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([chat])]),
    history: createMemoryHistory({ initialEntries: [`/chat/${chatId}`] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

it('uses the original preset id after filtering and delegates media only to the HTTPS origin', async () => {
  client.setQueryData(STATUS_QUERY_KEY, {
    chats: [
      {},
      { Video: 'https://video.example/room' },
      { Other: 'https://other.example/' },
    ],
  })
  await renderChat('1')
  const frame = screen.getByTitle('Chat preset: Video')
  expect(frame).toHaveAttribute(
    'sandbox',
    'allow-scripts allow-forms allow-same-origin'
  )
  expect(frame).toHaveAttribute(
    'allow',
    'camera https://video.example; microphone https://video.example'
  )
  expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer')
  act(() => {
    client.setQueryData(STATUS_QUERY_KEY, {
      chats: [{}, { Video: `${window.location.origin}/room` }],
    })
  })
  await waitFor(() => expect(frame).not.toBeInTheDocument())
  const same = screen.getByTitle('Chat preset: Video')
  expect(same).toHaveAttribute('sandbox', 'allow-scripts allow-forms')
  expect(same).toHaveAttribute('allow', "camera 'none'; microphone 'none'")
})

it.each([
  'http://chat.example/?key={key}',
  'https://{key}.example/',
  'https://name:pwd@chat.example/?key={key}',
  'https://bad host/{key}',
  'https://{address}/?key={key}',
])('rejects unsafe web template %s before fetching a key', async (template) => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: { items: [] } } })
  client.setQueryData(STATUS_QUERY_KEY, { chats: [{ Test: template }] })
  await renderChat()
  expect(get).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent('Unable to open chat')
  expect(
    resolveChatUrl({
      template,
      apiKey: 'dummy',
      serverAddress: 'https://gateway.example',
    })
  ).toBe('')
})

it('does not authorize a cached recipient before server status and omits a key for public chat', async () => {
  localStorage.setItem(
    'status',
    JSON.stringify({ chats: [{ Old: 'https://old.example/?key={key}' }] })
  )
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/status') return new Promise(() => {})
    return { data: { success: true, data: { items: [] } } }
  })
  await renderChat()
  expect(get.mock.calls.map(([url]) => url)).toEqual(['/api/status'])
  act(() => {
    client.setQueryData(STATUS_QUERY_KEY, {
      chats: [{ Public: 'http://public.example/' }],
    })
  })
  const frame = await screen.findByTitle('Chat preset: Public')
  expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-forms')
  expect(frame).toHaveAttribute('allow', "camera 'none'; microphone 'none'")
})

it('keeps the HTTPS template contract and drops the previous user key on account change', async () => {
  client.setQueryData(STATUS_QUERY_KEY, {
    chats: [{ Chat: 'https://chat.example/?key={key}&url={address}' }],
    server_address: 'https://gateway.example',
  })
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { items: [{ status: 1, id: 2 }] } },
  })
  vi.spyOn(api, 'post')
    .mockResolvedValueOnce({
      data: { success: true, data: { key: 'fixture' } },
    })
    .mockResolvedValue({ data: { success: false, message: 'sensitive-error' } })
  const notify = vi.spyOn(toast, 'error')
  await renderChat()
  expect(await screen.findByTitle('Chat preset: Chat')).toHaveAttribute(
    'src',
    'https://chat.example/?key=sk-fixture&url=https%3A%2F%2Fgateway.example'
  )
  act(() =>
    useAuthStore.getState().auth.setUser({ id: 3, username: 'two', role: 1 })
  )
  expect(screen.queryByTitle('Chat preset: Chat')).toBeNull()
  expect(await screen.findByRole('alert')).not.toHaveTextContent(
    'sensitive-error'
  )
  expect(notify).not.toHaveBeenCalled()
})

it.each([
  'ccswitch',
  'ama://set-api-key?server={address}&key={key}',
  'cherrystudio://providers/api-keys?v=1&data={cherryConfig}',
])('preserves configured native clients %s', (template) => {
  const resolved = resolveChatUrl({
    template,
    apiKey: 'fixture',
    serverAddress: 'https://relay.example',
  })
  expect(resolved).toBeTruthy()
  expect(resolved.startsWith(template.split('?')[0])).toBe(true)
  expect(resolved).not.toContain('{key}')
  expect(resolved).not.toContain('{cherryConfig}')
})

it('redirects public web chat without a key request or a referrer', async () => {
  client.setQueryData(STATUS_QUERY_KEY, {
    chats: [{ Client: 'https://client.example/' }],
  })
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: { items: [] } } })
  const follow = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {})
  const router = createRouter({
    routeTree: createRootRoute({ component: ChatRedirect.options.component }),
    history: createMemoryHistory(),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  expect(get).not.toHaveBeenCalled()
  expect(follow).toHaveBeenCalledOnce()
  expect(follow.mock.contexts[0]).toHaveProperty(
    'referrerPolicy',
    'no-referrer'
  )
  expect(follow.mock.contexts[0]).toHaveProperty(
    'href',
    'https://client.example/'
  )
})

it('does not retrieve a key after the session changes during token discovery', async () => {
  let finish: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    chats: [{ Chat: 'https://chat.example/?key={key}' }],
  })
  vi.spyOn(api, 'get').mockImplementation(async () => {
    await pending
    return { data: { success: true, data: { items: [{ status: 1, id: 2 }] } } }
  })
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true, data: { key: 'fixture' } } })
  await renderChat()
  act(() => useAuthStore.getState().auth.reset())
  await act(async () => {
    finish()
    await pending
  })
  expect(post).not.toHaveBeenCalled()
  expect(screen.queryByTitle('Chat preset: Chat')).toBeNull()
})
