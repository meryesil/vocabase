<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'

const router = useRouter()
const auth = useAuthStore()
const vocab = useVocabularyStore()

const theme = ref(localStorage.getItem('theme') || 'dark')

const examLabels = {
  yokdil: 'YÖKDİL',
  yds: 'YDS',
  ydt: 'YDT',
  toefl: 'TOEFL',
  ielts: 'IELTS',
  pte: 'PTE',
  kpss: 'KPSS',
  other: 'Genel Akademik'
}

const userExamGoal = computed(() => auth.user?.exam_goal || auth.user?.examGoal || 'other')

function toggleTheme() {
  const newTheme = theme.value === 'dark' ? 'light' : 'dark'
  setTheme(newTheme)
}

function setTheme(newTheme) {
  theme.value = newTheme
  localStorage.setItem('theme', newTheme)
  document.documentElement.setAttribute('data-theme', newTheme)
}

onMounted(async () => {
  document.documentElement.setAttribute('data-theme', theme.value)
  if (auth.isAuthenticated && !vocab.stats) {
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
              <rect width="36" height="36" rx="10" fill="url(#vb-pro-bg)"/>
              <path d="M9.5 11.5 C9.5 10.67 10.17 10 11 10 H15.2 C15.7 10 16.18 10.25 16.48 10.68 L18 12.8 L19.52 10.68 C19.82 10.25 20.3 10 20.8 10 H25 C25.83 10 26.5 11.5 C26.5 11.95 26.3 12.38 25.95 12.68 L19.45 25.18 C18.88 26.28 17.12 26.28 16.55 25.18 L10.05 12.68 C9.7 12.38 9.5 11.95 9.5 11.5 Z" fill="url(#vb-v-grad)"/>
              <path d="M18 14.5 L22.2 11.8 L18 20 L13.8 11.8 L18 14.5 Z" fill="#FFFFFF" fill-opacity="0.92"/>
              <path d="M18 7 L20.8 10 L18 13 L15.2 10 L18 7 Z" fill="url(#vb-diamond-grad)"/>
              <defs>
                <linearGradient id="vb-pro-bg" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
                  <stop stop-color="#0F172A"/>
                  <stop offset="0.5" stop-color="#1E1E2E"/>
                  <stop offset="1" stop-color="#311042"/>
                </linearGradient>
                <linearGradient id="vb-v-grad" x1="9" y1="10" x2="27" y2="26" gradientUnits="userSpaceOnUse">
                  <stop stop-color="#818CF8"/>
                  <stop offset="0.6" stop-color="#C084FC"/>
                  <stop offset="1" stop-color="#E879F9"/>
                </linearGradient>
                <linearGradient id="vb-diamond-grad" x1="15" y1="7" x2="21" y2="13" gradientUnits="userSpaceOnUse">
                  <stop stop-color="#38BDF8"/>
                  <stop offset="1" stop-color="#818CF8"/>
                </linearGradient>
              </defs>
            </svg>
          </div>
          <span class="logo-text">
            VocaBase
          </span>
        </RouterLink>

        <div class="nav-links">
          <RouterLink to="/dashboard" class="nav-link">Ana Sayfa</RouterLink>
          <RouterLink to="/words" class="nav-link">Defterim</RouterLink>
          <RouterLink to="/quiz" class="nav-link quiz-link">⚡ Quiz & Öğrenme</RouterLink>
        </div>

        <div class="nav-user">
          <div class="theme-switch-inline" title="Temayı Değiştir">
            <button
              class="theme-opt-inline"
              :class="{ active: theme === 'light' }"
              @click="setTheme('light')"
              title="Açık Tema"
            >
              ☀️
            </button>
            <button
              class="theme-opt-inline"
              :class="{ active: theme === 'dark' }"
              @click="setTheme('dark')"
              title="Koyu Tema"
            >
              🌙
            </button>
          </div>
          <span class="user-name">{{ auth.user?.display_name }}</span>
          <button class="btn btn-ghost btn-sm logout-btn" @click="logout">Çıkış</button>
        </div>
      </div>
    </nav>

    <!-- Mobile Bottom Navigation Bar (100% Solid Opacity so text never mixes) -->
    <div class="mobile-bottom-nav">
      <RouterLink to="/dashboard" class="mobile-nav-item">
        <span class="mob-icon">🏠</span>
        <span class="mob-label">Ana Sayfa</span>
      </RouterLink>
      <RouterLink to="/words" class="mobile-nav-item">
        <span class="mob-icon">📚</span>
        <span class="mob-label">Defterim</span>
      </RouterLink>
      <RouterLink to="/quiz" class="mobile-nav-item mob-quiz-item">
        <span class="mob-icon">⚡</span>
        <span class="mob-label">Öğrenme</span>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.navbar {
  position: sticky;
  top: 0;
  z-index: 10000;
  background: #13131f; /* Solid dark base by default */
  border-bottom: 1px solid var(--border);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.2);
  transition: background-color 0.3s ease, border-color 0.3s ease;
}

[data-theme="light"] .navbar {
  background: #ffffff !important;
  border-bottom: 1px solid #cbd5e1 !important;
  box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06) !important;
}

.navbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  gap: 0.75rem;
}

.logo {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-primary);
  text-decoration: none;
  font-weight: 800;
  font-size: 1.1rem;
  transition: transform 0.2s;
  flex-shrink: 0;
}

.logo:hover {
  transform: scale(1.02);
}

.custom-logo {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
}

.custom-logo svg {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 8px rgba(139, 92, 246, 0.3));
}

.logo-text {
  font-size: 1.35rem;
  font-weight: 900;
  color: var(--text-primary);
  letter-spacing: -0.02em;
}

.nav-links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
  flex: 2;
}

.nav-link {
  color: var(--text-secondary);
  text-decoration: none;
  font-size: 0.9375rem;
  font-weight: 600;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  transition: all 0.2s;
}

.nav-link:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.05);
}

.nav-link.router-link-active {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.08);
}

.quiz-link {
  color: #fbbf24;
}

.quiz-link:hover, .quiz-link.router-link-active {
  background: rgba(251, 191, 36, 0.15);
  color: #fcd34d;
}

.nav-user {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1.25rem;
  flex: 1;
}

.theme-switch-inline {
  display: flex;
  align-items: center;
  gap: 2px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 999px;
  padding: 2px;
  border: 1px solid var(--border);
}

[data-theme="light"] .theme-switch-inline {
  background: rgba(0, 0, 0, 0.04);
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
  font-size: 0.85rem;
  transition: all 0.25s ease;
  color: var(--text-secondary);
}

.theme-opt-inline:hover {
  background: rgba(255, 255, 255, 0.1);
}

[data-theme="light"] .theme-opt-inline:hover {
  background: rgba(0, 0, 0, 0.08);
}

.theme-opt-inline.active {
  background: var(--accent);
  color: white;
  box-shadow: 0 2px 8px rgba(99, 102, 241, 0.4);
}

.user-name {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
  white-space: nowrap;
}

.mobile-bottom-nav {
  display: none;
}

@media (max-width: 768px) {
  .navbar-inner {
    padding: 0 0.75rem;
    gap: 0.4rem;
  }
  .nav-links {
    display: none;
  }
  .user-name {
    display: none;
  }
  .nav-user {
    gap: 0.6rem;
  }
  .logo-text {
    font-size: 1.05rem;
    gap: 0.35rem;
  }
  
  /* 100% Solid Mobile Bottom Navigation Bar */
  .mobile-bottom-nav {
    display: flex;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: 66px;
    background: #13131f !important;
    border-top: 1px solid rgba(255, 255, 255, 0.15);
    z-index: 99999;
    justify-content: space-around;
    align-items: center;
    padding: 0 0.5rem;
    box-shadow: 0 -6px 25px rgba(0, 0, 0, 0.4);
    transition: background-color 0.3s ease, border-color 0.3s ease;
  }
  [data-theme="light"] .mobile-bottom-nav {
    background: #ffffff !important;
    border-top: 1px solid #cbd5e1 !important;
    box-shadow: 0 -4px 20px rgba(15, 23, 42, 0.1) !important;
  }
  .mobile-nav-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.15rem;
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 0.72rem;
    font-weight: 600;
    padding: 0.35rem 0.75rem;
    border-radius: 12px;
    transition: all 0.2s;
    flex: 1;
  }
  .mobile-nav-item.router-link-active {
    color: #c084fc;
    background: rgba(139, 92, 246, 0.15);
    border: 1px solid rgba(139, 92, 246, 0.3);
  }
  [data-theme="light"] .mobile-nav-item.router-link-active {
    color: #4f46e5;
    background: rgba(79, 70, 229, 0.12);
    border: 1px solid rgba(79, 70, 229, 0.3);
  }
  .mob-icon {
    font-size: 1.25rem;
  }
}

@media (max-width: 480px) {
  .logo-text {
    font-size: 0.95rem;
  }
  .logout-btn {
    padding: 0.3rem 0.6rem;
    font-size: 0.75rem;
  }
}
</style>
