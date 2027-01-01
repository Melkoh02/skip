import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { trainOne } from '../actions'
import { caseBy } from '../cube/cases'
import { search, type Hit } from '../search'
import { close, useSkip } from '../store'
import { Dialog } from './Dialog'
import { CasePicture, I, Press } from './pieces'

/** On a phone: pull it down, or tap it. */
function Handle() {
  const from = useRef<number | null>(null)
  const sheet = (e: PointerEvent<HTMLElement>) => e.currentTarget.closest('dialog')!
  const end = (e: PointerEvent<HTMLElement>) => { from.current = null; sheet(e).style.translate = '' }
  return (
    <Press className="handle" aria-label="Close" onClick={close}
      onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => { if (from.current !== null) sheet(e).style.translate = `0 ${Math.max(0, e.clientY - from.current)}px` }}
      onPointerUp={(e) => { const far = from.current !== null && e.clientY - from.current > 50; if (far) close(); else end(e) }}
      onPointerCancel={end}><i /></Press>
  )
}

/** Everything, by typing. */
export function Bar() {
  const [text, setText] = useState(''), [at, setAt] = useState(0), list = useRef<HTMLUListElement>(null)
  useSkip((s) => s.version)
  const hits = search(text)
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [at, text])
  const choose = (hit?: Hit) => { if (hit) { close(); hit.go() } }
  const keys = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (by && hits.length) { e.preventDefault(); setAt((at + by + hits.length) % hits.length) }
    else if (e.key === 'Tab' && hits[at]?.key) { e.preventDefault(); close(); trainOne(hits[at].key) }
  }
  return (
    <Dialog name="bar" label="Search and commands" close={close}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); choose(hits[at]) }}>
        <I n="find" />
        <input autoFocus value={text} onChange={(e) => { setText(e.target.value); setAt(0) }} onKeyDown={keys} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go" placeholder="Event, case, time, average…" aria-label="Search and commands" />
        <Press className="tool" aria-label="Close" onClick={close}><I n="x" /></Press>
      </form>
      <ul ref={list}>
        {hits.map((hit, i) => (
          <li key={`${hit.name} ${hit.more ?? ''}`}>
            <Press aria-selected={i === at} onClick={() => choose(hit)}>
              {hit.key ? <CasePicture one={caseBy(hit.key)!} /> : <I n={hit.icon ?? 'next'} />}
              <span>{hit.name}{hit.more && <small>{hit.more}</small>}</span>
              {hit.answer && <strong>{hit.answer}</strong>}
              {hit.key && i === at && <small className="keys-only"><kbd>Tab</kbd> drill</small>}
              {hit.keys && <span className="keys-only keys">{hit.keys.split(' ').map((key) => <kbd key={key}>{key}</kbd>)}</span>}
            </Press>
          </li>
        ))}
        {!hits.length && <li><p>Nothing by that name. Try “t perm”, “4x4”, “ao100” or “12.34”.</p></li>}
      </ul>
      <Handle />
    </Dialog>
  )
}
