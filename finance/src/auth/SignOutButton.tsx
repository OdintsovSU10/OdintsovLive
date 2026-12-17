import type { FC } from 'react'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'

interface ISignOutButtonProps {
  className?: string
  showLabel?: boolean
}

// scope local: выходим только на этом устройстве, остальные сессии не трогаем
export const signOut = async () => {
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // Сеть не нужна: локальная сессия очищается в любом случае, SIGNED_OUT приходит через onAuthStateChange
  }
}

export const SignOutButton: FC<ISignOutButtonProps> = ({ className = 'auth-secondary', showLabel = true }) => (
  <button type="button" className={className} onClick={() => void signOut()} aria-label="Выйти">
    <LogOut size={18} strokeWidth={1.5} />
    {showLabel && <span>Выйти</span>}
  </button>
)
