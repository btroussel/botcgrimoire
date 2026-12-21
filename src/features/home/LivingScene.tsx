import { useIsFocused } from 'expo-router'
import { memo, useEffect, useRef, useState } from 'react'

import { artUri } from '../../ui/Art'
import type { ArtSource } from '../../ui/Art'
import type { Art, LiveScene, Plate } from './sceneEngine'
import type { SceneName } from './sceneLooks'

// A still of the first frame shows with the page and stays where WebGL is missing. The live scene
// opens on that same frame and fades in over it.

type Painting = SceneName | 'woodland-tall'
interface Files {
  readonly plate: Plate
  readonly light: ArtSource
  readonly shape: ArtSource
  readonly windows?: ArtSource
  readonly props?: ArtSource
}
const lantern: ArtSource = require('../../../assets/art/home/props.webp')
const files: Readonly<Record<Painting, Files>> = {
  village: {
    plate: require('../../../assets/art/home/village.json'),
    light: require('../../../assets/art/home/village-light.webp'),
    shape: require('../../../assets/art/home/village-shape.webp'),
    windows: require('../../../assets/art/home/village-windows.webp'),
  },
  belfry: {
    plate: require('../../../assets/art/home/belfry.json'),
    light: require('../../../assets/art/home/belfry-light.webp'),
    shape: require('../../../assets/art/home/belfry-shape.webp'),
    windows: require('../../../assets/art/home/belfry-windows.webp'),
    props: lantern,
  },
  woodland: {
    plate: require('../../../assets/art/home/woodland.json'),
    light: require('../../../assets/art/home/woodland-light.webp'),
    shape: require('../../../assets/art/home/woodland-shape.webp'),
    props: lantern,
  },
  'woodland-tall': {
    plate: require('../../../assets/art/home/woodland-tall.json'),
    light: require('../../../assets/art/home/woodland-tall-light.webp'),
    shape: require('../../../assets/art/home/woodland-tall-shape.webp'),
    props: lantern,
  },
}
const stills: Readonly<Record<SceneName, { readonly wide: ArtSource; readonly tall: ArtSource }>> = {
  village: { wide: require('../../../assets/art/home/village-wide.webp'), tall: require('../../../assets/art/home/village-upright.webp') },
  belfry: { wide: require('../../../assets/art/home/belfry-wide.webp'), tall: require('../../../assets/art/home/belfry-upright.webp') },
  woodland: { wide: require('../../../assets/art/home/woodland-wide.webp'), tall: require('../../../assets/art/home/woodland-upright.webp') },
}

// The layers hold numbers, not colours, so nothing may convert them on the way.
const picture = async (source: ArtSource) => {
  const file = await fetch(artUri(source))
  return createImageBitmap(await file.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}
const gather = async (from: Files): Promise<Art> => {
  const maybe = (source?: ArtSource) => source ? picture(source) : undefined
  const [light, shape, windows, props] = await Promise.all([picture(from.light), picture(from.shape), maybe(from.windows), maybe(from.props)])
  return { plate: from.plate, light, shape, windows, props }
}

// Home stays mounted under a whole game. Give its memory back once nobody has looked for a while.
const KEEP = 20_000

export const LivingScene = memo(function LivingScene({ scene, upright }: {
  readonly scene: SceneName
  readonly upright: boolean
}) {
  // The clearing is painted twice: its trees would not fit both a phone and a desktop.
  const painting = scene === 'woodland' && upright ? 'woodland-tall' : scene
  const canvas = useRef<HTMLCanvasElement>(null)
  const focused = useIsFocused()
  const [kept, setKept] = useState(true)
  const [losses, setLosses] = useState(0)
  if (focused && !kept) setKept(true)
  useEffect(() => {
    if (focused) return
    const timer = setTimeout(() => setKept(false), KEEP)
    return () => clearTimeout(timer)
  }, [focused])

  useEffect(() => {
    const node = canvas.current
    if (!kept || !node) return
    let live = true
    let view: LiveScene | undefined
    // The stylesheet decides when scenery rests: the switch in Settings, reduced motion, a dialog,
    // another page. It rules this empty animation like every other one, and the painting follows.
    const running = () => node.getAnimations().some(animation => animation.playState === 'running')
    const wake = () => { if (view && running()) view.play(running) }
    const point = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') view?.point(event.clientX / window.innerWidth * 2 - 1, event.clientY / window.innerHeight * 2 - 1)
    }
    const open = async () => {
      const [{ createScene }, { looks }] = await Promise.all([import('./sceneEngine'), import('./sceneLooks')])
      const art = await gather(files[painting])
      if (!live) return
      const opened = await createScene(node, looks[scene], art)
      if (!live) return opened?.stop()
      view = opened
      if (!view) return
      node.dataset.live = ''
      wake()
    }
    // Home answers first. A browser that cannot draw the scene keeps the still.
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200))
    idle(() => { if (live) open().catch(() => {}) })
    const hide = () => { delete node.dataset.live }
    // A phone may take the graphics memory back while the app is away. Open again, but not for ever.
    const lost = () => {
      hide()
      setLosses(times => Math.min(times + 1, 3))
    }
    node.addEventListener('animationiteration', wake)
    node.addEventListener('webglcontextlost', lost)
    window.addEventListener('pointermove', point, { passive: true })
    return () => {
      live = false
      hide()
      node.removeEventListener('animationiteration', wake)
      node.removeEventListener('webglcontextlost', lost)
      window.removeEventListener('pointermove', point)
      view?.stop()
    }
  }, [kept, losses, scene, painting])

  // A canvas whose context was given back cannot take another, so each opening gets a new one.
  const { wide, tall } = stills[scene]
  return <>
    <picture>
      <source media="(max-aspect-ratio: 4/5)" srcSet={artUri(tall)} />
      <img className="still" src={artUri(wide)} alt="" draggable={false} />
    </picture>
    <canvas key={painting + kept + losses} ref={canvas} className="painting" />
  </>
})
