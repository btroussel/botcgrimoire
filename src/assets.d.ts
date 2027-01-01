declare module '*.woff2' {
  const src: string | number
  export default src
}

declare module '*.css'

// React DOM ships no types, and one function of it is not worth another package.
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react'
  export const createPortal: (children: ReactNode, container: Element) => ReactPortal
}
