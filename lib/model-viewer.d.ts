import type { DetailedHTMLProps, HTMLAttributes, RefObject } from 'react'

export interface ModelViewerHTMLElement extends HTMLElement {
  src?: string | null
  iosSrc?: string | null
  ar?: boolean
  arModes?: string
  arScale?: string
  readonly canActivateAR?: boolean
  readonly loaded?: boolean
  activateAR?: () => Promise<void>
}

export interface ModelViewerJSXProps
  extends DetailedHTMLProps<HTMLAttributes<ModelViewerHTMLElement>, ModelViewerHTMLElement> {
  ref?: RefObject<ModelViewerHTMLElement | null>
  src?: string
  'ios-src'?: string
  alt?: string
  poster?: string
  ar?: boolean | ''
  'ar-modes'?: string
  'ar-scale'?: 'auto' | 'fixed'
  'camera-controls'?: boolean | ''
  'auto-rotate'?: boolean | ''
  'shadow-intensity'?: string | number
  'environment-image'?: string
  loading?: 'auto' | 'lazy' | 'eager'
  reveal?: 'auto' | 'manual'
  'touch-action'?: string
  'interaction-prompt'?: 'auto' | 'none'
  exposure?: string | number
  'camera-orbit'?: string
}

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': ModelViewerJSXProps
    }
  }
}
