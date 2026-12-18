import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import type {
  AiChatPayload,
  AiStreamEvent,
  AppState,
  QituApi,
  SaveAiConfigInput,
} from '../shared/types'

const api: QituApi = {
  app: {
    info: () => ipcRenderer.invoke('app:get-info'),
    openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),
    notify: (title: string, body: string) => ipcRenderer.invoke('app:notify', title, body),
    ocrImage: (base64: string, mime: string) => ipcRenderer.invoke('app:ocr-image', base64, mime),
  },
  state: {
    load: (userId?: string | null) => ipcRenderer.invoke('state:load', userId),
    save: (state: AppState, userId?: string | null) => ipcRenderer.invoke('state:save', state, userId),
    export: (state: AppState) => ipcRenderer.invoke('state:export', state),
    import: () => ipcRenderer.invoke('state:import'),
  },
  ai: {
    getConfig: () => ipcRenderer.invoke('ai:get-config'),
    saveConfig: (input: SaveAiConfigInput) => ipcRenderer.invoke('ai:save-config', input),
    test: () => ipcRenderer.invoke('ai:test'),
    chat: (payload: AiChatPayload) => ipcRenderer.invoke('ai:chat', payload),
    abort: (requestId: string) => ipcRenderer.invoke('ai:abort', requestId),
    onEvent: (listener: (event: AiStreamEvent) => void) => {
      const handler = (_event: IpcRendererEvent, data: AiStreamEvent) => listener(data)
      ipcRenderer.on('ai:stream', handler)
      return () => {
        ipcRenderer.removeListener('ai:stream', handler)
      }
    },
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximized: (listener: (maximized: boolean) => void) => {
      const handler = (_event: IpcRendererEvent, maximized: boolean) => listener(maximized)
      ipcRenderer.on('window:maximized', handler)
      return () => {
        ipcRenderer.removeListener('window:maximized', handler)
      }
    },
  },
  backend: {
    getBaseUrl: () => ipcRenderer.invoke('backend:get-base-url'),
  },
  chaoxing: {
    status: () => ipcRenderer.invoke('chaoxing:status'),
    sync: () => ipcRenderer.invoke('chaoxing:sync'),
    logout: () => ipcRenderer.invoke('chaoxing:logout'),
  },
}

contextBridge.exposeInMainWorld('qitu', api)
