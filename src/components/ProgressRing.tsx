import type { CSSProperties } from 'react'

interface ProgressRingProps {
  value: number
  color: string
  size?: number
  label?: string
}

export function ProgressRing({ value, color, size = 104, label = '已完成' }: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, value))
  const style = {
    width: size,
    height: size,
    '--ring-progress': `${clamped * 3.6}deg`,
    '--ring-color': color,
  } as CSSProperties

  return (
    <div
      className="progress-ring"
      style={style}
      role="img"
      aria-label={`${label} ${clamped}%`}
    >
      <div className="progress-ring-inner">
        <strong>{clamped}%</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}
