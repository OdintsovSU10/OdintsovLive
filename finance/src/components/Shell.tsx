import type { FC, ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../lib/theme'
import { SignOutButton } from '../auth/SignOutButton'
import './Shell.css'

interface IShellProps {
  children: ReactNode
}

export const Shell: FC<IShellProps> = ({ children }) => {
  const { theme, toggle } = useTheme()
  const themeLabel = theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'

  return (
    <div className="shell">
      <header className="shell-header">
        <span className="shell-title">Kivaro</span>
        <nav className="shell-tabs" aria-label="Разделы">
          <NavLink to="/accountable">Подотчёт</NavLink>
          <NavLink to="/payments">Оплаты</NavLink>
        </nav>
        <div className="shell-actions">
          <button type="button" className="shell-icon" onClick={toggle} aria-label={themeLabel} title={themeLabel}>
            {theme === 'dark' ? <Sun size={20} strokeWidth={1.5} /> : <Moon size={20} strokeWidth={1.5} />}
          </button>
          <SignOutButton className="shell-icon shell-signout" showLabel={false} />
        </div>
      </header>
      <main className="shell-main">{children}</main>
    </div>
  )
}
