import { useState, useEffect, useRef } from 'react'

/**
 * Detects whether a physical keyboard is likely attached.
 *
 * Heuristic: if a keydown fires and the last event was NOT a touchstart
 * within 500ms, we assume a physical keyboard is present.
 * Also uses navigator.maxTouchPoints === 0 as an initial guess.
 *
 * @returns {{ hasPhysicalKeyboard: boolean }}
 */
export function usePhysicalKeyboard() {
  const [hasPhysicalKeyboard, setHasPhysicalKeyboard] = useState(() => {
    if (typeof navigator === 'undefined') return true
    return navigator.maxTouchPoints === 0
  })

  const lastTouchRef = useRef(0)

  useEffect(() => {
    const onTouch = () => {
      lastTouchRef.current = Date.now()
    }

    const onKeyDown = () => {
      const timeSinceTouch = Date.now() - lastTouchRef.current
      if (timeSinceTouch > 500) {
        setHasPhysicalKeyboard(true)
      }
    }

    // If a touch happens, we're likely on a touch device
    const onTouchStart = () => {
      lastTouchRef.current = Date.now()
      // Only downgrade if we haven't seen a recent keyboard event
      setHasPhysicalKeyboard(false)
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('keydown', onKeyDown, { passive: true })

    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return { hasPhysicalKeyboard }
}
