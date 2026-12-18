import { createRoot } from 'react-dom/client'
import App from './App'
import { AuthGate } from './auth/AuthGate'
import { AuthProvider } from './auth/AuthContext'
import './styles/index.css'
import './styles/auth.css'
import './styles/wut.css'
import './styles/kaoyan.css'
import './styles/employment.css'
import './styles/kb.css'
import './styles/agent.css'
import './styles/schedule.css'
import './styles/inbox.css'
import './styles/search.css'
import './styles/freshness.css'
import './styles/ai-core.css'
import { AppStoreProvider } from './store/AppStore'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element not found')

createRoot(rootElement).render(
  <AuthProvider>
    <AuthGate>
      <AppStoreProvider>
        <App />
      </AppStoreProvider>
    </AuthGate>
  </AuthProvider>,
)
