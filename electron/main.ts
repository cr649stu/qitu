import { app, BrowserWindow, Menu, session, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { startApiServer } from '../server/api'
import { registerIpcHandlers } from './ipc'

const isSmokeRun = Boolean(process.env.QITU_SMOKE_OUT)
const devServerUrl = process.env.VITE_DEV_SERVER_URL

if (process.env.QITU_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.QITU_USER_DATA))
} else {
  app.setPath('userData', path.join(app.getPath('appData'), 'Qitu'))
}

if (isSmokeRun) {
  app.commandLine.appendSwitch('force-device-scale-factor', '1')
}

app.setAppUserModelId('com.qitu.desktop')

let mainWindow: BrowserWindow | null = null
let backendBaseUrl = ''
let backendClose: (() => Promise<void>) | null = null

function appIconPath(): string | undefined {
  const iconPath = path.join(__dirname, '../../build/icon.png')
  return fs.existsSync(iconPath) ? iconPath : undefined
}

function normalizeRoute(value: string | undefined): string {
  const raw = (value ?? '/').replace(/^#/, '')
  if (!raw || raw === '/') return '/'
  return raw.startsWith('/') ? raw : `/${raw}`
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function runSmokeCapture(window: BrowserWindow): Promise<void> {
  const outputPath = process.env.QITU_SMOKE_OUT
  if (!outputPath) return

  const watchdog = setTimeout(() => {
    console.error('[smoke] timed out while capturing window')
    app.exit(1)
  }, 25_000)

  try {
    await window.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
    await delay(1200)
    if (process.env.QITU_SMOKE_EVAL_FILE) {
      const evalPath = process.env.QITU_SMOKE_EVAL_FILE
      if (fs.existsSync(evalPath)) {
        const script = fs.readFileSync(evalPath, 'utf8')
        await window.webContents.executeJavaScript(script)
        await delay(2600)
      }
    }
    if (process.env.QITU_SMOKE_AI === '1') {
      await window.webContents.executeJavaScript(
        "document.querySelector('[data-ai-trigger]')?.click(); true",
      )
      await delay(900)
      if (process.env.QITU_SMOKE_AI_SEND === '1') {
        await window.webContents.executeJavaScript(
          "document.querySelector('.ai-prompt-card')?.click(); true",
        )
        await delay(450)
        await window.webContents.executeJavaScript(
          "document.querySelector('.ai-send-button')?.click(); true",
        )
        await delay(3800)
      }
    }
    if (process.env.QITU_SMOKE_TAB) {
      const tab = JSON.stringify(process.env.QITU_SMOKE_TAB)
      await window.webContents.executeJavaScript(
        `document.querySelector('[data-tab="' + ${tab} + '"]')?.click(); true`,
      )
      await delay(500)
    }
    if (process.env.QITU_SMOKE_SCROLL) {
      const offset = Number(process.env.QITU_SMOKE_SCROLL)
      if (Number.isFinite(offset) && offset > 0) {
        await window.webContents.executeJavaScript(
          `document.querySelector('.app-content')?.scrollTo({ top: ${Math.round(offset)}, behavior: 'instant' }); true`,
        )
        await delay(450)
      }
    }
    const image = await window.webContents.capturePage()
    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true })
    fs.writeFileSync(path.resolve(outputPath), image.toPNG())
    console.log(`[smoke] captured ${path.resolve(outputPath)}`)
    clearTimeout(watchdog)
    app.exit(0)
  } catch (error) {
    console.error('[smoke] capture failed', error)
    clearTimeout(watchdog)
    app.exit(1)
  }
}

function createWindow(): void {
  const icon = appIconPath()

  mainWindow = new BrowserWindow({
    width: isSmokeRun ? 1440 : 1360,
    height: isSmokeRun ? 900 : 840,
    minWidth: 1080,
    minHeight: 700,
    center: true,
    show: false,
    frame: false,
    backgroundColor: '#f4f0e7',
    title: '启途 · 升学就业规划台',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized', true)
  })

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized', false)
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = devServerUrl ? url.startsWith(devServerUrl) : url.startsWith('file://')
    if (!allowed) event.preventDefault()
  })

  const route = normalizeRoute(process.env.QITU_SMOKE_HASH)
  if (devServerUrl) {
    void mainWindow.loadURL(`${devServerUrl}/#${route}`)
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'), {
      hash: route,
    })
  }

  mainWindow.webContents.once('did-finish-load', () => {
    if (isSmokeRun) void runSmokeCapture(mainWindow as BrowserWindow)
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      createWindow()
      return
    }
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false)
    })

    try {
      const backend = await startApiServer(app.getPath('userData'))
      backendBaseUrl = backend.baseUrl
      backendClose = backend.close
    } catch (error) {
      console.error('[backend] failed to start local API server', error)
    }

    registerIpcHandlers(() => backendBaseUrl)
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('will-quit', () => {
    void backendClose?.().catch((error) => {
      console.error('[backend] failed to close cleanly', error)
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
