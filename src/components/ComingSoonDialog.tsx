import { Sparkles, Wrench } from 'lucide-react'
import type { TrackConfig, TrackTool } from '../data/tracks'
import { Modal } from './Modal'

interface ComingSoonDialogProps {
  tool: TrackTool
  track: TrackConfig
  onAskAi: (prompt: string) => void
  onClose: () => void
}

export function ComingSoonDialog({ tool, track, onAskAi, onClose }: ComingSoonDialogProps) {
  const Icon = tool.icon
  const prompt = `我想先把「${track.name}」里的「${tool.name}」用起来。请基于我当前的任务，给我一个今天就能开始执行的最小步骤。`

  return (
    <Modal
      title={tool.name}
      description={tool.description}
      icon={<Icon size={19} />}
      size="sm"
      onClose={onClose}
    >
      <div className="soon-preview">
        <span className="soon-badge">
          <Wrench size={12} />
          正在规划
        </span>
        <h3>这是为「{track.name}」预留的专属工具。</h3>
        <p>
          当前版本先把数据和导航框架搭好。这个工具会在后续迭代中接入，你现在仍然可以让
          AI 基于当前任务，先跑一遍它的核心思路。
        </p>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          知道了
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            onAskAi(prompt)
            onClose()
          }}
        >
          <Sparkles size={15} />
          先和 AI 聊聊
        </button>
      </div>
    </Modal>
  )
}
