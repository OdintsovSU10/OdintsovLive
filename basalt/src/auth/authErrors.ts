// Тексты ошибок входа и 2FA: только по-русски, без технических деталей.
// Неизвестная ошибка всегда даёт общий текст, сырой error.message пользователю не показываем.

export type ErrorLike = { code?: string; status?: number; name?: string } | null | undefined

export const isNetworkError = (error: ErrorLike): boolean =>
  !!error && (error.name === 'AuthRetryableFetchError' || error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504)

const isRateLimit = (error: ErrorLike): boolean =>
  !!error && (error.status === 429 || (!!error.code && error.code.includes('rate_limit')))

export const loginErrorText = (error: ErrorLike): string => {
  if (isNetworkError(error)) return 'Нет связи с сервером. Проверьте интернет и повторите.'
  if (isRateLimit(error)) return 'Слишком много попыток. Подождите немного и повторите.'
  if (error?.code === 'invalid_credentials') return 'Неверный e-mail или пароль'
  if (error?.code === 'email_not_confirmed') return 'Вход недоступен. Обратитесь к администратору.'
  return 'Не удалось войти. Попробуйте ещё раз.'
}

export const codeErrorText = (error: ErrorLike): string => {
  if (isNetworkError(error)) return 'Нет связи с сервером. Проверьте интернет и повторите.'
  if (isRateLimit(error)) return 'Слишком много попыток. Подождите немного и повторите.'
  if (error?.code === 'mfa_verification_failed' || error?.code === 'mfa_challenge_expired') {
    return 'Неверный или устаревший код. Введите новый код из приложения.'
  }
  return 'Не удалось проверить код. Попробуйте ещё раз.'
}

export const enrollErrorText = (error: ErrorLike): string => {
  if (isNetworkError(error)) return 'Нет связи с сервером. Проверьте интернет и повторите.'
  if (isRateLimit(error)) return 'Слишком много попыток. Подождите немного и повторите.'
  return 'Не удалось подготовить подключение. Попробуйте ещё раз.'
}
