'use client'

import { useEffect } from 'react'

let lockCount = 0
let originalOverflow: string | null = null
let originalPaddingRight: string | null = null

export function useScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof window === 'undefined') return

    if (lockCount === 0) {
      const currentOverflow = document.body.style.overflow
      originalOverflow = currentOverflow === 'hidden' ? '' : currentOverflow
      originalPaddingRight = document.body.style.paddingRight

      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
      if (scrollbarWidth > 0) {
        const computedPaddingRight = parseFloat(window.getComputedStyle(document.body).paddingRight) || 0
        document.body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`
      }
      document.body.style.overflow = 'hidden'
    }
    lockCount++

    return () => {
      lockCount--
      if (lockCount <= 0) {
        lockCount = 0
        document.body.style.overflow = originalOverflow ?? ''
        document.body.style.paddingRight = originalPaddingRight ?? ''
        originalOverflow = null
        originalPaddingRight = null
      }
    }
  }, [locked])
}
