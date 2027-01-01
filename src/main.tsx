import '@fontsource-variable/hanken-grotesk'
import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import { App, Away } from './App'
import { startOffline } from './install'
import { startKeeping } from './keep'
import { startBack, startKeys } from './keys'
import { startScrambles } from './scramble/queue'
import { set } from './store'
import './styles.css'
import { startAccount } from './sync/account'
import { claimWindow } from './window'

async function start() {
  createRoot(document.getElementById('away')!).render(<StrictMode><Away onTakeOver={takeOver} /></StrictMode>)
  if (await claimWindow()) await run(); else set({ elsewhere: true })
}
/** Goes on in this page: a reload would let go for a moment, and the other window could take it back. */
async function takeOver() {
  if (!(await claimWindow(true))) return
  set({ elsewhere: false })
  await run()
}
async function run() {
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
  await startKeeping()
  startKeys()
  startBack()
  startScrambles()
  startAccount()
}
startOffline()
void start()
