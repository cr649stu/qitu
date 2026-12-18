import type { DataFreshness } from '../../shared/freshness'

export function FreshnessBadge({
  freshness,
  compact = false,
}: {
  freshness?: DataFreshness
  compact?: boolean
}) {
  if (!freshness) return null
  return (
    <span
      className={`freshness-badge is-${freshness.status}`}
      title={freshness.detail}
    >
      {freshness.label}
      {!compact && freshness.verifiedAt ? ` · 核对 ${freshness.verifiedAt}` : ''}
    </span>
  )
}
