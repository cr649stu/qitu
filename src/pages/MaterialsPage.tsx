import {
  AlertCircle,
  Bot,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MaterialCategory, StudentLedger, StudentMaterial } from '../../shared/wut'
import { useAuth } from '../auth/AuthContext'
import { extractMaterialText, guessMaterialCategory } from '../lib/materialImport'
import { makeId } from '../lib/id'
import { navigate } from '../lib/router'

const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  transcript: '成绩单',
  resume: '简历',
  certificate: '证书/证明',
  competition: '竞赛/获奖',
  other: '其他',
}

type StatusTone = 'ok' | 'error' | 'info'
interface StatusState {
  tone: StatusTone
  text: string
}

function StatusLine({ status }: { status: StatusState }) {
  const Icon = status.tone === 'ok' ? CheckCircle2 : status.tone === 'error' ? AlertCircle : Sparkles
  return (
    <div className={`inline-status ${status.tone}`} role="status">
      <Icon size={15} />
      <span>{status.text}</span>
    </div>
  )
}

function formatSize(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '—'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(2)} MB`
}

export function MaterialsPage() {
  const { user, saveProfile } = useAuth()
  const [materials, setMaterials] = useState<StudentMaterial[]>(user?.profile?.ledger?.materials ?? [])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<StatusState | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setMaterials(user?.profile?.ledger?.materials ?? [])
  }, [user?.profile?.ledger?.materials])

  const materialCount = useMemo(() => materials.length, [materials])

  const openAgent = (prompt: string) => {
    try {
      sessionStorage.setItem('qitu.agent.prefill', prompt)
    } catch {
      // 存储不可用时仍进入 Agent。
    }
    window.dispatchEvent(new Event('qitu:agent-prefill'))
    navigate('/agent')
  }

  const pickFiles = () => inputRef.current?.click()

  const importFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    if (!user?.profile) {
      setStatus({ tone: 'error', text: '请先完成账户与武理档案。' })
      return
    }
    setBusy(true)
    setStatus(null)
    const next = [...materials]
    const nextNotes = { ...notes }
    const errors: string[] = []
    for (const file of Array.from(fileList)) {
      if (next.length >= 12) {
        errors.push('最多保留 12 份材料，请先删除不需要的。')
        break
      }
      try {
        const extracted = await extractMaterialText(file)
        const id = makeId('material')
        next.push({
          id,
          name: file.name,
          category: guessMaterialCategory(file.name),
          mime: file.type || 'application/octet-stream',
          size: file.size,
          text: extracted.text,
          importedAt: new Date().toISOString(),
        })
        nextNotes[id] = extracted.note
      } catch (caught) {
        errors.push(`${file.name}：${(caught as Error).message || '读取失败'}`)
      }
    }
    setMaterials(next)
    setNotes(nextNotes)
    setBusy(false)
    if (errors.length > 0) {
      setStatus({ tone: 'error', text: `${errors.join('；')}。文件未复制到应用目录，请核对材料。` })
    } else {
      setStatus({
        tone: 'ok',
        text: '文件已在本机提取文本。请核对分类和内容，再点击“保存材料”。',
      })
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  const saveMaterials = async () => {
    if (!user?.profile) {
      setStatus({ tone: 'error', text: '请先完成账户与武理档案。' })
      return
    }
    setBusy(true)
    setStatus(null)
    try {
      const cleaned = materials
        .map((item) => ({
          ...item,
          name: item.name.trim(),
          text: item.text?.trim(),
        }))
        .filter((item) => item.name || item.text)
      const ledger: StudentLedger = {
        ...(user.profile.ledger ?? {}),
        materials: cleaned,
      }
      await saveProfile({
        graduationYear: user.profile.graduationYear,
        collegeId: user.profile.collegeId,
        majorId: user.profile.majorId,
        ledger,
      })
      setStatus({
        tone: 'ok',
        text: '材料摘要已保存到本机账户；Agent 会在后续运行时读取这些材料。',
      })
    } catch (caught) {
      setStatus({ tone: 'error', text: (caught as Error).message || '材料保存失败。' })
    } finally {
      setBusy(false)
    }
  }

  const updateMaterial = (id: string, patch: Partial<StudentMaterial>) => {
    setMaterials((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
    setStatus(null)
  }

  const removeMaterial = (id: string) => {
    setMaterials((current) => current.filter((item) => item.id !== id))
    setNotes((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
    setStatus(null)
  }

  return (
    <div className="page settings-page materials-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">MATERIALS</span>
          <h1>把材料，变成底稿。</h1>
          <p className="page-lead">
            从本地读取成绩单、简历、证书和竞赛材料；提取的文本会进入个人档案，让 Agent 更了解你，而不是重复问你。
          </p>
        </div>
        <span className="settings-local-badge">
          <CheckCircle2 size={15} />
          本地优先
        </span>
      </header>

      <div className="settings-stack">
        <section className="settings-card materials-import-card">
          <div className="settings-card-head">
            <span className="settings-icon">
              <FileText size={19} />
            </span>
            <div>
              <span className="section-kicker">00 · LOCAL MATERIALS</span>
              <h2>材料库</h2>
              <p>
                支持 PDF、Word、TXT、Markdown、图片等。图片使用 Windows 本机 OCR；应用读取本地文本，不上传文件。
              </p>
            </div>
          </div>
          <div className="materials-import-actions">
            <input
              ref={inputRef}
              type="file"
              className="materials-file-input"
              multiple
              accept=".pdf,.docx,.doc,.txt,.md,.markdown,.csv,.json,.png,.jpg,.jpeg,.webp,.bmp,.gif,.heic"
              onChange={(event) => void importFiles(event.target.files)}
            />
            <button type="button" className="btn btn-soft" onClick={pickFiles} disabled={busy}>
              {busy ? <Loader2 size={14} className="is-spinning" /> : <Upload size={14} />}
              {busy ? '读取中…' : '选择本地文件'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void saveMaterials()} disabled={busy}>
              保存材料
            </button>
            <span className="settings-hint">{materialCount}/12 份 · 图片走本机 OCR，失败可手动粘贴</span>
          </div>
          {status && <StatusLine status={status} />}
          <div className="materials-note">
            <AlertCircle size={14} />
            <span>
              PDF/Word 自动提取只对可复制文字有效；图片使用 Windows 本机 OCR。识别结果请逐项核对；只保存文本摘要，不保存原文件二进制。
            </span>
          </div>

          {materials.length === 0 ? (
            <div className="materials-empty">
              <FileText size={26} />
              <p>还没有材料。先导入成绩单或简历，再来让 Agent 了解你。</p>
            </div>
          ) : (
            <div className="materials-list">
              {materials.map((item) => (
                <article className="material-item" key={item.id}>
                  <div className="material-item-head">
                    <div>
                      <span className="section-kicker">{CATEGORY_LABELS[item.category]}</span>
                      <strong>{item.name || '未命名材料'}</strong>
                      <small>
                        {formatSize(item.size)} · {item.mime || '未知格式'} · 导入于{' '}
                        {new Date(item.importedAt).toLocaleDateString('zh-CN')}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="material-remove"
                      onClick={() => removeMaterial(item.id)}
                      aria-label={`删除 ${item.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="material-item-fields">
                    <label className="field">
                      <span>材料分类</span>
                      <select
                        value={item.category}
                        onChange={(event) =>
                          updateMaterial(item.id, { category: event.target.value as MaterialCategory })
                        }
                      >
                        {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field material-text-field">
                      <span>提取内容 / 手动摘要</span>
                      <textarea
                        value={item.text ?? ''}
                        onChange={(event) => updateMaterial(item.id, { text: event.target.value })}
                        rows={4}
                        maxLength={30_000}
                        placeholder="扫描件或图片可以在这里粘贴关键内容；Agent 只读取这段摘要。"
                      />
                    </label>
                  </div>
                  {notes[item.id] && <p className="material-note">{notes[item.id]}</p>}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="settings-card materials-workflow-card">
          <div className="settings-card-head">
            <span className="settings-icon is-ai">
              <Sparkles size={19} />
            </span>
            <div>
              <span className="section-kicker">01 · MATERIAL WORKFLOW</span>
              <h2>材料工作流</h2>
              <p>材料只是底稿，下一步交给 Agent：先列出依据，再生成可以修改的草稿。</p>
            </div>
          </div>
          <div className="materials-workflow-actions">
            <button
              type="button"
              className="btn btn-soft"
              onClick={() =>
                openAgent(
                  '请根据我的个人档案、个人台账和已导入材料，先整理我的学生画像与亮点，再为我的目标院校和专业起草一份个人陈述。只使用真实材料，不编造经历；列出仍需补充的信息。',
                )
              }
            >
              <Bot size={14} />
              个人陈述初稿
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                openAgent(
                  '请根据我的个人档案、材料、目标院校和专业，起草一封联系导师的邮件。先列出导师方向和匹配理由；不确定的导师信息必须标为待核实，不编造联系方式或论文。',
                )
              }
            >
              <Mail size={14} />
              联系导师邮件
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() =>
                openAgent(
                  '请根据我的材料和目标院校，生成一份“请求推荐信”的邮件模板和给老师的素材包清单。不要代写教授署名的推荐信；只列请求模板、需要提供的经历、截止时间和跟进提醒。',
                )
              }
            >
              <FileText size={14} />
              推荐信请求包
            </button>
          </div>
          <p className="settings-hint">
            这些按钮只把任务带入 Agent；Agent 会给出建议和草稿，不会自动改档案或生成教授署名材料。
          </p>
        </section>
      </div>
    </div>
  )
}
