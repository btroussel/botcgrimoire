// Single lazy entry for both QR encoder and camera scanner so Metro keeps the shared `qr`
// package inside one on-demand chunk instead of hoisting it into the initial `__common` bundle.
export { QrScanner } from './QrScanner'
export { ShareQr } from '../../ui/QrCode'
