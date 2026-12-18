import { app, BrowserWindow, ipcMain, Notification, shell } from 'electron'
import type {
  AiChatPayload,
  AppInfo,
  AppState,
  OperationResult,
  SaveAiConfigInput,
} from '../shared/types'
import { abortChat, streamChat, testAiConnection } from './ai'
import { getPublicAiConfig, saveAiConfig } from './ai-config'
import { exportState, importState, loadState, saveState } from './state-store'
import { recognizeImageText } from './ocr'
import { chaoxingLogout, chaoxingStatus, chaoxingSync } from './chaoxing'

function getWindowForSender(sender: Electron.WebContents): BrowserWindow | null {
  return BrowserWindow.fromWebContents(sender)
}

export function registerIpcHandlers(getBackendBaseUrl: () => string): void {
  ipcMain.handle('app:get-info', (): AppInfo => {
    return {
      name: '启途',
      version: app.getVersion(),
      platform: process.platform,
      electron: process.versions.electron,
      node: process.versions.node,
    }
  })

  ipcMain.handle('app:open-external', async (_event, url: unknown): Promise<OperationResult> => {
    if (typeof url !== 'string') return { ok: false, error: '链接格式不正确。' }
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, error: '只允许打开 http(s) 链接。' }
      }
      await shell.openExternal(parsed.toString())
      return { ok: true }
    } catch {
      return { ok: false, error: '链接格式不正确。' }
    }
  })

  ipcMain.handle('app:notify', async (event, title: unknown, body: unknown): Promise<OperationResult> => {
    if (typeof title !== 'string' || typeof body !== 'string') {
      return { ok: false, error: '通知内容格式不正确。' }
    }
    if (!Notification.isSupported()) {
      return { ok: false, error: '当前系统不支持桌面通知。' }
    }
    const window = getWindowForSender(event.sender)
    const notification = new Notification({
      title: title.slice(0, 80),
      body: body.slice(0, 500),
    })
    notification.on('click', () => {
      if (window) {
        if (window.isMinimized()) window.restore()
        window.show()
        window.focus()
      }
    })
    notification.show()
    return { ok: true }
  })

  ipcMain.handle(
    'app:ocr-image',
    async (_event, base64: unknown, mime: unknown): Promise<{ ok: boolean; text?: string; error?: string }> => {
      if (typeof base64 !== 'string' || typeof mime !== 'string') {
        return { ok: false, error: '图片参数格式不正确。' }
      }
      return recognizeImageText(base64, mime)
    },
  )

  ipcMain.handle('state:load', async (_event, userId: unknown) =>
    loadState(typeof userId === 'string' && userId.trim() ? userId : null),
  )

  ipcMain.handle('state:save', async (_event, state: AppState, userId: unknown) =>
    saveState(state, typeof userId === 'string' && userId.trim() ? userId : null),
  )

  ipcMain.handle('state:export', async (event, state: AppState) => {
    return exportState(state, getWindowForSender(event.sender))
  })

  ipcMain.handle('state:import', async (event) => {
    return importState(getWindowForSender(event.sender))
  })

  ipcMain.handle('ai:get-config', async () => getPublicAiConfig())

  ipcMain.handle('ai:save-config', async (_event, input: SaveAiConfigInput) => {
    return saveAiConfig(input)
  })

  ipcMain.handle('ai:test', async () => testAiConnection())

  ipcMain.handle('ai:chat', async (event, payload: AiChatPayload) => {
    return streamChat(payload, event.sender)
  })

  ipcMain.handle('ai:abort', async (_event, requestId: string) => {
    if (typeof requestId === 'string') abortChat(requestId)
  })

  ipcMain.handle('backend:get-base-url', async () => {
    const baseUrl = getBackendBaseUrl()
    if (!baseUrl) throw new Error('本地数据服务尚未就绪。')
    return baseUrl
  })

  ipcMain.handle('chaoxing:status', async () => chaoxingStatus())

  ipcMain.handle('chaoxing:sync', async (event) =>
    chaoxingSync(getWindowForSender(event.sender)),
  )

  ipcMain.handle('chaoxing:logout', async () => chaoxingLogout())

  ipcMain.handle('window:minimize', async (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })

  ipcMain.handle('window:toggle-maximize', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return false
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
    return window.isMaximized()
  })

  ipcMain.handle('window:close', async (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle('window:is-maximized', async (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  })
}
