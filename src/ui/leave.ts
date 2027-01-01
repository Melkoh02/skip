import { useLayoutEffect, type RefObject } from 'react'

/**
 * Lets something that closes move out of sight. React takes the real one away at once, so the page
 * can be used right away, and a copy nobody can touch plays the last bit.
 */
export function useLeaving(box: RefObject<HTMLElement | null>, when: () => boolean = () => true) {
  useLayoutEffect(() => {
    const real = box.current, parent = real?.parentElement
    if (!real || !parent) return
    return () => {
      const copy = document.createElement('div'), scrolled = [...real.querySelectorAll('*')].map((one) => one.scrollTop)
      for (const { name, value } of real.attributes) copy.setAttribute(name, value)
      copy.append(...[...real.childNodes].map((node) => node.cloneNode(true)))
      for (const name of ['role', 'aria-label', 'tabindex']) copy.removeAttribute(name)
      copy.classList.add('leaving')
      copy.inert = true
      copy.popover = 'manual'
      queueMicrotask(() => {
        if (real.isConnected || !parent.isConnected || !when()) return
        parent.append(copy)
        copy.showPopover()
        copy.querySelectorAll('*').forEach((one, i) => { if (scrolled[i]) one.scrollTop = scrolled[i] })
        // Without animations there is nothing to wait for.
        void Promise.allSettled(copy.getAnimations({ subtree: false }).map(({ finished }) => finished)).then(() => copy.remove())
      })
    }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when it goes away
  }, [])
}
