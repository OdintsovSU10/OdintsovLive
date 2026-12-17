const detail = e => e && typeof e === 'object' && 'message' in e ? ` ${e.message}` : ''

export async function deleteReportFilesFirst(id, { check, entries, clear, finish }) {
  if (await check() !== id) throw new Error('Отчёт недоступен')
  const list = await entries()
  try {
    for (const entry of list) await clear(entry.id)
  } catch (e) {
    throw new Error(`Отчёт не удалён. Часть файлов могла быть удалена. Проверьте вложения и повторите.${detail(e)}`)
  }
  try {
    if (await finish() !== id) throw new Error('Нет подтверждения удаления')
  } catch (e) {
    throw new Error(`Файлы обработаны, удаление отчёта не подтверждено. Обновите список перед повтором.${detail(e)}`)
  }
}
