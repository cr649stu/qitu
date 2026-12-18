import * as pdfjs from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import mammoth from 'mammoth'
import type { MaterialCategory } from '../../shared/wut'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

const MAX_FILE_BYTES = 25 * 1024 * 1024
const MAX_TEXT_LENGTH = 30_000

export interface MaterialExtraction {
  text: string
  note: string
}

function cleanText(value: string): string {
  return value
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function truncateText(value: string): string {
  if (value.length <= MAX_TEXT_LENGTH) return value
  return `${value.slice(0, MAX_TEXT_LENGTH)}\n\n[文本过长，已截断；原文件未复制到应用目录]`
}

function extension(name: string): string {
  const index = name.lastIndexOf('.')
  return index >= 0 ? name.slice(index).toLowerCase() : ''
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('图片读取失败。'))
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.readAsDataURL(file)
  })
}

export function guessMaterialCategory(name: string): MaterialCategory {
  const normalized = name.toLowerCase()
  if (/成绩|成绩单|transcript|gpa|学分/.test(normalized)) return 'transcript'
  if (/简历|resume|curriculum|\bcv\b/.test(normalized)) return 'resume'
  if (/竞赛|比赛|获奖|奖状|award|competition|contest/.test(normalized)) return 'competition'
  if (/证书|证明|certificate|cert\.?|资格/.test(normalized)) return 'certificate'
  return 'other'
}

export async function extractMaterialText(file: File): Promise<MaterialExtraction> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('文件超过 25 MB；请压缩或只导入关键页。')
  }
  const ext = extension(file.name)
  if (['.txt', '.md', '.markdown', '.csv', '.json'].includes(ext)) {
    return {
      text: truncateText(cleanText(await file.text())),
      note: '文本文件已读取；保存前请核对是否有乱码。',
    }
  }
  if (ext === '.pdf') {
    const data = new Uint8Array(await file.arrayBuffer())
    const document = await pdfjs.getDocument({ data }).promise
    const pages: string[] = []
    const pageLimit = Math.min(document.numPages, 40)
    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (text) pages.push(`[第 ${pageNumber} 页]\n${text}`)
    }
    const text = cleanText(pages.join('\n\n'))
    return {
      text: truncateText(text),
      note:
        document.numPages > pageLimit
          ? `已读取前 ${pageLimit} 页（共 ${document.numPages} 页）；保存前请核对。`
          : text
            ? 'PDF 文本已读取；扫描件可能没有文字，保存前请核对。'
            : 'PDF 没有提取到文字，可能是扫描件或图片版；请在下方粘贴关键内容。',
    }
  }
  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    const text = cleanText(result.value)
    return {
      text: truncateText(text),
      note: text
        ? 'Word 文本已读取；保存前请核对。'
        : 'Word 文件没有提取到文字；请在下方粘贴关键内容。',
    }
  }
  if (['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.heic'].includes(ext)) {
    const result = await window.qitu.app.ocrImage(await readAsBase64(file), file.type || 'image/png')
    if (result.ok && result.text) {
      return {
        text: truncateText(cleanText(result.text)),
        note: '图片已通过 Windows 本机 OCR 识别；保存前请逐项核对，尤其是数字和姓名。',
      }
    }
    return {
      text: '',
      note: result.error
        ? `图片 OCR 未完成：${result.error} 请粘贴关键内容后再保存。`
        : '图片没有识别到文字；请粘贴关键内容后再保存。',
    }
  }
  if (ext === '.doc') {
    return {
      text: '',
      note: '旧版 .doc 暂不解析；请另存为 .docx 或粘贴关键内容。',
    }
  }
  return {
    text: '',
    note: '暂不支持自动提取此格式；已保留文件名和分类，可粘贴关键内容后保存。',
  }
}
