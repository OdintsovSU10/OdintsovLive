import type { FC } from 'react'
import { AuthCard } from './AuthCard'
import { CodeForm } from './CodeForm'
import { SignOutButton } from './SignOutButton'

interface IMfaVerifyProps {
  factorId: string
}

export const MfaVerify: FC<IMfaVerifyProps> = ({ factorId }) => (
  <AuthCard title="Код подтверждения" subtitle="Откройте приложение-аутентификатор и введите текущий код для Kivaro.">
    <CodeForm factorId={factorId} />
    <SignOutButton />
  </AuthCard>
)
