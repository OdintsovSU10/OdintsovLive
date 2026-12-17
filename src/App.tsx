import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { syncThemeColor } from './lib/themeColor'
import { FINANCE_URL } from './lib/constants'
import type { User } from '@supabase/supabase-js'
import { Coffee } from 'lucide-react'
import './App.css'
import Sidebar from './components/Sidebar'
import Logo from './components/Logo'
import AppUpdatePrompt from './components/AppUpdatePrompt'
import AuthPage from './pages/AuthPage'
import HomePage from './pages/HomePage'

const SalaryPage = lazy(() => import('./pages/salary'))
const SalaryMonthRedirect = lazy(() => import('./pages/salary/SalaryMonthRedirect'))
const RentPage = lazy(() => import('./pages/RentPage'))
const RentMonthPage = lazy(() => import('./pages/RentMonthPage'))
const ExpensesPage = lazy(() => import('./pages/expenses'))
const TodoPage = lazy(() => import('./pages/TodoPage'))
const BodyPage = lazy(() => import('./pages/body/BodyPage'))
const CarPage = lazy(() => import('./pages/car'))
const TenderPage = lazy(() => import('./pages/tender'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const NewsPage = lazy(() => import('./pages/news'))
const PricesPage = lazy(() => import('./pages/prices'))
const CryptoPage = lazy(() => import('./pages/crypto'))

// «Подотчёт» и «Оплаты» переехали в отдельное приложение Kivaro
function FinanceRedirect() {
  useEffect(() => {
    window.location.replace(FINANCE_URL + window.location.pathname)
  }, [])
  return null
}

type Theme = 'light' | 'dark'

interface Profile {
  approved: boolean
  is_admin: boolean
}

const SESSION_TIMEOUT_MS = 8000
const PROFILE_TIMEOUT_MS = 20000

function withTimeout<T>(promise: PromiseLike<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      reject(new Error(`${label} timed out`))
    }, timeoutMs)

    promise.then(
      value => {
        window.clearTimeout(timeoutId)
        resolve(value)
      },
      error => {
        window.clearTimeout(timeoutId)
        reject(error)
      }
    )
  })
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = String((error as { message?: unknown }).message || '').trim()
    if (message) return message
  }
  return fallback
}

function clearStoredAuthSession() {
  ;[localStorage, sessionStorage].forEach(storage => {
    Object.keys(storage).forEach(key => {
      if (
        key.startsWith('sb-')
        || key.includes('supabase.auth.token')
        || key.includes('supabase.auth.refreshToken')
      ) {
        storage.removeItem(key)
      }
    })
  })
}

function App() {
  const [collapsed, setCollapsed] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  // Для кого профиль уже загружен или грузится: события сессии при возврате в приложение
  // не должны перезапрашивать его и при сбое сети сбрасывать экран с открытой формой
  const profileUserIdRef = useRef<string | null>(null)
  const [idleMode, setIdleMode] = useState(false)
  const [idleDateTime, setIdleDateTime] = useState({ weekday: '', day: '', time: '', period: '', colorIndex: 0 })
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('theme') as Theme
    if (saved) return saved
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
    syncThemeColor()
  }, [theme])

  useEffect(() => {
    if (!idleMode) return
    const update = () => {
      const now = new Date()
      const hours24 = now.toLocaleString('en-US', { timeZone: 'Europe/Moscow', hour: 'numeric', hour12: false })
      const hours = parseInt(hours24)
      const hours12 = hours % 12 || 12
      const minuteNum = now.toLocaleString('en-US', { timeZone: 'Europe/Moscow', minute: 'numeric' })
      const minutes = minuteNum.padStart(2, '0')
      const period = hours < 12 ? 'AM' : 'PM'
      const currentMinute = parseInt(minuteNum)

      setIdleDateTime({
        weekday: now.toLocaleDateString('ru-RU', {
          timeZone: 'Europe/Moscow',
          weekday: 'short'
        }).toUpperCase().replace('.', ''),
        day: now.toLocaleDateString('ru-RU', {
          timeZone: 'Europe/Moscow',
          day: 'numeric'
        }),
        time: `${hours12}:${minutes}`,
        period,
        colorIndex: currentMinute % 7
      })
    }
    update()
    const interval = setInterval(update, 1000)
    return () => clearInterval(interval)
  }, [idleMode])

  useEffect(() => {
    let active = true

    withTimeout(supabase.auth.getSession(), SESSION_TIMEOUT_MS, 'Auth session')
      .then(({ data: { session } }) => {
        if (!active) return

        if (session?.user) {
          syncUser(session.user)
        } else {
          setUser(null)
          setLoading(false)
        }
      })
      .catch(error => {
        console.error('Error loading auth session:', error)
        if (!active) return

        setUser(null)
        setProfile(null)
        setProfileError(null)
        setLoading(false)
      })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        syncUser(session.user)
      } else {
        profileUserIdRef.current = null
        setUser(null)
        setProfile(null)
        setProfileError(null)
        setLoading(false)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  // Тот же пользователь — состояние и профиль не трогаем, новый — грузим профиль один раз
  const syncUser = (nextUser: User) => {
    setUser(prev => (prev?.id === nextUser.id ? prev : nextUser))
    if (profileUserIdRef.current === nextUser.id) return
    setProfileError(null)
    void loadProfile(nextUser.id)
  }

  const resetLocalAuth = async () => {
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch (error) {
      console.warn('Could not sign out locally:', error)
    }

    clearStoredAuthSession()
    window.location.assign('/')
  }

  const loadProfile = async (userId: string, allowSessionRefresh = true): Promise<void> => {
    profileUserIdRef.current = userId
    setProfileError(null)

    try {
      const { data, error } = await withTimeout(
        supabase
          .from('profiles')
          .select('approved, is_admin')
          .eq('id', userId)
          .single(),
        PROFILE_TIMEOUT_MS,
        'Profile'
      )

      if (error) {
        console.error('Error loading profile:', error)
        throw error
      }

      if (!data) {
        setProfile(null)
        setProfileError('Профиль пользователя не найден')
        return
      }

      setProfile(data)
      void loadFontSettings(userId)
    } catch (error) {
      console.error('Error loading profile:', error)

      if (allowSessionRefresh) {
        try {
          const { data: { session }, error: refreshError } = await withTimeout(
            supabase.auth.refreshSession(),
            SESSION_TIMEOUT_MS,
            'Refresh session'
          )

          if (!refreshError && session?.user) {
            setUser(session.user)
            await loadProfile(session.user.id, false)
            return
          }

          if (refreshError) {
            console.error('Error refreshing session:', refreshError)
          }
        } catch (refreshError) {
          console.error('Error refreshing session:', refreshError)
        }
      }

      profileUserIdRef.current = null
      setProfile(null)
      setProfileError(getErrorMessage(error, 'Не удалось загрузить профиль'))
    } finally {
      setLoading(false)
    }
  }

  const loadFontSettings = async (userId: string) => {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (error) {
      console.warn('Could not load font settings:', error)
      return
    }

    if (data) {
      const settings = {
        headline: data.font_headline || 'Cormorant Garamond',
        body: data.font_body || 'DM Sans',
        mono: data.font_mono || 'DM Mono',
        fontSize: data.font_size_base || 16,
        customFonts: data.custom_fonts || []
      }

      // Применяем шрифты
      document.documentElement.style.setProperty('--font-headline', `'${settings.headline}', Georgia, serif`)
      document.documentElement.style.setProperty('--font-body', `'${settings.body}', sans-serif`)
      document.documentElement.style.setProperty('--font-mono', `'${settings.mono}', monospace`)

      // Применяем размер шрифта
      document.documentElement.style.setProperty('--font-size-base', `${settings.fontSize}px`)
      document.documentElement.style.fontSize = `${settings.fontSize}px`

      // Загружаем кастомные шрифты
      settings.customFonts.forEach((font: { name: string; url: string }) => {
        if (!document.getElementById(`custom-font-${font.name}`)) {
          const style = document.createElement('style')
          style.id = `custom-font-${font.name}`
          style.textContent = `
            @font-face {
              font-family: '${font.name}';
              src: url('${font.url}');
              font-weight: 100 900;
              font-style: normal;
            }
          `
          document.head.appendChild(style)
        }
      })

      // Загружаем Google Fonts
      const googleFonts = [settings.headline, settings.body, settings.mono]
        .filter(f => !settings.customFonts.find((cf: { name: string }) => cf.name === f))
        .filter(f => f !== 'Georgia')
        .map(f => f.replace(/ /g, '+'))
        .join('&family=')

      if (googleFonts) {
        let link = document.getElementById('dynamic-fonts') as HTMLLinkElement
        if (!link) {
          link = document.createElement('link')
          link.id = 'dynamic-fonts'
          link.rel = 'stylesheet'
          document.head.appendChild(link)
        }
        link.href = `https://fonts.googleapis.com/css2?family=${googleFonts}:wght@400;500;600;700&display=swap`
      }
    }
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
      </div>
    )
  }

  if (!user) {
    return <AuthPage onAuth={() => {}} />
  }

  if (profileError || !profile) {
    return (
      <div className="pending-screen">
        <div className="pending-card">
          <h2>Профиль не загрузился</h2>
          <p>Авторизация есть, но данные профиля не удалось получить.</p>
          <p>{profileError || 'Повторите загрузку профиля.'}</p>
          <button
            onClick={() => {
              setLoading(true)
              void loadProfile(user.id)
            }}
            className="logout-link"
          >
            Повторить
          </button>
          <button onClick={() => void resetLocalAuth()} className="logout-link">
            Войти заново
          </button>
        </div>
      </div>
    )
  }

  if (profile.approved !== true) {
    return (
      <div className="pending-screen">
          <div className="pending-card">
            <h2>Ожидание одобрения</h2>
            <p>Ваша заявка на регистрацию находится на рассмотрении.</p>
            <p>Администратор свяжется с вами после одобрения.</p>
            <button onClick={() => supabase.auth.signOut()} className="logout-link">
              Выйти
            </button>
          </div>
        </div>
    )
  }

  return (
    <BrowserRouter>
      <div className="app">
        <Sidebar
          collapsed={collapsed}
          onToggle={() => setCollapsed(!collapsed)}
          theme={theme}
          onThemeToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          isAdmin={profile?.is_admin}
        />
        <main className={`main-content ${collapsed ? 'collapsed' : ''}`}>
          <Suspense fallback={<div className="page-loading"><div className="loading-spinner" /></div>}>
            <Routes>
              <Route path="/" element={<HomePage userId={user.id} />} />
              <Route path="/calendar" element={<Navigate to="/salary?tab=days" replace />} />
              <Route path="/salary" element={<SalaryPage />} />
              <Route path="/salary/:year/:month" element={<SalaryMonthRedirect />} />
              <Route path="/vacation-rate" element={<Navigate to="/salary?tab=vacation" replace />} />
              <Route path="/rent" element={<RentPage />} />
              <Route path="/rent/:year/:month" element={<RentMonthPage />} />
              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/accountable" element={<FinanceRedirect />} />
              <Route path="/payments" element={<FinanceRedirect />} />
              <Route path="/crypto" element={<CryptoPage />} />
              <Route path="/bitcoin" element={<Navigate to="/crypto?coin=bitcoin" replace />} />
              <Route path="/todo" element={<TodoPage />} />
              <Route path="/body" element={<BodyPage />} />
              <Route path="/body/weight" element={<Navigate to="/body" replace />} />
              <Route path="/body/params" element={<Navigate to="/body" replace />} />
              <Route path="/car" element={<CarPage />} />
              <Route path="/tender" element={<TenderPage isAdmin={!!profile?.is_admin} />} />
              <Route path="/tender/admin" element={<Navigate to={profile?.is_admin ? '/tender?tab=admin' : '/tender'} replace />} />
              {profile?.is_admin && <Route path="/news" element={<NewsPage />} />}
              {profile?.is_admin && <Route path="/prices" element={<PricesPage />} />}
              {profile?.is_admin && <Route path="/admin" element={<AdminPage />} />}
            </Routes>
          </Suspense>
        </main>

        <button className="idle-btn" onClick={() => setIdleMode(true)} title="Ожидание">
          <Coffee size={20} />
        </button>

        <AppUpdatePrompt />

        {idleMode && (
          <div className="idle-screen" onClick={() => setIdleMode(false)}>
            <div className="idle-date">
              <span className="idle-weekday" data-color={idleDateTime.colorIndex}>{idleDateTime.weekday}</span>
              <span className="idle-day">{idleDateTime.day}</span>
            </div>
            <div className="idle-time-wrapper">
              <div className="idle-time" data-color={idleDateTime.colorIndex}>{idleDateTime.time}</div>
              <div className="idle-period">{idleDateTime.period}</div>
            </div>
            <div className="idle-logo">
              <Logo size={96} showText={false} />
            </div>
          </div>
        )}
      </div>
    </BrowserRouter>
  )
}

export default App
