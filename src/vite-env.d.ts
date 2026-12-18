/// <reference types="vite/client" />

import type { QituApi } from '../shared/types'

declare global {
  interface Window {
    qitu: QituApi
  }
}

export {}
