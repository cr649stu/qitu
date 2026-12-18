import { Copy, Minus, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'

export function WindowControls() {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    let mounted = true
    void window.qitu.window.isMaximized().then((value) => {
      if (mounted) setMaximized(value)
    })
    const unsubscribe = window.qitu.window.onMaximized(setMaximized)
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  const toggleMaximize = () => {
    void window.qitu.window.toggleMaximize().then(setMaximized)
  }

  return (
    <div className="window-controls" aria-label="窗口控制">
      <button
        type="button"
        className="window-control"
        onClick={() => void window.qitu.window.minimize()}
        title="最小化"
        aria-label="最小化窗口"
      >
        <Minus size={13} />
      </button>
      <button
        type="button"
        className="window-control"
        onClick={toggleMaximize}
        title={maximized ? '还原' : '最大化'}
        aria-label={maximized ? '还原窗口' : '最大化窗口'}
      >
        {maximized ? <Copy size={11} /> : <Square size={10} />}
      </button>
      <button
        type="button"
        className="window-control is-close"
        onClick={() => void window.qitu.window.close()}
        title="关闭"
        aria-label="关闭窗口"
      >
        <X size={14} />
      </button>
    </div>
  )
}
