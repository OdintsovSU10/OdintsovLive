import { useState, type FC, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { ClearableInput } from '../components/ui/ClearableInput'
import { AuthCard } from './AuthCard'
import { loginErrorText } from './authErrors'

interface ILoginFormProps {
  notice?: string
}

// Успешный вход обрабатывает AuthGate через onAuthStateChange
export const LoginForm: FC<ILoginFormProps> = ({ notice = '' }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (signInError) setError(loginErrorText(signInError))
    } catch {
      setError(loginErrorText(null))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Вход" subtitle="Basalt: подотчёт и оплаты">
      <form className="auth-form" onSubmit={submit}>
        <label>
          E-mail
          <ClearableInput
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onClear={() => setEmail('')}
            clearLabel="Очистить e-mail"
            required
            disabled={busy}
          />
        </label>
        <label>
          Пароль
          <ClearableInput
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            onClear={() => setPassword('')}
            clearLabel="Очистить пароль"
            required
            disabled={busy}
          />
        </label>
        {notice && !error && <p className="auth-notice" role="status">{notice}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="auth-primary" disabled={busy || !email || !password}>
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </AuthCard>
  )
}
