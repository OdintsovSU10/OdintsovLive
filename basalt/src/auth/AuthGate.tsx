import { useEffect, useState, type FC, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import { LoginForm } from './LoginForm'
import { isNetworkError, type ErrorLike } from './authErrors'
import { signOut } from './SignOutButton'
import { MfaVerify } from './MfaVerify'
import { MfaEnroll } from './MfaEnroll'
import { AuthCard } from './AuthCard'
import { SignOutButton } from './SignOutButton'
import './auth.css'

interface IAuthGateProps {
  children: (userId: string) => ReactNode
}

type Stage =
  | { kind: 'loading' }
  | { kind: 'login' }
  | { kind: 'verify'; factorId: string }
  | { kind: 'enroll' }
  | { kind: 'offline' }
  | { kind: 'app'; userId: string }

const OfflineScreen: FC<{ retry: () => void }> = ({ retry }) => (
  <AuthCard title="Нет связи" subtitle="Не удалось связаться с сервером. Проверьте интернет и повторите.">
    <button type="button" className="auth-primary" onClick={retry}>Повторить</button>
    <SignOutButton />
  </AuthCard>
)

const SESSION_LOST_NOTICE = 'Сессия истекла. Войдите снова.'

// Гейт: вход по паролю -> TOTP (aal2) -> приложение. Таймера выхода на клиенте нет:
// пока supabase-js держит сессию (refresh сохраняет aal2), код повторно не спрашиваем.
export const AuthGate: FC<IAuthGateProps> = ({ children }) => {
  // undefined — ещё не знаем, null — сессии нет
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [recheck, setRecheck] = useState(0)
  const [stage, setStage] = useState<Stage>({ kind: 'loading' })
  const [notice, setNotice] = useState('')

  // Колбэк только меняет состояние: вызовы supabase.auth.* внутри него блокируют внутреннюю очередь.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        setUserId(null)
        return
      }
      if (event === 'MFA_CHALLENGE_VERIFIED') {
        setRecheck(value => value + 1)
        return
      }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        setUserId(prev => (prev === session.user.id ? prev : session.user.id))
      }
    })

    // Страховка на случай, если INITIAL_SESSION не пришёл
    supabase.auth.getSession().then(
      ({ data: { session } }) => setUserId(prev => (prev === undefined ? session?.user.id ?? null : prev)),
      () => setUserId(prev => (prev === undefined ? null : prev)),
    )

    return () => data.subscription.unsubscribe()
  }, [])

  // Уровень доверия сессии: проверяем из эффекта, не из колбэка
  useEffect(() => {
    if (userId === undefined) return
    if (userId === null) {
      setStage({ kind: 'login' })
      return
    }

    let live = true
    setNotice('')
    setStage({ kind: 'loading' })

    const check = async () => {
      try {
        const { data: level, error: levelError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (levelError) throw levelError
        if (level.currentLevel === 'aal2') {
          if (live) setStage({ kind: 'app', userId })
          return
        }
        const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors()
        if (factorsError) throw factorsError
        const verified = factors.totp.find(factor => factor.status === 'verified')
        if (live) setStage(verified ? { kind: 'verify', factorId: verified.id } : { kind: 'enroll' })
      } catch (reason) {
        if (!live) return
        // Сеть недоступна: supabase-js сессию не удаляет, повторный вход не нужен — даём повторить проверку
        if (isNetworkError(reason as ErrorLike)) {
          setStage({ kind: 'offline' })
          return
        }
        // Сессию не удалось обновить или проверить (истекла на сервере): на форму входа
        setNotice(SESSION_LOST_NOTICE)
        setStage({ kind: 'login' })
        await signOut()
      }
    }
    void check()

    return () => { live = false }
  }, [userId, recheck])

  switch (stage.kind) {
    case 'loading':
      return <div className="auth-loading" role="status" aria-label="Загрузка" />
    case 'offline':
      return <OfflineScreen retry={() => setRecheck(value => value + 1)} />
    case 'login':
      return <LoginForm notice={notice} />
    case 'verify':
      return <MfaVerify key={stage.factorId} factorId={stage.factorId} />
    case 'enroll':
      return <MfaEnroll />
    case 'app':
      return <>{children(stage.userId)}</>
  }
}
