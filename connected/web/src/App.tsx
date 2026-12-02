import { useEffect, useState } from 'react'
import { useAuth } from './auth/context'
import { build } from './build'
import { Landing } from './pages/Landing'
import { Workspace } from './pages/Workspace'
import { Header } from './ui/Header'

function savedTheme(): 'light' | 'dark' {
  try { return localStorage.getItem('aurora.connected.theme') === 'dark' ? 'dark' : 'light' }
  catch { return 'light' }
}

export function App() {
  const auth = useAuth()
  const [theme, setTheme] = useState(savedTheme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('aurora.connected.theme', theme) } catch { /* The theme still works without browser persistence. */ }
  }, [theme])
  return <><a href="#main-content" className="skip-link">Skip to main content</a>
    <Header theme={theme} toggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
    {build.verification === 'test-only' && <p className="test-only-banner">TEST ONLY · Authentication and API records are browser-test fixtures. This artifact must never be deployed.</p>}
    {auth.signedIn ? <Workspace /> : <Landing />}
  </>
}
