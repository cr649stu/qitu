import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import type { AuthUser, ProfileInput } from '../../shared/wut'
import {
  authApi,
  clearAuthToken,
  getAuthToken,
  setAuthToken,
} from '../lib/api'

type AuthStatus = 'loading' | 'ready' | 'error'

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  bootError: string
  login: (username: string, password: string) => Promise<void>
  register: (username: string, password: string, displayName: string) => Promise<void>
  saveProfile: (profile: ProfileInput) => Promise<void>
  logout: () => void
  retry: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [bootError, setBootError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true

    async function boot() {
      setStatus('loading')
      setBootError('')
      const token = getAuthToken()
      if (!token) {
        if (active) {
          setUser(null)
          setStatus('ready')
        }
        return
      }

      try {
        const result = await authApi.me()
        if (!active) return
        setUser(result.user)
        setStatus('ready')
      } catch (error) {
        if (!active) return
        const message = (error as Error).message || '无法连接本地账户服务。'
        if ((error as { status?: number }).status === 401) {
          clearAuthToken()
          setUser(null)
          setStatus('ready')
          return
        }
        setBootError(message)
        setStatus('error')
      }
    }

    void boot()
    return () => {
      active = false
    }
  }, [attempt])

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null)
    }
    window.addEventListener('qitu:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('qitu:unauthorized', handleUnauthorized)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const result = await authApi.login(username, password)
    setAuthToken(result.token)
    setUser(result.user)
    setStatus('ready')
    setBootError('')
  }, [])

  const register = useCallback(
    async (username: string, password: string, displayName: string) => {
      const result = await authApi.register(username, password, displayName)
      setAuthToken(result.token)
      setUser(result.user)
      setStatus('ready')
      setBootError('')
    },
    [],
  )

  const saveProfile = useCallback(async (profile: ProfileInput) => {
    const result = await authApi.updateProfile(profile)
    setUser(result.user)
  }, [])

  const logout = useCallback(() => {
    clearAuthToken()
    setUser(null)
    setStatus('ready')
    setBootError('')
  }, [])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      bootError,
      login,
      register,
      saveProfile,
      logout,
      retry,
    }),
    [status, user, bootError, login, register, saveProfile, logout, retry],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
