import { CalendarDays, Pencil } from 'lucide-react'
import { useState } from 'react'
import type { Task } from '../../shared/types'
import { getTrack } from '../data/tracks'
import { Modal } from './Modal'

interface EditTaskDialogProps {
  task: Task
  onSave: (
    patch: Partial<Pick<Task, 'title' | 'dueDate' | 'startTime' | 'endTime' | 'priority' | 'done'>>,
  ) => void
  onClose: () => void
}

const PRIORITIES: Array<{ value: Task['priority']; label: string; note: string }> = [
  { value: 'high', label: '高', note: '今天优先' },
  { value: 'medium', label: '中', note: '按计划推进' },
  { value: 'low', label: '低', note: '有空再做' },
]

export function EditTaskDialog({ task, onSave, onClose }: EditTaskDialogProps) {
  const [title, setTitle] = useState(task.title)
  const [dueDate, setDueDate] = useState(task.dueDate)
  const [startTime, setStartTime] = useState(task.startTime ?? '')
  const [endTime, setEndTime] = useState(task.endTime ?? '')
  const [priority, setPriority] = useState<Task['priority']>(task.priority)
  const [done, setDone] = useState(task.done)
  const [error, setError] = useState('')
  const track = getTrack(task.track)

  const submit = () => {
    if (!title.trim()) {
      setError('请写下这件事要做什么。')
      return
    }
    if (!dueDate) {
      setError('给这件事一个日期。')
      return
    }
    if (startTime && endTime && startTime >= endTime) {
      setError('结束时间要晚于开始时间。')
      return
    }
    onSave({ title: title.trim(), dueDate, startTime: startTime || undefined, endTime: endTime || undefined, priority, done })
    onClose()
  }

  return (
    <Modal
      title="调整行动"
      description="Agent 生成的是初稿，你可以改标题、日期和优先级。"
      icon={<Pencil size={18} />}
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
          <span>要做什么</span>
          <input
            autoFocus
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setError('')
            }}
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
            <span>截止日期</span>
            <div className="input-with-icon">
              <CalendarDays size={15} />
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </div>
          </label>
        </div>
        <div className="form-row">
          <label className="field">
            <span>开始时间（选填）</span>
            <input
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            />
          </label>
          <label className="field">
            <span>结束时间（选填）</span>
            <input
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
            />
          </label>
        </div>
        <fieldset className="priority-field">
          <legend>优先级</legend>
          <div className="priority-options">
            {PRIORITIES.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`priority-option ${priority === item.value ? 'selected' : ''}`}
                onClick={() => setPriority(item.value)}
              >
                <strong>{item.label}</strong>
                <span>{item.note}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="task-done-option">
          <input
            type="checkbox"
            checked={done}
            onChange={(event) => setDone(event.target.checked)}
          />
          <span>
            <strong>标记为已完成</strong>
            <small>也可以在任务清单或日历中直接勾选。</small>
          </span>
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary">
            保存调整
          </button>
        </div>
      </form>
    </Modal>
  )
}
