import { useEffect, useRef, useState, type FC } from 'react'
import { supabase } from '../lib/supabase'
import { ClearableInput } from '../components/ui/ClearableInput'
import { codeErrorText } from './authErrors'

interface ICodeFormProps {
  factorId: string
}

const CODE_LENGTH = 6

// Поле кода из приложения-аутентификатора. Успех подхватывает AuthGate по событию MFA_CHALLENGE_VERIFIED.
export const CodeForm: FC<ICodeFormProps> = ({ factorId }) => {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const submit = async (value: string) => {
    if (submitting.current || value.length !== CODE_LENGTH) return
    submitting.current = true
    setBusy(true)
    setError('')
    let failed = false
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: value })
      if (verifyError) {
        failed = true
        setError(codeErrorText(verifyError))
      }
    } catch {
      failed = true
      setError(codeErrorText(null))
    } finally {
      submitting.current = false
      setBusy(false)
      if (failed) {
        setCode('')
        // Поле было disabled на время запроса — фокус возвращаем после снятия блокировки
        window.setTimeout(() => inputRef.current?.focus(), 0)
      }
    }
  }

  const change = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(next)
    if (next.length === CODE_LENGTH) void submit(next)
  }

  return (
    <form
      className="auth-form"
      onSubmit={event => {
        event.preventDefault()
        void submit(code)
      }}
    >
      <label>
        Код из приложения (6 цифр)
        <ClearableInput
          ref={inputRef}
          type="text"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH}
          value={code}
          onChange={e => change(e.target.value)}
          onClear={() => setCode('')}
          clearLabel="Очистить код"
          className="auth-code"
          disabled={busy}
        />
      </label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="auth-primary" disabled={busy || code.length !== CODE_LENGTH}>
        {busy ? 'Проверяем…' : 'Подтвердить'}
      </button>
    </form>
  )
}
