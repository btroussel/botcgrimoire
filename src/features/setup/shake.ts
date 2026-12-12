// Shaking the phone shakes the open bag. The browser reports the phone's acceleration; the bag
// answers with the opposite push, as a real bag's contents lag behind the hand. The phone passes
// from player to player, so ordinary handling stays under a threshold and moves nothing.
import { useEffect, useRef } from 'react'

// m/s² with gravity removed; handing the phone over stays below it.
const deadzone = 2.5
// Pixels per frame squared of push for each m/s² past the threshold.
const pushPerUnit = 0.16
// A deliberate shake mixes the whole pile, even straight towards the screen.
export const mixAbove = 9

export interface Push { readonly fx: number; readonly fy: number; readonly strength: number }

export const shakePush = (ax: number, ay: number, az = 0): Push | undefined => {
  const m = Math.hypot(ax, ay, az)
  if (m < deadzone) return undefined
  const k = (m - deadzone) / m
  return { fx: -ax * k * pushPerUnit, fy: -ay * k * pushPerUnit, strength: m }
}

// Device axes point right and up with the phone upright; the page's point right and down, and
// turn with the screen.
export const screenAxes = (x: number, y: number, angleDegrees: number): readonly [number, number] => {
  const angle = angleDegrees * Math.PI / 180, dy = -y
  return [x * Math.cos(angle) + dy * Math.sin(angle), -x * Math.sin(angle) + dy * Math.cos(angle)]
}

export const canShake = () => typeof DeviceMotionEvent !== 'undefined' && navigator.maxTouchPoints > 0

// Only the switch may prompt. Some browsers expose the API without a working sensor,
// so wait for an actual reading before suggesting the gesture to players.
export const askForShakes = async (): Promise<boolean> => {
  if (!canShake()) return false
  const request = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
  try {
    if (request && await request.call(DeviceMotionEvent) !== 'granted') return false
  } catch { return false }
  return new Promise(resolve => {
    const finish = (available: boolean) => {
      clearTimeout(timeout)
      window.removeEventListener('devicemotion', check)
      resolve(available)
    }
    const check = (event: DeviceMotionEvent) => {
      const { acceleration: a, accelerationIncludingGravity: g } = event
      if ((a?.x != null && a.y != null) || (g?.x != null && g.y != null)) finish(true)
    }
    const timeout = setTimeout(() => finish(false), 1500)
    window.addEventListener('devicemotion', check)
  })
}

// Calls back with the phone's acceleration on the page's axes, while `active` and visible.
export const useShake = (active: boolean, onShake: (ax: number, ay: number, az: number) => void) => {
  const handler = useRef(onShake)
  useEffect(() => { handler.current = onShake })
  useEffect(() => {
    if (!active || typeof window === 'undefined') return
    // Some Android browsers give only the reading with gravity: a slow average stands in for it.
    const gravity = { x: 0, y: 0, z: 0, ready: false }
    const deadzoneSquared = deadzone * deadzone
    let listening = false
    const listen = (event: DeviceMotionEvent) => {
      let x: number, y: number, z: number
      const bare = event.acceleration, whole = event.accelerationIncludingGravity
      if (bare?.x != null && bare.y != null) { x = bare.x; y = bare.y; z = bare.z ?? 0 }
      else if (whole?.x != null && whole.y != null) {
        if (!gravity.ready) { gravity.x = whole.x; gravity.y = whole.y; gravity.z = whole.z ?? 0; gravity.ready = true }
        gravity.x += (whole.x - gravity.x) * 0.1; gravity.y += (whole.y - gravity.y) * 0.1
        gravity.z += ((whole.z ?? 0) - gravity.z) * 0.1
        x = whole.x - gravity.x; y = whole.y - gravity.y; z = (whole.z ?? 0) - gravity.z
      } else return
      // Rotation preserves magnitude, so readings under the deadzone skip orientation and trig.
      if (x * x + y * y + z * z < deadzoneSquared) return
      const [ax, ay] = screenAxes(x, y, screen.orientation?.angle ?? 0)
      handler.current(ax, ay, z)
    }
    const attach = () => {
      if (listening) return
      listening = true
      gravity.ready = false
      window.addEventListener('devicemotion', listen)
    }
    const detach = () => {
      if (!listening) return
      listening = false
      window.removeEventListener('devicemotion', listen)
    }
    const sync = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') attach()
      else detach()
    }
    sync()
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', sync)
    return () => {
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', sync)
      detach()
    }
  }, [active])
}
