import { LogOut, Moon, Sun } from 'lucide-react'
import { useAuth } from '../auth/context'
import { Brand } from './Brand'
import { Button } from './Primitives'
import { ReleasePanel } from './ReleasePanel'

export function Header({ theme, toggleTheme }: { theme: 'light' | 'dark'; toggleTheme(): void }) {
  const auth = useAuth()
  return <header className="app-header"><Brand /><div className="header-actions">
    <ReleasePanel />
    <Button variant="ghost" className="theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
      {theme === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
    </Button>
    {auth.signedIn && <Button variant="ghost" onClick={() => { void auth.signOut() }} aria-label="Sign out"><LogOut size={17} aria-hidden="true" /><span className="sign-out-label">Sign out</span></Button>}
  </div></header>
}
