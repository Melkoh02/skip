import type { FirebaseOptions } from 'firebase/app'

/** With `VITE_EMULATOR=1` the app uses the Firebase emulators on this computer. */
export const EMULATOR = import.meta.env.VITE_EMULATOR === '1'

/**
 * Which Firebase project keeps the accounts. These values are public: firestore.rules is what
 * protects the data. Without them Skip works on one device and offers no sign-in.
 */
const PROJECT: FirebaseOptions | null = {
  apiKey: 'AIzaSyBmjaVQ5WHwdWO6GAAATJSzsyEQp7fRaYw',
  // The app's own address, so Google's window shows it and no browser blocks its storage.
  authDomain: 'skip.melkoh.dev',
  projectId: 'melkoh-skip',
  appId: '1:674681081559:web:0cbface664dc32ecbdea92',
}

export const CONFIG: FirebaseOptions | null = EMULATOR ? { apiKey: 'demo', projectId: 'demo-skip', authDomain: 'localhost' } : PROJECT
export const canSignIn = !!CONFIG
