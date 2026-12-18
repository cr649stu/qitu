import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const MAX_IMAGE_BYTES = 25 * 1024 * 1024

const OCR_SCRIPT = String.raw`
param([Parameter(Mandatory=$true)][string]$ImagePath)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Foundation, ContentType=WindowsRuntime]
function Await($WinRtTask, $ResultType) {
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*' } | Select-Object -First 1)
  $netTask = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ImagePath)) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) { throw 'No Windows OCR language pack is available.' }
$result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$bytes = [System.Text.Encoding]::UTF8.GetBytes($result.Text)
[Console]::Out.Write([Convert]::ToBase64String($bytes))
`

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
}

export interface ImageOcrResult {
  ok: boolean
  text?: string
  error?: string
}

function normalizeOcrText(value: string): string {
  return value
    .replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function recognizeImageText(base64: string, mime: string): Promise<ImageOcrResult> {
  if (process.platform !== 'win32') {
    return { ok: false, error: '当前版本只接入了 Windows 本机 OCR；其他系统请粘贴材料文字。' }
  }
  let buffer: Buffer
  try {
    buffer = Buffer.from(base64, 'base64')
  } catch {
    return { ok: false, error: '图片内容不是有效的 base64。' }
  }
  if (buffer.length === 0) return { ok: false, error: '图片为空。' }
  if (buffer.length > MAX_IMAGE_BYTES) return { ok: false, error: '图片超过 25MB，请压缩后再试。' }
  const extension = MIME_EXTENSIONS[mime] ?? '.png'
  const id = randomUUID()
  const imagePath = path.join(tmpdir(), `qitu-ocr-${id}${extension}`)
  const scriptPath = path.join(tmpdir(), `qitu-ocr-${id}.ps1`)
  const powershell = path.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  )
  try {
    await writeFile(imagePath, buffer)
    await writeFile(scriptPath, OCR_SCRIPT, 'utf8')
    const { stdout, stderr } = await execFileAsync(
      powershell,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, imagePath],
      { timeout: 45_000, windowsHide: true, maxBuffer: 10 * 1024 * 1024, encoding: 'utf8' },
    )
    if (stderr && !stdout) return { ok: false, error: stderr.trim().slice(0, 300) }
    const text = normalizeOcrText(Buffer.from(stdout.trim(), 'base64').toString('utf8'))
    if (!text) {
      return { ok: false, error: '没有识别到文字；可能是图片模糊、旋转或没有语言包。请粘贴关键内容。' }
    }
    return { ok: true, text }
  } catch (caught) {
    const failure = caught as Error & { stderr?: string }
    const message = (failure.stderr || failure.message || '图片识别失败。').trim()
    return {
      ok: false,
      error: /timeout|timed out/i.test(message)
        ? '图片识别超时；请压缩图片或粘贴关键内容。'
        : message.slice(0, 300),
    }
  } finally {
    await Promise.allSettled([unlink(imagePath), unlink(scriptPath)])
  }
}
