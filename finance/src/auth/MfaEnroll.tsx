import { useEffect, useRef, useState, type FC } from 'react'
import { Copy } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { AuthCard } from './AuthCard'
import { CodeForm } from './CodeForm'
import { SignOutButton } from './SignOutButton'
import { enrollErrorText, type ErrorLike } from './authErrors'

interface IEnrollData {
  factorId: string
  qrCode: string
  secret: string
}

// Сначала убираем свои неподтверждённые факторы, затем создаём новый TOTP
const startEnroll = async (): Promise<IEnrollData> => {
  const { data: list, error: listError } = await supabase.auth.mfa.listFactors()
  if (listError) throw listError
  // В all лежат и подтверждённые, и нет; в totp — только подтверждённые
  const stale = list.all.filter(factor => factor.factor_type === 'totp' && factor.status === 'unverified')
  for (const factor of stale) {
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
    if (unenrollError) throw unenrollError
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Kivaro', issuer: 'Kivaro' })
  if (error) throw error
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret }
}

export const MfaEnroll: FC = () => {
  const [enroll, setEnroll] = useState<IEnrollData | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [attempt, setAttempt] = useState(0)
  // Один запрос на попытку: StrictMode в dev запускает эффект дважды, второй enroll создал бы дубль фактора
  const inFlight = useRef<{ attempt: number; promise: Promise<IEnrollData> } | null>(null)

  useEffect(() => {
    let live = true
    if (inFlight.current?.attempt !== attempt) {
      inFlight.current = { attempt, promise: startEnroll() }
    }
    inFlight.current.promise.then(
      data => { if (live) setEnroll(data) },
      (reason: unknown) => { if (live) setError(enrollErrorText(reason as ErrorLike)) },
    )
    return () => { live = false }
  }, [attempt])

  const retry = () => {
    setError('')
    setEnroll(null)
    setAttempt(value => value + 1)
  }

  const copySecret = async () => {
    if (!enroll) return
    try {
      await navigator.clipboard.writeText(enroll.secret)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <AuthCard title="Подключите 2FA" subtitle="Для входа нужен код из приложения: Google Authenticator, Яндекс Ключ, 1Password и т. п.">
      {error && (
        <>
          <p className="auth-error" role="alert">{error}</p>
          <button type="button" className="auth-primary" onClick={retry}>Повторить</button>
        </>
      )}
      {!error && !enroll && <p className="auth-notice" role="status">Готовим код…</p>}
      {enroll && (
        <>
          <ol className="auth-steps">
            <li>Отсканируйте QR-код в приложении-аутентификаторе.</li>
            <li>Или введите ключ вручную, если сканировать нельзя.</li>
            <li>Введите 6 цифр из приложения.</li>
          </ol>
          <img className="auth-qr" src={enroll.qrCode} alt="QR-код для приложения-аутентификатора" width={200} height={200} />
          <div className="auth-secret">
            <code>{enroll.secret}</code>
            <button type="button" className="auth-secondary" onClick={() => void copySecret()}>
              <Copy size={18} strokeWidth={1.5} />
              <span>{copied ? 'Скопировано' : 'Скопировать'}</span>
            </button>
          </div>
          <CodeForm factorId={enroll.factorId} />
        </>
      )}
      <SignOutButton />
    </AuthCard>
  )
}
