import { useCallback, useEffect, useState } from 'react'
import type { PrimaryTrack } from '../../shared/wut'
import { useAuth } from '../auth/AuthContext'

export type { PrimaryTrack }

export const PRIMARY_TRACKS: Array<{ key: PrimaryTrack; label: string; note: string }> = [
  { key: 'baoyan', label: '保研', note: '推免规则、名额、材料与时间线' },
  { key: 'kaoyan', label: '考研', note: '院校、分数线、政策与复习计划' },
  { key: 'jiuye', label: '就业', note: '求职方向、材料与申请节奏' },
]

const PRIMARY_TRACK_KEY = 'qitu.agent.primaryTrack'
const PRIMARY_TRACK_EVENT = 'qitu:primary-track-changed'

export function trackLabel(track: PrimaryTrack): string {
  return PRIMARY_TRACKS.find((item) => item.key === track)?.label ?? track
}

export function readPrimaryTrack(): PrimaryTrack | null {
  try {
    const value = localStorage.getItem(PRIMARY_TRACK_KEY)
    return value === 'baoyan' || value === 'kaoyan' || value === 'jiuye' ? value : null
  } catch {
    return null
  }
}

export function writePrimaryTrack(track: PrimaryTrack | null): void {
  try {
    if (track) localStorage.setItem(PRIMARY_TRACK_KEY, track)
    else localStorage.removeItem(PRIMARY_TRACK_KEY)
  } catch {
    // 本地存储不可用时仍保留当前页面状态。
  }
  window.dispatchEvent(new CustomEvent(PRIMARY_TRACK_EVENT, { detail: track }))
}

export function usePrimaryTrack(): {
  primaryTrack: PrimaryTrack | null
  setPrimaryTrack: (track: PrimaryTrack) => void
} {
  const { user, saveProfile } = useAuth()
  const accountTrack = user?.profile?.primaryTrack ?? null
  const [primaryTrack, setPrimaryTrackState] = useState<PrimaryTrack | null>(
    () => accountTrack ?? readPrimaryTrack(),
  )

  useEffect(() => {
    if (!accountTrack) return
    setPrimaryTrackState(accountTrack)
    if (readPrimaryTrack() !== accountTrack) writePrimaryTrack(accountTrack)
  }, [accountTrack])

  useEffect(() => {
    const refresh = () => setPrimaryTrackState(readPrimaryTrack())
    window.addEventListener(PRIMARY_TRACK_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(PRIMARY_TRACK_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  const setPrimaryTrack = useCallback(
    (track: PrimaryTrack) => {
      setPrimaryTrackState(track)
      writePrimaryTrack(track)
      if (user?.profile) {
        void saveProfile({ ...user.profile, primaryTrack: track }).catch(() => {
          // 账户保存失败时保留当前会话的本地值。
        })
      }
    },
    [saveProfile, user],
  )

  return {
    primaryTrack,
    setPrimaryTrack,
  }
}
