export type TopbarPopoverId = 'sound' | 'install'

const EVENT_NAME = 'rd:topbar-popover-open'

/** Notify sibling header popovers so only one expandable panel stays open. */
export function announceTopbarPopoverOpen(id: TopbarPopoverId): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<TopbarPopoverId>(EVENT_NAME, { detail: id }))
  }
}

export function onTopbarPopoverOpen(listener: (id: TopbarPopoverId) => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const handle = (event: Event) => listener((event as CustomEvent<TopbarPopoverId>).detail)
  window.addEventListener(EVENT_NAME, handle)
  return () => window.removeEventListener(EVENT_NAME, handle)
}
