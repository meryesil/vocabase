import { ref } from 'vue'

const STORAGE_KEY = 'theme'

function readInitialTheme() {
  if (typeof window === 'undefined') return 'dark'
  const saved = window.localStorage.getItem(STORAGE_KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'dark'
}

const theme = ref(readInitialTheme())

function applyThemeToDom(val) {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', val)
  }
}

applyThemeToDom(theme.value)

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
      theme.value = e.newValue
      applyThemeToDom(e.newValue)
    }
  })
}

export function useTheme() {
  function setTheme(newTheme) {
    const normalized = newTheme === 'light' ? 'light' : 'dark'
    theme.value = normalized
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, normalized)
    }
    applyThemeToDom(normalized)
  }

  function toggleTheme() {
    setTheme(theme.value === 'dark' ? 'light' : 'dark')
  }

  return {
    theme,
    setTheme,
    toggleTheme,
  }
}
