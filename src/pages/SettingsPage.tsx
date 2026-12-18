import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import type {
  AiConfigPublic,
  AiProvider,
  AppInfo,
  AppState,
} from '../../shared/types'
import type { DataReleaseInfo } from '../../shared/freshness'
import { Modal } from '../components/Modal'
import { dataApi } from '../lib/api'
import { VISIBLE_TRACKS } from '../data/tracks'
import { useAppStore } from '../store/AppStore'

type StatusTone = 'ok' | 'error' | 'info'

interface StatusState {
  tone: StatusTone
  text: string
}

const PROVIDER_OPTIONS: Array<{
  value: AiProvider
  label: string
  note: string
}> = [
  { value: 'deepseek', label: 'DeepSeek', note: '默认接入，性价比高' },
  { value: 'openai', label: 'OpenAI', note: '官方接口' },
  { value: 'custom', label: '自定义', note: '兼容 Chat Completions' },
]

const PROVIDER_DOCS: Record<AiProvider, string | null> = {
  deepseek: 'https://platform.deepseek.com/api_keys',
  openai: 'https://platform.openai.com/api-keys',
  custom: null,
}

const PROVIDER_PRESETS: Record<AiProvider, { baseUrl: string; model: string }> = {
  deepseek: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  custom: { baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
}


function StatusLine({ status }: { status: StatusState }) {
  const Icon = status.tone === 'ok' ? CheckCircle2 : status.tone === 'error' ? AlertCircle : Info
  return (
    <div className={`inline-status ${status.tone}`} role="status">
      <Icon size={15} />
      <span>{status.text}</span>
    </div>
  )
}

export function SettingsPage() {
  const { state, replaceState, resetWorkspace } = useAppStore()

  const [aiConfig, setAiConfig] = useState<AiConfigPublic | null>(null)
  const [provider, setProvider] = useState<AiProvider>('deepseek')
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com')
  const [model, setModel] = useState('deepseek-chat')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [clearKey, setClearKey] = useState(false)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [aiStatus, setAiStatus] = useState<StatusState | null>(null)

  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [dataRelease, setDataRelease] = useState<DataReleaseInfo | null>(null)
  const [userPackPath, setUserPackPath] = useState<string | null>(null)
  const [dataPackBusy, setDataPackBusy] = useState(false)
  const [dataPackStatus, setDataPackStatus] = useState<StatusState | null>(null)
  const [dataStatus, setDataStatus] = useState<StatusState | null>(null)
  const [pendingImport, setPendingImport] = useState<AppState | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [dataBusy, setDataBusy] = useState<'export' | 'import' | null>(null)

  useEffect(() => {
    let active = true
    void window.qitu.ai
      .getConfig()
      .then((config) => {
        if (!active) return
        setAiConfig(config)
        setProvider(config.provider)
        setBaseUrl(config.baseUrl)
        setModel(config.model)
      })
      .catch(() => {
        if (active) {
          setAiStatus({ tone: 'error', text: '读取模型配置失败，请重新打开应用。' })
        }
      })
    void window.qitu.app.info().then((info) => {
      if (active) setAppInfo(info)
    })
    void dataApi
      .status()
      .then((status) => {
        if (!active) return
        setDataRelease(status.release)
        setUserPackPath(status.userPackPath)
      })
      .catch(() => {
        // 数据包状态在关于区展示，失败不打断设置页其他功能。
      })
    return () => {
      active = false
    }
  }, [])

  const chooseProvider = (nextProvider: AiProvider) => {
    setProvider(nextProvider)
    setAiStatus(null)
    const preset = PROVIDER_PRESETS[nextProvider]
    setBaseUrl(preset.baseUrl)
    setModel(preset.model)
  }

  const saveAndTest = async () => {
    if (busy) return
    setAiStatus(null)
    setBusy('save')
    try {
      const updated = await window.qitu.ai.saveConfig({
        provider,
        baseUrl,
        model,
        apiKey: apiKey.trim() || undefined,
        clearApiKey: clearKey,
      })
      setAiConfig(updated)
      setApiKey('')
      setClearKey(false)
      if (!updated.hasApiKey) {
        setAiStatus({
          tone: 'info',
          text: '配置已保存。填入 API Key 后，才能真正连接到模型。',
        })
        return
      }
      setBusy('test')
      const test = await window.qitu.ai.test()
      setAiStatus({
        tone: test.ok ? 'ok' : 'error',
        text: test.message,
      })
    } catch (error) {
      setAiStatus({
        tone: 'error',
        text: (error as Error).message || '保存配置失败，请检查填写内容。',
      })
    } finally {
      setBusy(null)
    }
  }

  const handleExport = async () => {
    setDataBusy('export')
    setDataStatus(null)
    try {
      const result = await window.qitu.state.export(state)
      if (result.canceled) return
      setDataStatus(
        result.ok
          ? { tone: 'ok', text: result.path ? `已导出到：${result.path}` : '数据已导出。' }
          : { tone: 'error', text: result.error ?? '导出失败。' },
      )
    } catch {
      setDataStatus({ tone: 'error', text: '导出失败，请稍后再试。' })
    } finally {
      setDataBusy(null)
    }
  }

  const handleImport = async () => {
    setDataBusy('import')
    setDataStatus(null)
    try {
      const result = await window.qitu.state.import()
      if (result.canceled) return
      if (!result.ok || !result.state) {
        setDataStatus({ tone: 'error', text: result.error ?? '导入失败。' })
        return
      }
      setPendingImport(result.state)
    } catch {
      setDataStatus({ tone: 'error', text: '导入失败，请确认文件是否完整。' })
    } finally {
      setDataBusy(null)
    }
  }

  const confirmImport = () => {
    if (!pendingImport) return
    replaceState(pendingImport)
    setPendingImport(null)
    setDataStatus({ tone: 'ok', text: '数据已经导入，并覆盖了当前工作区。' })
  }

  const confirmReset = () => {
    resetWorkspace()
    setResetOpen(false)
    setDataStatus({ tone: 'ok', text: '工作区已恢复为初始示例数据。' })
  }

  const reloadDataPack = async () => {
    setDataPackBusy(true)
    setDataPackStatus(null)
    try {
      const status = await dataApi.reload()
      setDataRelease(status.release)
      setUserPackPath(status.userPackPath)
      setDataPackStatus({ tone: 'ok', text: '数据包已重新加载，页面即将刷新。' })
      window.setTimeout(() => window.location.reload(), 600)
    } catch (caught) {
      setDataPackStatus({
        tone: 'error',
        text: (caught as Error).message || '数据包重新加载失败。',
      })
      setDataPackBusy(false)
    }
  }

  const docsUrl = PROVIDER_DOCS[provider]
  const savedMode = aiConfig?.hasApiKey ? '已配置密钥' : '演示模式'
  return (
    <div className="page settings-page">
      <header className="page-header">
        <div>
          <span className="section-kicker">PREFERENCES</span>
          <h1>把启途，调成你的节奏。</h1>
          <p className="page-lead">
            个人档案会作为 AI 的上下文；模型密钥只保存在本机，不会出现在对话内容里。
          </p>
        </div>
        <span className="settings-local-badge">
          <ShieldCheck size={15} />
          本地优先
        </span>
      </header>

      <div className="settings-stack">
        <section className="settings-card ai-settings-card">
          <div className="settings-card-head">
            <span className="settings-icon is-ai">
              <Sparkles size={19} />
            </span>
            <div>
              <span className="section-kicker">02 · AI CONNECTION</span>
              <h2>AI 模型接入</h2>
              <p>支持任何兼容 OpenAI Chat Completions 协议的服务。没有密钥时，AI 会使用本地示例回复。</p>
            </div>
            <span className={`settings-mode ${aiConfig?.hasApiKey ? 'is-live' : 'is-demo'}`}>
              <i />
              {savedMode}
            </span>
          </div>

          <div className="settings-subsection">
            <span className="settings-label">选择服务商</span>
            <div className="provider-options">
              {PROVIDER_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`provider-option ${provider === option.value ? 'selected' : ''}`}
                  onClick={() => chooseProvider(option.value)}
                >
                  <strong>{option.label}</strong>
                  <span>{option.note}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid">
            <label className="field">
              <span>接口地址</span>
              <input
                value={baseUrl}
                onChange={(event) => {
                  setBaseUrl(event.target.value)
                  setAiStatus(null)
                }}
                placeholder="https://api.deepseek.com"
                spellCheck={false}
              />
              <small>会自动拼接 /chat/completions</small>
            </label>
            <label className="field">
              <span>模型名称</span>
              <input
                value={model}
                onChange={(event) => {
                  setModel(event.target.value)
                  setAiStatus(null)
                }}
                placeholder="deepseek-chat"
                spellCheck={false}
              />
              <small>以服务商当前提供的模型名为准</small>
            </label>
          </div>

          <label className="field api-key-field">
            <span className="field-label-row">
              <span>API Key</span>
              {docsUrl && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => void window.qitu.app.openExternal(docsUrl)}
                >
                  如何获取
                  <ExternalLink size={12} />
                </button>
              )}
            </span>
            <div className={`input-with-icon key-input ${clearKey ? 'is-cleared' : ''}`}>
              <KeyRound size={15} />
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value)
                  setAiStatus(null)
                }}
                placeholder={
                  clearKey
                    ? '保存后将移除当前密钥'
                    : aiConfig?.hasApiKey
                      ? `已保存 · 末尾 ${aiConfig.keyHint}`
                      : 'sk-...'
                }
                autoComplete="off"
                spellCheck={false}
                disabled={clearKey}
              />
              <button
                type="button"
                className="input-icon-button"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? '隐藏密钥' : '显示密钥'}
                title={showKey ? '隐藏密钥' : '显示密钥'}
                disabled={clearKey}
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <div className="key-help">
              {aiConfig?.hasApiKey && !clearKey ? (
                <button
                  type="button"
                  className="text-danger-button"
                  onClick={() => {
                    setClearKey(true)
                    setApiKey('')
                    setShowKey(false)
                  }}
                >
                  清除已保存的密钥
                </button>
              ) : clearKey ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setClearKey(false)}
                >
                  撤销清除
                </button>
              ) : (
                <span>密钥至少需要保存一次，之后留空表示保持不变。</span>
              )}
            </div>
          </label>

          <div className="security-note">
            <ShieldCheck size={15} />
            {aiConfig?.encryption === 'none'
              ? '当前系统没有可用的安全存储能力，密钥只会以本机可读形式保存。请确保电脑只由你使用。'
              : '密钥通过系统安全存储加密后保存在本机，不会写入对话或导出数据。'}
          </div>

          {aiStatus && <StatusLine status={aiStatus} />}

          <div className="settings-actions">
            <span className="settings-hint">保存配置后会立即测试一次连接。</span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void saveAndTest()}
              disabled={busy !== null || !baseUrl.trim() || !model.trim()}
            >
              {busy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
              {busy === 'save' ? '保存中…' : busy === 'test' ? '测试连接中…' : '保存并测试'}
            </button>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-head">
            <span className="settings-icon">
              <Database size={19} />
            </span>
            <div>
              <span className="section-kicker">03 · LOCAL DATA</span>
              <h2>本地数据</h2>
              <p>任务、节点、对话与档案默认保存在这台电脑上。定期导出备份，换电脑时更从容。</p>
            </div>
          </div>

          <div className="data-overview">
            <div>
              <strong>{state.tasks.length}</strong>
              <span>项任务</span>
            </div>
            <div>
              <strong>{state.milestones.length}</strong>
              <span>个节点</span>
            </div>
            <div>
              <strong>{state.chat.length}</strong>
              <span>条对话</span>
            </div>
          </div>

          <div className="data-actions">
            <div className="data-action">
              <span className="data-action-icon">
                <Download size={18} />
              </span>
              <div>
                <h3>导出备份</h3>
                <p>生成一个包含全部工作区数据的 JSON 文件。</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void handleExport()}
                disabled={dataBusy !== null}
              >
                {dataBusy === 'export' ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                导出
              </button>
            </div>
            <div className="data-action">
              <span className="data-action-icon">
                <Upload size={18} />
              </span>
              <div>
                <h3>导入数据</h3>
                <p>从备份恢复工作区。导入会覆盖当前本地数据。</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void handleImport()}
                disabled={dataBusy !== null}
              >
                {dataBusy === 'import' ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                导入
              </button>
            </div>
            <div className="data-action">
              <span className="data-action-icon is-danger">
                <RotateCcw size={18} />
              </span>
              <div>
                <h3>恢复示例数据</h3>
                <p>清空当前任务、节点与对话，恢复初始示例。</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm is-danger"
                onClick={() => setResetOpen(true)}
                disabled={dataBusy !== null}
              >
                重置
              </button>
            </div>
          </div>

          {dataStatus && <StatusLine status={dataStatus} />}
        </section>

        <section className="settings-card about-card">
          <div className="settings-card-head">
            <span className="settings-icon is-about">
              <HardDrive size={19} />
            </span>
            <div>
              <span className="section-kicker">04 · ABOUT</span>
              <h2>关于启途</h2>
              <p>一个把方向、行动和复盘放在一起的大学生涯规划工作台。</p>
            </div>
          </div>
          <div className="about-tracks">
            {VISIBLE_TRACKS.map((track) => (
              <span key={track.key} style={{ '--track-color': track.accent } as CSSProperties}>
                <i />
                {track.name}
              </span>
            ))}
          </div>
          <div className="about-meta">
            <div>
              <span>版本</span>
              <strong>{appInfo?.version ?? '读取中'}</strong>
            </div>
            <div>
              <span>运行环境</span>
              <strong>
                Electron {appInfo?.electron ?? '—'} · Node {appInfo?.node ?? '—'}
              </strong>
            </div>
            <div>
              <span>数据位置</span>
              <strong>本机应用数据目录</strong>
            </div>
            <div>
              <span>数据包</span>
              <strong>
                {dataRelease
                  ? `${dataRelease.dataVersion} · ${dataRelease.origin === 'user-pack' ? '用户数据包' : '内置数据包'}`
                  : '读取中'}
              </strong>
            </div>
            <div>
              <span>数据核验</span>
              <strong>{dataRelease?.verifiedAt ?? '未注明'}</strong>
            </div>
            <div>
              <span>当前招生周期</span>
              <strong>{dataRelease ? `${dataRelease.currentCycleYear} 届` : '读取中'}</strong>
            </div>
          </div>
          {userPackPath && (
            <p className="about-note">
              用户数据包目录：<code>{userPackPath}</code>（放入 manifest.json、qitu-data.json、kb-index.json 后点击“重新加载数据包”）
            </p>
          )}
          <div className="about-data-actions">
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => void reloadDataPack()}
              disabled={dataPackBusy}
            >
              {dataPackBusy ? <Loader2 size={14} className="spin" /> : <RotateCcw size={14} />}
              {dataPackBusy ? '正在重新加载…' : '重新加载数据包'}
            </button>
            <span>用户数据包会先校验 manifest 和 SHA-256；失败时自动继续使用内置数据。</span>
          </div>
          {dataPackStatus && <StatusLine status={dataPackStatus} />}
          {dataRelease?.fallbackReason && (
            <p className="inline-status info" role="status">
              <Info size={15} />
              <span>{dataRelease.fallbackReason}</span>
            </p>
          )}
          <p className="about-note">
            当前是框架版本：三大赛道、计划中心、本地数据与 AI 通道已经可用；
            专属工具和更多自动化能力会在后续迭代中逐步接入。
          </p>
        </section>
      </div>

      {pendingImport && (
        <Modal
          title="确认导入数据"
          description="导入后，当前工作区会被备份文件替换。"
          icon={<AlertTriangle size={19} />}
          size="sm"
          onClose={() => setPendingImport(null)}
        >
          <div className="confirm-copy">
            <p>
              备份中包含 {pendingImport.tasks.length} 项任务、{pendingImport.milestones.length} 个节点
              和 {pendingImport.chat.length} 条对话。
            </p>
            <p>如果你还没有导出当前数据，建议先取消并做一次备份。</p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={() => setPendingImport(null)}>
              取消
            </button>
            <button type="button" className="btn btn-primary" onClick={confirmImport}>
              确认导入
            </button>
          </div>
        </Modal>
      )}

      {resetOpen && (
        <Modal
          title="恢复初始示例数据？"
          description="这个操作会清空当前任务、节点和 AI 对话，且无法撤销。"
          icon={<AlertTriangle size={19} />}
          size="sm"
          onClose={() => setResetOpen(false)}
        >
          <div className="confirm-copy">
            <p>模型配置和个人档案之外的数据都会被替换为示例内容。</p>
            <p>如果还想保留现在的数据，请先使用「导出备份」。</p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={() => setResetOpen(false)}>
              取消
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmReset}>
              恢复示例
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
