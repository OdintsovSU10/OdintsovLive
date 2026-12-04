/** Чтение JSON из localStorage; undefined — ключа нет или он повреждён */
export const readJson = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : (JSON.parse(raw) as unknown)
  } catch {
    return undefined
  }
}

export const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // localStorage недоступен — данные просто не запоминаются
  }
}

export const removeKey = (key: string) => {
  try {
    localStorage.removeItem(key)
  } catch {
    // localStorage недоступен — удалять нечего
  }
}
