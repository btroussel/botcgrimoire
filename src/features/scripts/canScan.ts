// Only the installed app on a touch screen offers the camera QR scanner. Kept separate from
// QrScanner.tsx so checking capability does not pull the QR decoder into the initial bundle.
import { isWeb } from '../../store/browser'

export const canScan = isWeb && typeof navigator.mediaDevices?.getUserMedia === 'function'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(display-mode: standalone) and (pointer: coarse)').matches
