import { useEffect, useState } from 'react'
import { syncThemeColor } from './themeColor'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'basalt-theme'

// Начальное значение уже выставил public/theme-init.js; здесь читаем его с <html>
const readTheme = (): Theme =>
  document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'

export const useTheme = () => {
  const [theme, setTheme] = useState<Theme>(readTheme)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    syncThemeColor()
  }, [theme])

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem(STORAGE_KEY, next) } catch { /* хранилище недоступно — тема только на сессию */ }
    setTheme(next)
  }

  return { theme, toggle }
}
