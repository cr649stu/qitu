import { Check, Pencil, Trash2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Task } from '../../shared/types'
import { getTrack } from '../data/tracks'
import { daysUntil, dueTone, formatMonthDay, relativeDayLabel } from '../lib/date'

interface TaskRowProps {
  task: Task
  onToggle: (taskId: string) => void
  onDelete?: (taskId: string) => void
  onEdit?: (taskId: string) => void
  compact?: boolean
}

const PRIORITY_LABEL: Record<Task['priority'], string> = {
  high: '高优先',
  medium: '中优先',
  low: '低优先',
}

export function TaskRow({ task, onToggle, onDelete, onEdit, compact = false }: TaskRowProps) {
  const track = getTrack(task.track)
  const distance = daysUntil(task.dueDate)
  const dueText = Math.abs(distance) <= 7 ? relativeDayLabel(task.dueDate) : formatMonthDay(task.dueDate)
  const style = {
    '--track-color': track.accent,
    '--track-soft': track.accentSoft,
  } as CSSProperties

  return (
    <div className={`task-row ${task.done ? 'is-done' : ''} ${compact ? 'is-compact' : ''}`} style={style}>
      <button
        type="button"
        className={`task-check ${task.done ? 'checked' : ''}`}
        onClick={() => onToggle(task.id)}
        aria-label={task.done ? `将「${task.title}」标记为未完成` : `完成「${task.title}」`}
        aria-pressed={task.done}
      >
        {task.done && <Check size={12} strokeWidth={3} />}
      </button>

      <div className="task-main">
        <span className="task-title">{task.title}</span>
        <div className="task-meta">
          <span className="task-track">
            <i />
            {track.name}
          </span>
          <span className={`task-due ${task.done ? 'is-muted' : dueTone(task.dueDate)}`}>
            {task.done ? `原定 ${formatMonthDay(task.dueDate)}` : dueText}
          </span>
          {task.startTime && (
            <span className="task-time">
              {task.startTime}
              {task.endTime ? `—${task.endTime}` : ''}
            </span>
          )}
          {!task.done && task.priority === 'high' && (
            <span className="task-priority">{PRIORITY_LABEL[task.priority]}</span>
          )}
        </div>
      </div>

      {onDelete && (
        <>
          {onEdit && (
            <button
              type="button"
              className="task-edit"
              onClick={() => onEdit(task.id)}
              aria-label={`调整「${task.title}」`}
              title="调整任务"
            >
              <Pencil size={13} />
            </button>
          )}
        <button
          type="button"
          className="task-delete"
          onClick={() => onDelete(task.id)}
          aria-label={`删除「${task.title}」`}
          title="删除任务"
        >
          <Trash2 size={14} />
        </button>
        </>
      )}
    </div>
  )
}
