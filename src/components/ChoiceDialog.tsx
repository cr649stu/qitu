import { Check, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Modal } from './Modal'

export interface ChoiceOption {
  id: string
  label: string
  hint?: string
  badge?: string
}

interface ChoiceDialogProps {
  title: string
  description?: string
  icon?: ReactNode
  options: ChoiceOption[]
  selectedId: string
  onSelect: (id: string) => void
  onClose: () => void
  searchPlaceholder?: string
}

export function ChoiceDialog({
  title,
  description,
  icon,
  options,
  selectedId,
  onSelect,
  onClose,
  searchPlaceholder = '输入名称筛选',
}: ChoiceDialogProps) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const needle = query.trim()
    if (!needle) return options
    return options.filter(
      (option) =>
        option.label.includes(needle) ||
        option.hint?.includes(needle) ||
        option.badge?.includes(needle),
    )
  }, [options, query])

  return (
    <Modal title={title} description={description} icon={icon} onClose={onClose}>
      <div className="choice-dialog">
        <label className="choice-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            autoFocus
          />
        </label>
        <div className="choice-grid">
          {filtered.map((option) => {
            const active = option.id === selectedId
            return (
              <button
                key={option.id}
                type="button"
                className={`choice-card ${active ? 'is-active' : ''}`}
                onClick={() => onSelect(option.id)}
              >
                <span className="choice-card-copy">
                  <strong>{option.label}</strong>
                  {option.hint && <em>{option.hint}</em>}
                </span>
                {option.badge && <span className="choice-card-badge">{option.badge}</span>}
                {active && <Check size={16} className="choice-card-check" />}
              </button>
            )
          })}
        </div>
        {filtered.length === 0 && <p className="choice-empty">没有匹配项，换个关键词试试。</p>}
      </div>
    </Modal>
  )
}
