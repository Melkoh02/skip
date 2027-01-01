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
  createRoot(document.getElementById('away')!).render(<StrictMode><Away /></StrictMode>)
  if (!(await claimWindow())) return set({ elsewhere: true })
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
  await startKeeping()
  startKeys()
  startBack()
  startScrambles()
  startAccount()
}
startOffline()
void start()
