import {
  ArrowRight,
  BookOpenCheck,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type PropsWithChildren,
} from 'react'
import type { WutCatalogResponse } from '../../shared/wut'
import { BrandMark } from '../components/BrandMark'
import { ChoiceDialog } from '../components/ChoiceDialog'
import { WindowControls } from '../components/WindowControls'
import { wutApi } from '../lib/api'
import { useAuth } from './AuthContext'

function AuthChrome() {
  return (
    <div className="auth-chrome">
      <div className="auth-chrome-brand">
        <BrandMark size={26} />
        <span>启途</span>
        <em>武汉理工大学</em>
      </div>
      <WindowControls />
    </div>
  )
}

function AuthLayout({ children }: PropsWithChildren) {
  return (
    <div className="auth-shell">
      <AuthChrome />
      <div className="auth-layout">
        <aside className="auth-poster">
          <span className="auth-poster-orbit auth-poster-orbit-one" />
          <span className="auth-poster-orbit auth-poster-orbit-two" />
          <div className="auth-poster-copy">
            <span className="auth-poster-kicker">WUT · POSTGRADUATE RECOMMENDATION</span>
            <h1>
              把三年的积累，
              <br />
              换成一张
              <br />
              <em>有依据</em>的选择表。
            </h1>
            <p>
              武汉理工大学保研情报库。政策、学院门槛、公示分数、竞赛加分与去向样本，
              全部标注来源。
            </p>
          </div>
          <div className="auth-poster-points">
            <div>
              <BookOpenCheck size={17} />
              <span>
                <strong>官方原文可追溯</strong>
                每条政策与分数都有来源链接
              </span>
            </div>
            <div>
              <MapPin size={17} />
              <span>
                <strong>覆盖全校学院专业</strong>
                先按你的届别与专业建立档案
              </span>
            </div>
            <div>
              <ShieldCheck size={17} />
              <span>
                <strong>不收集学号</strong>
                本地账户，资料只保存在这台电脑
              </span>
            </div>
          </div>
          <span className="auth-poster-footer">启途 · 武汉理工保研专项</span>
        </aside>
        <main className="auth-panel">{children}</main>
      </div>
    </div>
  )
}

function AuthScreen() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    setError('')
    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('两次输入的密码不一致。')
        return
      }
      if (password.length < 8) {
        setError('密码至少需要 8 位。')
        return
      }
    }
    setPending(true)
    try {
      if (mode === 'login') await login(username, password)
      else await register(username, password, displayName)
    } catch (caught) {
      setError((caught as Error).message || '操作失败，请稍后再试。')
    } finally {
      setPending(false)
    }
  }

  const switchMode = (next: 'login' | 'register') => {
    setMode(next)
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  return (
    <AuthLayout>
      <div className="auth-form-inner">
        <span className="auth-eyebrow">
          <ShieldCheck size={13} />
          本地账户 · 不连接学校系统
        </span>
        <h2>{mode === 'login' ? '欢迎回来。' : '建立你的保研档案。'}</h2>
        <p className="auth-subtitle">
          {mode === 'login'
            ? '登录后查看与你所在学院、专业相关的官方口径和历年数据。'
            : '账号只保存在本机，用于保存届别、学院和专业；不需要学号或身份证。'}
        </p>

        <div className="auth-tabs" role="tablist" aria-label="登录或注册">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'active' : ''}
            onClick={() => switchMode('register')}
          >
            注册
          </button>
        </div>

        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>怎么称呼你</span>
              <div className="auth-input">
                <UserRound size={16} />
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="例如：小林"
                  maxLength={40}
                  autoComplete="nickname"
                />
              </div>
            </label>
          )}

          <label className="auth-field">
            <span>用户名</span>
            <div className="auth-input">
              <UserRound size={16} />
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="3-32 个字符"
                autoComplete="username"
                maxLength={32}
                required
              />
            </div>
          </label>

          <label className="auth-field">
            <span>密码</span>
            <div className="auth-input">
              <KeyRound size={16} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={mode === 'register' ? '至少 8 位' : '输入密码'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={8}
                required
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          {mode === 'register' && (
            <label className="auth-field">
              <span>确认密码</span>
              <div className="auth-input">
                <KeyRound size={16} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="再输入一次"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
            </label>
          )}

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" className="auth-submit" disabled={pending}>
            {pending ? (
              <Loader2 size={17} className="spin" />
            ) : (
              <ArrowRight size={17} />
            )}
            {pending ? '请稍候…' : mode === 'login' ? '登录启途' : '创建本地账户'}
          </button>
        </form>

        <p className="auth-smallprint">
          本地账户暂无找回密码功能。请使用你记得住的密码；换电脑需要重新注册。
        </p>
        <div className="auth-trust-row">
          <span>
            <ShieldCheck size={12} /> 密码使用 scrypt 哈希
          </span>
          <span>
            <GraduationCap size={12} /> 专为武理保研
          </span>
        </div>
      </div>
    </AuthLayout>
  )
}

function ProfileOnboarding() {
  const { user, saveProfile } = useAuth()
  const [catalog, setCatalog] = useState<WutCatalogResponse | null>(null)
  const [loadError, setLoadError] = useState('')
  const [graduationYear, setGraduationYear] = useState('')
  const [collegeId, setCollegeId] = useState('')
  const [majorId, setMajorId] = useState('')
  const [picker, setPicker] = useState<'college' | 'major' | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let active = true
    void wutApi
      .catalog()
      .then((result) => {
        if (active) setCatalog(result)
      })
      .catch((caught) => {
        if (active) setLoadError((caught as Error).message || '无法读取学院专业目录。')
      })
    return () => {
      active = false
    }
  }, [])

  const collegeMajors = useMemo(() => {
    if (!catalog || !collegeId) return []
    return catalog.majors
      .filter((major) => major.collegeId === collegeId && major.status !== 'stopped')
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  }, [catalog, collegeId])

  const selectedCollege = catalog?.colleges.find((college) => college.id === collegeId)
  const selectedMajor = collegeMajors.find((major) => major.id === majorId)

  const chooseCollege = (nextCollegeId: string) => {
    setCollegeId(nextCollegeId)
    setMajorId('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!graduationYear || !collegeId || !majorId) {
      setError('请选择届别、学院和专业。')
      return
    }
    setPending(true)
    setError('')
    try {
      await saveProfile({
        graduationYear: Number(graduationYear),
        collegeId,
        majorId,
      })
    } catch (caught) {
      setError((caught as Error).message || '保存档案失败，请稍后再试。')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout>
      <div className="auth-form-inner onboarding">
        <span className="auth-eyebrow">
          <GraduationCap size={13} />
          一步建立个人档案
        </span>
        <h2>先告诉我们，你在哪一届。</h2>
        <p className="auth-subtitle">
          {user?.displayName ? `${user.displayName}，` : ''}
          这些信息决定默认展示的学院政策与分数参考。你之后仍然可以切换查看其他学院。
        </p>

        {loadError ? (
          <div className="auth-error auth-load-error">
            {loadError}
            <button type="button" onClick={() => window.location.reload()}>
              重新加载
            </button>
          </div>
        ) : !catalog ? (
          <div className="auth-catalog-loading">
            <Loader2 size={18} className="spin" /> 正在读取学院专业目录…
          </div>
        ) : (
          <form className="auth-form" onSubmit={(event) => void submit(event)}>
            <div className="auth-field">
              <span>毕业届别</span>
              <div className="auth-choice-chips" role="group" aria-label="选择毕业届别">
                {catalog.graduationYears.map((year) => (
                  <button
                    key={year}
                    type="button"
                    className={graduationYear === String(year) ? 'active' : ''}
                    onClick={() => {
                      setGraduationYear(String(year))
                      setError('')
                    }}
                  >
                    {year} 届
                  </button>
                ))}
              </div>
            </div>

            <div className="auth-field">
              <span>学院</span>
              <button
                type="button"
                className={`auth-picker ${selectedCollege ? '' : 'is-placeholder'}`}
                onClick={() => setPicker('college')}
              >
                <BookOpenCheck size={16} />
                <span>{selectedCollege?.name ?? '点击选择学院'}</span>
                <ChevronDown size={15} />
              </button>
            </div>

            <div className="auth-field">
              <span>专业</span>
              <button
                type="button"
                className={`auth-picker ${selectedMajor ? '' : 'is-placeholder'}`}
                onClick={() => {
                  if (collegeId) setPicker('major')
                }}
                disabled={!collegeId}
              >
                <MapPin size={16} />
                <span>
                  {selectedMajor?.name ??
                    (collegeId ? '点击选择专业' : '请先选择学院')}
                </span>
                <ChevronDown size={15} />
              </button>
            </div>

            {error && <p className="auth-error">{error}</p>}

            <button type="submit" className="auth-submit" disabled={pending}>
              {pending ? <Loader2 size={17} className="spin" /> : <ArrowRight size={17} />}
              {pending ? '保存中…' : '进入我的保研工作台'}
            </button>
          </form>
        )}

        <div className="auth-profile-note">
          <ShieldCheck size={14} />
          <p>
            档案只存于本机 SQLite 账户数据库。权威数据来自学校/学院官网；
            去向样本会单独标记为“非官方样本”。
          </p>
        </div>
      </div>
      {picker === 'college' && catalog && (
        <ChoiceDialog
          title="选择学院"
          description="点击学院即可选中；之后还能在保研页随时切换。"
          icon={<BookOpenCheck size={18} />}
          options={catalog.colleges.map((college) => ({
            id: college.id,
            label: college.name,
            hint: college.site.replace(/^https?:\/\//, '').replace(/\/$/, ''),
          }))}
          selectedId={collegeId}
          searchPlaceholder="搜索学院名称"
          onSelect={(id) => {
            chooseCollege(id)
            setPicker(null)
            setError('')
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'major' && (
        <ChoiceDialog
          title="选择专业"
          description={selectedCollege ? `${selectedCollege.name} · ${collegeMajors.length} 个专业` : undefined}
          icon={<MapPin size={18} />}
          options={collegeMajors.map((major) => ({
            id: major.id,
            label: major.name,
            badge: major.status === 'new' ? '2026 新设' : undefined,
          }))}
          selectedId={majorId}
          searchPlaceholder="搜索专业名称"
          onSelect={(id) => {
            setMajorId(id)
            setPicker(null)
            setError('')
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </AuthLayout>
  )
}

function AuthLoading({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <div className="auth-loading-screen">
      <AuthChrome />
      <BrandMark size={54} />
      <strong>启途</strong>
      {error ? (
        <>
          <p>{error}</p>
          <button type="button" className="auth-submit compact" onClick={onRetry}>
            重新连接本地服务
          </button>
        </>
      ) : (
        <span className="auth-loading-line">
          <i />
        </span>
      )}
    </div>
  )
}

export function AuthGate({ children }: PropsWithChildren) {
  const { status, user, bootError, retry } = useAuth()

  if (status === 'loading') return <AuthLoading />
  if (status === 'error') return <AuthLoading error={bootError} onRetry={retry} />
  if (!user) return <AuthScreen />
  if (!user.profile) return <ProfileOnboarding />
  return <>{children}</>
}
