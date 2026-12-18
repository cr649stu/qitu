import { CalendarDays, Milestone } from 'lucide-react'
import { useState } from 'react'
import type { Milestone as MilestoneType, TrackKey } from '../../shared/types'
import { getTrack } from '../data/tracks'
import { toDateKey } from '../lib/date'
import { Modal } from './Modal'

interface MilestoneDialogProps {
  milestone?: MilestoneType
  defaultTrack: TrackKey
  onSave: (input: { title: string; date: string; note: string; done: boolean }) => void
  onClose: () => void
}

export function MilestoneDialog({ milestone, defaultTrack, onSave, onClose }: MilestoneDialogProps) {
  const [title, setTitle] = useState(milestone?.title ?? '')
  const [date, setDate] = useState(milestone?.date ?? toDateKey())
  const [note, setNote] = useState(milestone?.note ?? '')
  const [done, setDone] = useState(milestone?.done ?? false)
  const [error, setError] = useState('')
  const track = getTrack(milestone?.track ?? defaultTrack)

  function submit() {
    if (!title.trim()) {
      setError('写下一个明确的长期目标或阶段节点。')
      return
    }
    if (!date) {
      setError('给这个节点一个建议日期。')
      return
    }
    onSave({ title: title.trim(), date, note: note.trim(), done })
    onClose()
  }

  return (
    <Modal
      title={milestone ? '调整长期节点' : '新建长期节点'}
      description="长期节点是阶段目标，不是每日任务；日期只是建议节奏。"
      icon={<Milestone size={18} />}
      size="sm"
      onClose={onClose}
    >
      <form
        className="task-form"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <label className="field">
          <span>节点名称</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setError('')
            }}
            placeholder="例如：完成第一轮数学真题"
            maxLength={120}
          />
        </label>
        <div className="form-row">
          <label className="field">
            <span>所属赛道</span>
            <div className="locked-track">
              {track.name}
              <small>由主攻目标决定</small>
            </div>
          </label>
          <label className="field">
            <span>建议日期</span>
            <div className="input-with-icon">
              <CalendarDays size={15} />
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
          </label>
        </div>
        <label className="field">
          <span>备注（选填）</span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="这一阶段要完成什么、达到什么程度"
            maxLength={300}
          />
        </label>
        {milestone && (
          <label className="task-done-option">
            <input
              type="checkbox"
              checked={done}
              onChange={(event) => setDone(event.target.checked)}
            />
            <span>
              <strong>标记为已完成</strong>
              <small>也可以在长期节点列表中直接勾选。</small>
            </span>
          </label>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary">
            {milestone ? '保存调整' : '创建节点'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
