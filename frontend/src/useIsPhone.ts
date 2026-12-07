import { useSyncExternalStore } from 'react'

// The same width as the phone rules in index.css.
const query = window.matchMedia('(max-width: 800px)')

function subscribe(onChange: () => void) {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

// True on a narrow screen, and updates if the window is resized or the phone is turned.
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => query.matches)
}
