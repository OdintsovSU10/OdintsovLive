import type { FC, ReactNode } from 'react'

interface IAuthCardProps {
  title: string
  subtitle?: string
  children: ReactNode
}

export const AuthCard: FC<IAuthCardProps> = ({ title, subtitle, children }) => (
  <main className="auth-page">
    <div className="auth-card">
      <p className="auth-brand">Basalt</p>
      <h1>{title}</h1>
      {subtitle && <p className="auth-subtitle">{subtitle}</p>}
      {children}
    </div>
  </main>
)
