import {
  BookOpen,
  Bot,
  CalendarDays,
  CalendarRange,
  FileText,
  Inbox,
  LayoutDashboard,
  Settings,
  UserRound,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { VISIBLE_TRACKS } from '../data/tracks'
import { navigate } from '../lib/router'
import { usePrimaryTrack } from '../lib/primaryTrack'
import { useAppStore } from '../store/AppStore'
import { useAuth } from '../auth/AuthContext'
import { BrandMark } from './BrandMark'

interface SidebarProps {
  route: string
}

function isActive(route: string, path: string): boolean {
  if (path === '/') return route === '/'
  return route === path || route.startsWith(`${path}/`)
}

export function Sidebar({ route }: SidebarProps) {
  const { state } = useAppStore()
  const { user } = useAuth()
  const { primaryTrack } = usePrimaryTrack()
  const profile = state.profile
  const displayName = user?.displayName || user?.username || profile.name
  const initial = displayName.trim().slice(0, 1) || '启'
  const activeTrackKey = route.startsWith('/track/') ? route.split('/')[2] : ''
  const profileMeta = user?.profile
    ? `${user.profile.graduationYear}届 · ${user.majorName ?? '专业待完善'}`
    : `${profile.grade || '年级未填'} · 目标 ${profile.targetYear || '未填'}`

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <button
          type="button"
          className="sidebar-brand"
          onClick={() => navigate('/agent')}
          aria-label="进入 AI 规划工作台"
        >
          <BrandMark size={38} />
          <div className="sidebar-brand-copy">
            <div className="sidebar-wordmark">启途</div>
            <div className="sidebar-brand-en">QI TU · CAREER COMPASS</div>
          </div>
        </button>
        <p className="sidebar-brand-note">AI 升学 · 行动规划台</p>
      </div>

      <nav className="sidebar-nav" aria-label="主导航">
        <div className="sidebar-section-label">AI 核心</div>
        <button
          type="button"
          className={`sidebar-link sidebar-core-link ${isActive(route, '/agent') ? 'active' : ''}`}
          onClick={() => navigate('/agent')}
          aria-current={route === '/agent' ? 'page' : undefined}
        >
          <Bot size={17} />
          <span>AI 规划工作台</span>
          <span className="sidebar-beta">CORE</span>
        </button>

        <div className="sidebar-section-label">执行视图</div>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/') ? 'active' : ''}`}
          onClick={() => navigate('/')}
          aria-current={route === '/' ? 'page' : undefined}
        >
          <LayoutDashboard size={17} />
          <span>总览</span>
          <span className="sidebar-link-key">01</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/plan') ? 'active' : ''}`}
          onClick={() => navigate('/plan')}
          aria-current={route === '/plan' ? 'page' : undefined}
        >
          <CalendarDays size={17} />
          <span>计划中心</span>
          <span className="sidebar-link-count">
            {primaryTrack
              ? state.tasks.filter((task) => !task.done && task.track === primaryTrack).length
              : 0}
          </span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/schedule') ? 'active' : ''}`}
          onClick={() => navigate('/schedule')}
          aria-current={route === '/schedule' ? 'page' : undefined}
        >
          <CalendarRange size={17} />
          <span>课程表</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/inbox') ? 'active' : ''}`}
          onClick={() => navigate('/inbox')}
          aria-current={route === '/inbox' ? 'page' : undefined}
        >
          <Inbox size={17} />
          <span>收件箱</span>
          {(state.inbox ?? []).some((message) => !message.read) && (
            <span className="sidebar-link-count">
              {(state.inbox ?? []).filter((message) => !message.read).length}
            </span>
          )}
        </button>

        <div className="sidebar-section-label sidebar-section-tracks">三大赛道</div>
        <div className="sidebar-tracks">
          {VISIBLE_TRACKS.map((track) => (
            <button
              key={track.key}
              type="button"
              className={`sidebar-track ${activeTrackKey === track.key ? 'active' : ''}`}
              onClick={() => navigate(`/track/${track.key}`)}
              style={{ '--track-color': track.accent } as CSSProperties}
              aria-current={activeTrackKey === track.key ? 'page' : undefined}
            >
              <span className="sidebar-track-index">{track.index}</span>
              <span className="sidebar-track-dot" />
              <span className="sidebar-track-name">{track.name}</span>
              <span className="sidebar-track-short">{track.shortLabel}</span>
            </button>
          ))}
        </div>

        <div className="sidebar-section-label sidebar-section-tools">证据与资料</div>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/kb') ? 'active' : ''}`}
          onClick={() => navigate('/kb')}
          aria-current={route === '/kb' ? 'page' : undefined}
        >
          <BookOpen size={16} />
          <span>证据资料库</span>
        </button>
        <div className="sidebar-section-label">我的</div>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/profile') ? 'active' : ''}`}
          onClick={() => navigate('/profile')}
          aria-current={route === '/profile' ? 'page' : undefined}
        >
          <UserRound size={16} />
          <span>个人档案</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/materials') ? 'active' : ''}`}
          onClick={() => navigate('/materials')}
          aria-current={route === '/materials' ? 'page' : undefined}
        >
          <FileText size={16} />
          <span>材料库</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${isActive(route, '/settings') ? 'active' : ''}`}
          onClick={() => navigate('/settings')}
          aria-current={route === '/settings' ? 'page' : undefined}
        >
          <Settings size={17} />
          <span>设置</span>
        </button>
      </nav>

      <div className="sidebar-bottom">
        <blockquote className="sidebar-quote">
          <span>“</span>
          路虽远，行则将至。
        </blockquote>
        <button
          type="button"
          className="sidebar-profile"
          onClick={() => navigate('/profile')}
          title="编辑个人档案"
        >
          <span className="sidebar-avatar">{initial}</span>
          <span className="sidebar-profile-copy">
            <strong>{displayName}</strong>
            <span>{profileMeta}</span>
          </span>
          <span className="sidebar-profile-more">···</span>
        </button>
      </div>
    </aside>
  )
}
