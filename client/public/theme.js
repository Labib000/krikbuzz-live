// Runs before the page is drawn, so a saved light theme never flashes dark first.
// It is a separate file because our security headers don't allow inline scripts.
try {
  if (localStorage.getItem('krikbuzz-theme') === 'light') document.documentElement.classList.remove('dark')
} catch {
  // Storage can be blocked in private windows. The default dark theme stays.
}
