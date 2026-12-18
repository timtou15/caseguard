// Apply the saved theme before first paint to avoid a light/dark flash.
// Loaded as a classic (blocking) script so it runs before the stylesheet paints.
try {
  const prefs = JSON.parse(localStorage.getItem('caseguard:v1'))?.prefs ?? {};
  const dark = prefs.theme ? prefs.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}
