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
import { useEffect, useState } from 'react'

// Schedule only the next visible deadline. Background tabs can miss timers.
export function useExpiryClock(
  deadlines: number[],
  remainingDays = false
): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!deadlines.length) return
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      let next = Infinity
      for (const deadline of deadlines) {
        if (deadline <= current) continue
        const day = 86_400_000
        const boundary = remainingDays
          ? current + ((deadline - current - 1) % day || day)
          : deadline
        next = Math.min(next, deadline, boundary)
      }
      if (Number.isFinite(next)) {
        timer = window.setTimeout(
          refresh,
          Math.min(next - current, 2_147_483_647)
        )
      }
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [deadlines, remainingDays])
  return now
}
