<script setup>
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import { useTheme } from '@/composables/useTheme.js'
import AppIcon from '@/components/AppIcon.vue'

const router = useRouter()
const auth = useAuthStore()
const vocab = useVocabularyStore()
const { theme, setTheme } = useTheme()

const userInitials = computed(() => {
  const name = (auth.user?.display_name || 'VB').trim()
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
})

onMounted(async () => {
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
              <rect width="36" height="36" rx="8" fill="#0F172A" />
              <path d="M10 11.5 L18 26 L26 11.5" stroke="#60A5FA" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M14.5 11.5 L18 18 L21.5 11.5" stroke="#F8FAFC" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <span class="logo-text">VocaBase</span>
        </RouterLink>

        <div class="nav-links">
          <RouterLink to="/dashboard" class="nav-link">
            <AppIcon name="home" :size="15" />
            <span>Genel Bakış</span>
          </RouterLink>
          <RouterLink to="/words" class="nav-link">
            <AppIcon name="book-open" :size="15" />
            <span>Kelime Defteri</span>
          </RouterLink>
          <RouterLink to="/quiz" class="nav-link">
            <AppIcon name="target" :size="15" />
            <span>Çalışma &amp; Test</span>
          </RouterLink>
          <RouterLink to="/profile" class="nav-link">
            <AppIcon name="user" :size="15" />
            <span>Profilim</span>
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

          <RouterLink to="/profile" class="profile-pill" title="Profilim">
            <span class="nav-avatar">
              <img
                v-if="auth.user?.avatar_url"
                :src="auth.user.avatar_url"
                :alt="auth.user.display_name"
                class="nav-avatar-img"
              />
              <span v-else class="nav-avatar-initials">{{ userInitials }}</span>
            </span>
            <span class="user-name">{{ auth.user?.display_name }}</span>
          </RouterLink>

          <button type="button" class="icon-logout-btn" title="Çıkış Yap" aria-label="Çıkış Yap" @click="logout">
            <AppIcon name="logout" :size="15" />
          </button>
        </div>
      </div>
    </nav>

    <div class="mobile-bottom-nav">
      <RouterLink to="/dashboard" class="mobile-nav-item">
        <AppIcon name="home" :size="19" />
        <span class="mob-label">Genel Bakış</span>
      </RouterLink>
      <RouterLink to="/words" class="mobile-nav-item">
        <AppIcon name="book-open" :size="19" />
        <span class="mob-label">Defterim</span>
      </RouterLink>
      <RouterLink to="/quiz" class="mobile-nav-item">
        <AppIcon name="target" :size="19" />
        <span class="mob-label">Çalışma</span>
      </RouterLink>
      <RouterLink to="/profile" class="mobile-nav-item">
        <AppIcon name="user" :size="19" />
        <span class="mob-label">Profilim</span>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.navbar {
  position: sticky;
  top: 0;
  z-index: 1000;
  background: rgba(9, 11, 16, 0.88);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border-bottom: 1px solid var(--border);
  transition: background-color 0.25s ease, border-color 0.25s ease;
}

[data-theme="light"] .navbar {
  background: rgba(255, 255, 255, 0.9);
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
  width: 31px;
  height: 31px;
  flex-shrink: 0;
}

.custom-logo svg {
  width: 100%;
  height: 100%;
}

.logo-text {
  font-family: var(--font-display);
  font-size: 1.12rem;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.025em;
}

.nav-links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--text-secondary);
  text-decoration: none;
  font-size: 0.855rem;
  font-weight: 600;
  padding: 0.44rem 0.82rem;
  border-radius: 8px;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.nav-link:hover {
  color: var(--text-primary);
  background: var(--bg-card);
}

.nav-link.router-link-active {
  color: var(--text-primary);
  background: var(--bg-card);
  box-shadow: inset 0 0 0 1px var(--border);
}

.nav-user {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.65rem;
}

.theme-switch-inline {
  display: flex;
  align-items: center;
  gap: 2px;
  background: var(--bg-primary);
  border-radius: 9px;
  padding: 2px;
  border: 1px solid var(--border);
}

.theme-opt-inline {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 27px;
  border-radius: 6px;
  border: none;
  background: transparent;
  cursor: pointer;
  transition: all 0.15s ease;
  color: var(--text-muted);
}

.theme-opt-inline:hover {
  color: var(--text-primary);
}

.theme-opt-inline.active {
  background: var(--bg-elevated);
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.16);
}

.profile-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.52rem;
  padding: 0.24rem 0.72rem 0.24rem 0.28rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-primary);
  text-decoration: none;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.profile-pill:hover,
.profile-pill.router-link-active {
  border-color: var(--border-strong);
  background: var(--bg-card-hover);
  color: var(--text-primary);
}

.nav-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(155deg, #1e293b 0%, #0b1120 100%);
  color: #ffffff;
  flex-shrink: 0;
}

.nav-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.nav-avatar-initials {
  font-family: var(--font-display);
  font-size: 0.68rem;
  font-weight: 700;
}

.user-name {
  font-size: 0.83rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  max-width: 135px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.icon-logout-btn {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.icon-logout-btn:hover {
  color: var(--error);
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.08);
}

.mobile-bottom-nav {
  display: none;
}

@media (max-width: 820px) {
  .navbar-inner {
    padding: 0 0.85rem;
  }
  .nav-links,
  .user-name {
    display: none;
  }
  .profile-pill {
    padding: 0.22rem;
  }
  .nav-user {
    gap: 0.5rem;
  }
  .mobile-bottom-nav {
    display: flex;
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: 62px;
    background: var(--bg-elevated);
    border-top: 1px solid var(--border);
    z-index: 1000;
    justify-content: space-around;
    align-items: center;
    padding: 0 0.35rem;
    box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.18);
  }
  .mobile-nav-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.2rem;
    color: var(--text-muted);
    text-decoration: none;
    font-size: 0.7rem;
    font-weight: 600;
    padding: 0.35rem 0.5rem;
    border-radius: 9px;
    transition: all 0.15s;
    flex: 1;
  }
  .mobile-nav-item.router-link-active {
    color: var(--text-primary);
    background: var(--bg-primary);
  }
}
</style>
