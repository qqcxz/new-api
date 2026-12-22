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
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import {
  WebPreview,
  WebPreviewBody,
  WebPreviewUrl,
  WebPreviewConsole,
} from '../web-preview'

it('keeps URL drafts until Enter and caps permissions supplied by preview callers', () => {
  const view = render(
    <WebPreview defaultUrl='https://one.example'>
      <WebPreviewUrl />
      <WebPreviewBody
        sandbox='allow-scripts allow-popups allow-same-origin'
        allow='camera *'
        referrerPolicy='unsafe-url'
      />
    </WebPreview>
  )
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'https://two.example' } })
  expect(screen.getByTitle('Preview')).toHaveAttribute(
    'src',
    'https://one.example'
  )
  fireEvent.keyDown(input, { key: 'Enter' })
  const frame = screen.getByTitle('Preview')
  expect(frame).toHaveAttribute('src', 'https://two.example')
  expect(frame).toHaveAttribute('sandbox', 'allow-scripts')
  expect(frame).toHaveAttribute('allow', "camera 'none'; microphone 'none'")
  expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer')
  view.rerender(
    <WebPreview>
      <WebPreviewBody sandbox='' srcDoc='<p>preview</p>' />
    </WebPreview>
  )
  expect(screen.getByTitle('Preview')).toHaveAttribute('sandbox', '')
})

it('accepts duplicate console entries and keeps each existing log when prepending', () => {
  const log = {
    message: 'same',
    level: 'log' as const,
    timestamp: new Date(123),
  }
  const logs = [log, { ...log }]
  const view = render(
    <WebPreview>
      <WebPreviewConsole logs={logs} />
    </WebPreview>
  )
  fireEvent.click(screen.getByRole('button', { name: 'Console' }))
  const existing = screen.getAllByText('same')
  view.rerender(
    <WebPreview>
      <WebPreviewConsole logs={[{ ...log, message: 'before' }, ...logs]} />
    </WebPreview>
  )
  expect(screen.getAllByText('same')[0]).toBe(existing[0])
})
