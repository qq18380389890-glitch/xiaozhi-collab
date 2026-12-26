import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

/** One tooltip for the whole grid, including rows inside modal portals. */
export default function HelpTips() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!
    let id = 0,
      active: HTMLElement | null = null
    const hide = () => {
      window.clearTimeout(id)
      active = null
      el.hidden = true
    }
    function show(e: Event) {
      if ('pointerType' in e && e.pointerType === 'touch') return
      const trigger = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null
      if (trigger === active) return
      hide()
      const tip = trigger?.dataset.tip
      if (!trigger || !tip || trigger.getAttribute('aria-expanded') === 'true') return
      active = trigger
      id = window.setTimeout(() => {
        if (!trigger.isConnected || !trigger.matches(':hover,:focus-visible')) {
          hide()
          return
        }
        const r = trigger.getBoundingClientRect()
        el.firstElementChild!.textContent = tip
        el.hidden = false
        el.style.left = '0px'
        const wantsRight = trigger.dataset.tipSide === 'right'
        el.dataset.side = wantsRight ? 'right' : 'top'
        const right = wantsRight && r.right + el.offsetWidth + 16 <= window.innerWidth
        if (!right) el.dataset.side = 'top'
        const h = el.offsetHeight,
          w = el.offsetWidth
        const below = trigger.dataset.tipSide === 'bottom' && r.bottom + h + 12 <= window.innerHeight
        const above = !below && r.top > h + 12
        const center = r.x + r.width / 2
        const left = right
          ? r.right + 8
          : Math.max(8, Math.min(center - w / 2, window.innerWidth - w - 8))
        const top = right ? r.top + (r.height - h) / 2 : above ? r.top - h - 8 : r.bottom + 8
        el.style.left = left + 'px'
        el.style.top = Math.max(6, Math.min(window.innerHeight - h - 6, top)) + 'px'
        el.style.setProperty('--tip-center', Math.max(6, Math.min(w - 6, center - left)) + 'px')
        el.dataset.side = right ? 'right' : above ? 'top' : 'bottom'
      }, 360)
    }
    function exit(e: Event) {
      if (
        active &&
        e instanceof MouseEvent &&
        (!(e.relatedTarget instanceof Node) || !active.contains(e.relatedTarget))
      )
        hide()
    }
    const events = ['focusout', 'pointerdown', 'scroll', 'keydown', 'wheel']
    for (const event of events) document.addEventListener(event, hide, true)
    document.addEventListener('pointerover', show)
    document.addEventListener('pointerout', exit)
    document.addEventListener('focusin', show)
    window.addEventListener('resize', hide)
    return () => {
      hide()
      for (const event of events) document.removeEventListener(event, hide, true)
      document.removeEventListener('pointerover', show)
      document.removeEventListener('pointerout', exit)
      document.removeEventListener('focusin', show)
      window.removeEventListener('resize', hide)
    }
  }, [])
  return createPortal(
    <div className="help-tip" hidden ref={ref} role="tooltip">
      <span />
    </div>,
    document.body,
  )
}
