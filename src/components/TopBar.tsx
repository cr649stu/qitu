import { ChevronRight, Database, Search, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Profile } from '../../shared/types'
import type { DataReleaseInfo } from '../../shared/freshness'
import { dataApi } from '../lib/api'
import { formatMonthDay, toDateKey, weekdayLabel } from '../lib/date'
import { navigate } from '../lib/router'
import { useAuth } from '../auth/AuthContext'
import { WindowControls } from './WindowControls'

interface TopBarProps {
  title: string
  section?: string
  profile: Profile
  onOpenAi: () => void
}

export function TopBar({ title, section, profile, onOpenAi }: TopBarProps) {
  const today = new Date()
  const { user } = useAuth()
  const displayName = user?.displayName || user?.username || profile.name
  const initial = displayName.trim().slice(0, 1) || '启'
  const [dataRelease, setDataRelease] = useState<DataReleaseInfo | null>(null)

  useEffect(() => {
    let active = true
    void dataApi.status().then((status) => {
      if (active) setDataRelease(status.release)
    }).catch(() => {
      // 数据包状态不是主界面阻塞条件。
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <header className="topbar">
      <div className="topbar-page">
        {section && (
          <>
            <span className="topbar-section">{section}</span>
            <ChevronRight size={13} aria-hidden="true" />
          </>
        )}
        <span className="topbar-title">{title}</span>
      </div>

      <div className="topbar-actions">
        <div className="topbar-date">
          <span className="topbar-live-dot" />
          {formatMonthDay(toDateKey(today))}
          <span>{weekdayLabel(today)}</span>
        </div>
        <button
          type="button"
          className="topbar-search"
          onClick={() => navigate('/search')}
          title="全局搜索（Ctrl + K）"
        >
          <Search size={15} />
          <span>搜索</span>
          <kbd>Ctrl K</kbd>
        </button>
        {dataRelease && (
          <button
            type="button"
            className={`topbar-data${dataRelease.fallbackReason ? ' has-warning' : ''}`}
            onClick={() => navigate('/settings')}
            title={`数据包 ${dataRelease.dataVersion} · 当前招生周期 ${dataRelease.currentCycleYear} 届 · 最近核验 ${dataRelease.verifiedAt ?? '未注明'}${dataRelease.fallbackReason ? ` · ${dataRelease.fallbackReason}` : ''}`}
          >
            <Database size={12} />
            数据 {dataRelease.dataVersion}
          </button>
        )}
        <button
          type="button"
          className="topbar-ai"
          onClick={onOpenAi}
          data-ai-trigger
          title="打开 AI 规划工作台（Ctrl + J）"
        >
          <Sparkles size={15} />
          <span>AI 规划</span>
          <kbd>Ctrl J</kbd>
        </button>
        <button
          type="button"
          className="topbar-avatar"
          onClick={() => navigate('/settings')}
          title="个人设置"
          aria-label="打开个人设置"
        >
          {initial}
        </button>
        <WindowControls />
      </div>
    </header>
  )
}
