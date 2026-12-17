import { createClient } from '@supabase/supabase-js'

// Ключ берём точечно: envDir указывает на корневой .env, целиком import.meta.env трогать нельзя.
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY

// В проде Supabase доступен на собственном origin (nginx проксирует /auth/v1, /rest/v1, /storage/v1),
// в dev эти пути проксирует vite.
export const supabase = createClient(window.location.origin, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'basalt-auth',
  },
})
