import { CircleAlert, Database } from 'lucide-react'
import type { DataReleaseInfo } from '../../shared/freshness'

export function DataReleaseBanner({
  release,
  currentCycleYear,
  missingCurrentCycle = false,
}: {
  release?: DataReleaseInfo
  currentCycleYear?: number
  missingCurrentCycle?: boolean
}) {
  if (!release) return null
  const cycle = currentCycleYear ?? release.currentCycleYear
  return (
    <div className={`data-release-banner${missingCurrentCycle ? ' is-warning' : ''}`}>
      <span className="data-release-main">
        <Database size={13} />
        数据包 {release.dataVersion}
        <small>{release.origin === 'user-pack' ? '用户数据包' : '安装包内置'}</small>
      </span>
      <span>当前招生周期：{cycle} 届</span>
      <span>最近核验：{release.verifiedAt ?? '未注明'}</span>
      {missingCurrentCycle && (
        <strong>
          <CircleAlert size={13} />
          {cycle} 届资料尚未收录，以下内容仅作往期参考
        </strong>
      )}
      {release.fallbackReason && (
        <span className="data-release-fallback">
          <CircleAlert size={13} />
          {release.fallbackReason}
        </span>
      )}
    </div>
  )
}
