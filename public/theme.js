// Apply the theme before first paint. An explicit preference takes priority.
(() => {
  let theme = 'dark';
  try { theme = localStorage.getItem('theme') || theme; } catch {}
  const system = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const dark = theme === 'system' ? system.matches : theme !== 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#08090a' : '#f9f9f8');
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.classList.toggle('wa-dark', dark);
  };
  apply();
  system.addEventListener('change', apply);
})();
