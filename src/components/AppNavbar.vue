<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()
const auth = useAuthStore()
const vocab = useVocabularyStore()

const theme = ref(localStorage.getItem('theme') || 'dark')

function setTheme(newTheme) {
  theme.value = newTheme
  localStorage.setItem('theme', newTheme)
  document.documentElement.setAttribute('data-theme', newTheme)
}

onMounted(async () => {
  document.documentElement.setAttribute('data-theme', theme.value)
  if (auth.isLoggedIn && !vocab.stats) {
    await vocab.fetchStats()
  }
})

function logout() {
  auth.logout()
  router.push('/')
}
</script>

<template>
  <div>
    <nav class="navbar">
      <div class="container navbar-inner">
        <RouterLink to="/dashboard" class="logo">
          <div class="logo-icon custom-logo">
            <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="36" height="36" rx="8" fill="#1E293B" />
              <path d="M10 11.5 L18 26 L26 11.5" stroke="#3B82F6" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M14.5 11.5 L18 18 L21.5 11.5" stroke="#F8FAFC" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <span class="logo-text">VocaBase</span>
        </RouterLink>

        <div class="nav-links">
          <RouterLink to="/dashboard" class="nav-link">
            <AppIcon name="home" :size="16" />
            <span>Genel Bakış</span>
          </RouterLink>
          <RouterLink to="/words" class="nav-link">
            <AppIcon name="book-open" :size="16" />
            <span>Kelime Defteri</span>
          </RouterLink>
          <RouterLink to="/quiz" class="nav-link quiz-link">
            <AppIcon name="target" :size="16" />
            <span>Çalışma &amp; Test</span>
          </RouterLink>
        </div>

        <div class="nav-user">
          <div class="theme-switch-inline" role="group" aria-label="Tema Değiştir">
            <button
              type="button"
              class="theme-opt-inline"
              :class="{ active: theme === 'light' }"
              @click="setTheme('light')"
              title="Açık Tema"
              aria-label="Açık Tema"
            >
              <AppIcon name="sun" :size="14" />
            </button>
            <button
              type="button"
              class="theme-opt-inline"
              :class="{ active: theme === 'dark' }"
              @click="setTheme('dark')"
              title="Koyu Tema"
              aria-label="Koyu Tema"
            >
              <AppIcon name="moon" :size="14" />
            </button>
          </div>
          <span class="user-name">{{ auth.user?.display_name }}</span>
          <button type="button" class="btn btn-ghost btn-sm logout-btn" @click="logout">
            <AppIcon name="logout" :size="14" />
            <span>Çıkış</span>
          </button>
        </div>
      </div>
    </nav>

    <div class="mobile-bottom-nav">
      <RouterLink to="/dashboard" class="mobile-nav-item">
        <AppIcon name="home" :size="20" />
        <span class="mob-label">Genel Bakış</span>
      </RouterLink>
      <RouterLink to="/words" class="mobile-nav-item">
        <AppIcon name="book-open" :size="20" />
        <span class="mob-label">Defterim</span>
      </RouterLink>
      <RouterLink to="/quiz" class="mobile-nav-item">
        <AppIcon name="target" :size="20" />
        <span class="mob-label">Çalışma</span>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.navbar {
  position: sticky;
  top: 0;
  z-index: 1000;
  background: rgba(11, 14, 20, 0.92);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border);
  transition: background-color 0.25s ease, border-color 0.25s ease;
}

[data-theme="light"] .navbar {
  background: rgba(255, 255, 255, 0.94);
  border-bottom: 1px solid var(--border);
}

.navbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 60px;
  gap: 1rem;
}

.logo {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--text-primary);
  text-decoration: none;
  flex-shrink: 0;
}

.custom-logo {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
}

.custom-logo svg {
  width: 100%;
  height: 100%;
}

.logo-text {
  font-size: 1.15rem;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.025em;
}

.nav-links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--text-secondary);
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 600;
  padding: 0.45rem 0.85rem;
  border-radius: 8px;
  transition: all 0.2s ease;
}

.nav-link:hover {
  color: var(--text-primary);
  background: var(--accent-soft);
}

.nav-link.router-link-active {
  color: var(--text-primary);
  background: var(--accent-soft);
}

.quiz-link {
  color: #a5b4fc;
}

[data-theme="light"] .quiz-link {
  color: #4f46e5;
}

.quiz-link:hover,
.quiz-link.router-link-active {
  background: var(--accent-soft);
  color: var(--accent);
}

.nav-user {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.9rem;
}

.theme-switch-inline {
  display: flex;
  align-items: center;
  gap: 2px;
  background: rgba(148, 163, 184, 0.08);
  border-radius: 999px;
  padding: 2px;
  border: 1px solid var(--border);
}

.theme-opt-inline {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: transparent;
  cursor: pointer;
  transition: all 0.2s ease;
  color: var(--text-secondary);
}

.theme-opt-inline:hover {
  color: var(--text-primary);
}

.theme-opt-inline.active {
  background: var(--accent);
  color: #ffffff;
}

.user-name {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mobile-bottom-nav {
  display: none;
}

@media (max-width: 768px) {
  .navbar-inner {
    padding: 0 0.85rem;
  }
  .nav-links,
  .user-name {
    display: none;
  }
  .nav-user {
    gap: 0.6rem;
  }
  .mobile-bottom-nav {
    display: flex;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: 64px;
    background: var(--bg-elevated);
    border-top: 1px solid var(--border);
    z-index: 1000;
    justify-content: space-around;
    align-items: center;
    padding: 0 0.5rem;
    box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.2);
  }
  .mobile-nav-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 0.72rem;
    font-weight: 600;
    padding: 0.35rem 0.75rem;
    border-radius: 10px;
    transition: all 0.2s;
    flex: 1;
  }
  .mobile-nav-item.router-link-active {
    color: var(--accent);
    background: var(--accent-soft);
  }
}
</style>
