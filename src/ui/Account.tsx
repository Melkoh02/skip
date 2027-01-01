import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { close } from '../store'
import { confirmVerified, deleteAccount, explain, load, signOut, stepBack, syncNow, takeOver, unsent, useAccount } from '../sync/account'
import type { SyncStatus } from '../sync/engine'
import { Press } from './pieces'

const SAYS: Record<SyncStatus, string> = { syncing: 'Syncing', synced: 'Synced', waiting: 'Waiting for a connection', attention: 'Some changes can’t sync', updateNeeded: 'Reload to update Skip' }

type Page = 'in' | 'up' | 'reset' | 'password' | 'email' | 'delete' | 'leave' | ''

const Field = ({ label, name, type = 'password', complete, min }: { label: string; name: string; type?: string; complete: string; min?: number }) =>
  <label className="login">{label}<input name={name} type={type} autoComplete={complete} required minLength={min} /></label>

/** Signing in, and everything about the account. */
export function AccountSheet() {
  const { state, email, hasPassword, sync } = useAccount()
  const [page, setPage] = useState<Page>(''), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), [told, setTold] = useState(''), [count, setCount] = useState(0)
  // Fetched now, because a browser only allows Google's window right after a press.
  useEffect(() => { load().catch((error) => setWrong(explain(error))) }, [])
  const show = (next: Page) => { setPage(next); setWrong(''); setTold('') }
  const run = async (work: () => Promise<unknown>, done = '') => {
    setBusy(true); setWrong(''); setTold('')
    try { await work(); if (done) setTold(done) } catch (error) { setWrong(explain(error)) } finally { setBusy(false) }
  }
  const form = (work: (get: (name: string) => string) => Promise<unknown>, button: string, fields: ReactNode, done = '', next?: Page) => (
    <form key={page} onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      void run(async () => { await work((name) => String(data.get(name) ?? '')); if (next !== undefined) setPage(next) }, done)
    }}>{fields}{wrong && <p className="wrong" role="alert">{wrong}</p>}<button className="primary" disabled={busy}>{button}</button></form>
  )
  const google = <Press className="soft" disabled={busy} onClick={() => run(async () => (await load()).signInWithGoogle())}>Continue with Google</Press>
  const link = (to: Page, text: string) => <Press onClick={() => show(to)}>{text}</Press>

  let title = 'Sign in', body: ReactNode
  if (state === 'loading') body = <p>One moment.</p>
  else if (state === 'none') {
    if (page === 'reset') {
      title = 'New password'
      body = <>{form(async (get) => (await load()).sendReset(get('email')), 'Send the link', <Field label="Email" name="email" type="email" complete="username" />, 'If that address has an account, a link is on its way.')}<div className="links">{link('', 'Back')}</div></>
    } else {
      const up = page === 'up'
      title = up ? 'Create an account' : 'Sign in'
      body = (
        <>
          <p>See your solves on every device. What is on this one is added to your account.</p>
          {google}
          <span className="or">or</span>
          {form(async (get) => { const loaded = await load(); await (up ? loaded.signUp : loaded.signInWithEmail)(get('email'), get('password')) }, up ? 'Create account' : 'Sign in',
            <><Field label="Email" name="email" type="email" complete="username" /><Field label={up ? 'Password, at least 8 characters' : 'Password'} name="password" complete={up ? 'new-password' : 'current-password'} min={up ? 8 : undefined} /></>)}
          <div className="links">{up ? link('', 'I have an account') : <>{link('up', 'Create an account')}{link('reset', 'Forgot password')}</>}</div>
        </>
      )
    }
  } else if (state === 'unverified') {
    title = 'Confirm your email'
    body = (
      <>
        <p>Open the link we sent to {email}. Syncing starts after that. Until then everything stays on this device.</p>
        <Press className="primary" disabled={busy} onClick={() => run(async () => { if (!(await confirmVerified())) setTold('Not confirmed yet. The email may be in your spam folder.') })}>I opened it</Press>
        <div className="links"><Press disabled={busy} onClick={() => run(async () => (await load()).sendVerification(), 'Sent again.')}>Send it again</Press><Press disabled={busy} onClick={() => run(stepBack)}>Use another account</Press></div>
      </>
    )
  } else if (state === 'stranger') {
    title = 'Someone else’s changes'
    body = (
      <>
        <p>This device has changes from another account that were never synced. Signing in as {email} removes them.</p>
        <Press className="primary" disabled={busy} onClick={() => run(stepBack)}>Keep them and sign out</Press>
        <Press className="soft" disabled={busy} onClick={() => run(takeOver)}>Remove them and go on</Press>
      </>
    )
  } else if (page === 'password') {
    title = 'Change password'
    body = <>{form(async (get) => (await load()).changePassword(get('now'), get('next')), 'Change password', <><Field label="Password now" name="now" complete="current-password" /><Field label="New password, at least 8 characters" name="next" complete="new-password" min={8} /></>, 'Your password is changed.', '')}<div className="links">{link('', 'Back')}</div></>
  } else if (page === 'email') {
    title = 'Change email'
    body = <>{form(async (get) => (await load()).changeEmail(get('now'), get('email')), 'Send the link', <><Field label="New email" name="email" type="email" complete="email" /><Field label="Password" name="now" complete="current-password" /></>, 'Open the link we sent to the new address. Then sign in with it.', '')}<div className="links">{link('', 'Back')}</div></>
  } else if (page === 'delete') {
    title = 'Delete account'
    body = <><p>This deletes your account and everything in it for good. Your solves stay on this device.</p>{form(async (get) => { await (await load()).confirmIdentity(hasPassword ? get('now') : null); await deleteAccount() }, 'Delete my account', hasPassword && <Field label="Password" name="now" complete="current-password" />, '', '')}<div className="links">{link('', 'Keep it')}</div></>
  } else if (page === 'leave') {
    title = 'Sign out'
    body = (
      <>
        <p>{count ? `${count} ${count === 1 ? 'change hasn’t' : 'changes haven’t'} synced yet. Signing out now loses ${count === 1 ? 'it' : 'them'}.` : 'Your solves leave this device and stay in your account.'}</p>
        {wrong && <p className="wrong" role="alert">{wrong}</p>}
        <Press className="primary" disabled={busy} onClick={() => run(async () => { await signOut(); close() })}>{count ? 'Sign out anyway' : 'Sign out'}</Press>
        <div className="links">{link('', 'Stay signed in')}</div>
      </>
    )
  } else {
    title = 'Your account'
    body = (
      <>
        <p>{email}<br />{SAYS[sync]}</p>
        {sync === 'updateNeeded' ? <Press className="primary" onClick={() => location.reload()}>Reload</Press> : sync !== 'synced' && <Press className="soft" disabled={sync === 'syncing'} onClick={syncNow}>Sync now</Press>}
        <Press className="soft" disabled={busy} onClick={() => run(async () => { setCount(await unsent()); setPage('leave') })}>Sign out</Press>
        <div className="links">{hasPassword && <>{link('password', 'Change password')}{link('email', 'Change email')}</>}{link('delete', 'Delete account')}</div>
      </>
    )
  }
  const hasForm = (state === 'none') || (state === 'in' && ['password', 'email', 'delete', 'leave'].includes(page))
  return (
    <div className="account">
      <h3>{title}</h3>
      {body}
      {wrong && !hasForm && <p className="wrong" role="alert">{wrong}</p>}
      {told && <p role="status">{told}</p>}
    </div>
  )
}
