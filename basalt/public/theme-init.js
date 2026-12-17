// Тема до отрисовки: подключается обычным <script src> в <head> (CSP без inline-скриптов).
(function () {
  var theme
  try { theme = localStorage.getItem('basalt-theme') } catch (e) { theme = null }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  document.documentElement.setAttribute('data-theme', theme)
  var color = theme === 'dark' ? '#0F0F0F' : '#F8F6F3'
  var metas = document.querySelectorAll('meta[name="theme-color"]')
  for (var i = 0; i < metas.length; i++) {
    metas[i].removeAttribute('media')
    metas[i].setAttribute('content', color)
  }
})()
