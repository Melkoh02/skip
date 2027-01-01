import { useEffect, useRef, type ReactNode } from 'react'
import { useLeaving } from './leave'

/** Something that has to be answered or closed first. The browser keeps the focus inside. */
export function Dialog({ name, label, close, children }: { name: string; label: string; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), outside = useRef(false)
  useLeaving(box)
  useEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    // The first button would otherwise light up as if it was chosen.
    if (!dialog.querySelector('[autofocus], input:focus')) dialog.focus()
    return () => dialog.close()
  }, [])
  // Closing waits for the whole tap. Otherwise what is behind is already back when the finger lifts, and gets pressed.
  return <dialog ref={box} className={name} tabIndex={-1} aria-label={label} onCancel={(e) => { e.preventDefault(); close() }} onPointerDown={(e) => { outside.current = e.target === e.currentTarget }} onClick={(e) => { if (outside.current && e.target === e.currentTarget) close() }}>{children}</dialog>
}
