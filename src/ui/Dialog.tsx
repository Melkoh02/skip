import { useEffect, useRef, type ReactNode } from 'react'

/** Something that has to be answered or closed first. The browser keeps the focus inside. */
export function Dialog({ name, label, close, children }: { name: string; label: string; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = box.current!
    dialog.showModal()
    // The first button would otherwise light up as if it was chosen.
    if (!dialog.querySelector('[autofocus], input:focus')) dialog.focus()
    return () => dialog.close()
  }, [])
  return <dialog ref={box} className={name} tabIndex={-1} aria-label={label} onCancel={(e) => { e.preventDefault(); close() }} onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}>{children}</dialog>
}
