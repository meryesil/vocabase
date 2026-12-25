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
const { theme, toggleTheme } = useTheme()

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
              <rect width="36" height="36" rx="8" fill="#14241E" />
              <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="7.25" stroke="#D6C8AE" stroke-opacity="0.28" stroke-width="1.5" />
              <path d="M10 11.5 L18 26 L26 11.5" stroke="#D6C8AE" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M14.5 11.5 L18 18 L21.5 11.5" stroke="#F6F4EE" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <span class="logo-text">VocaBase</span>
        </RouterLink>

        <div class="nav-rail" role="navigation" aria-label="Ana Menü">
          <RouterLink to="/dashboard" class="nav-link">
            <AppIcon name="home" :size="15" />
            <span>Genel Bakış</span>
          </RouterLink>
          <RouterLink to="/words" class="nav-link">
            <AppIcon name="book-open" :size="15" />
            <span>Defterim</span>
          </RouterLink>
          <RouterLink to="/quiz" class="nav-link">
            <AppIcon name="target" :size="15" />
            <span>Testler</span>
          </RouterLink>
          <RouterLink to="/study-room" class="nav-link">
            <AppIcon name="headphones" :size="15" />
            <span>Çalışma Odası</span>
          </RouterLink>
        </div>

        <div class="nav-user">
          <button
            type="button"
            class="nav-icon-btn"
            @click="toggleTheme"
            :title="theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'"
            :aria-label="theme === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'"
          >
            <AppIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="15" />
          </button>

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

          <button type="button" class="nav-icon-btn logout-btn" title="Çıkış Yap" aria-label="Çıkış Yap" @click="logout">
            <AppIcon name="logout" :size="15" />
          </button>
        </div>
      </div>
    </nav>

    <div class="mobile-bottom-nav">
      <RouterLink to="/dashboard" class="mobile-nav-item">
        <AppIcon name="home" :size="19" />
        <span class="mob-label">Özet</span>
      </RouterLink>
      <RouterLink to="/words" class="mobile-nav-item">
        <AppIcon name="book-open" :size="19" />
        <span class="mob-label">Defter</span>
      </RouterLink>
      <RouterLink to="/quiz" class="mobile-nav-item">
        <AppIcon name="target" :size="19" />
        <span class="mob-label">Testler</span>
      </RouterLink>
      <RouterLink to="/study-room" class="mobile-nav-item">
        <AppIcon name="headphones" :size="19" />
        <span class="mob-label">Etüt</span>
      </RouterLink>
      <RouterLink to="/profile" class="mobile-nav-item">
        <AppIcon name="user" :size="19" />
        <span class="mob-label">Profil</span>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.navbar {
  position: sticky;
  top: 0;
  z-index: 1000;
  background: rgba(12, 12, 14, 0.88);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid var(--border);
  transition: background-color 0.25s ease, border-color 0.25s ease;
}

[data-theme="light"] .navbar {
  background: rgba(255, 255, 255, 0.88);
  border-bottom: 1px solid var(--border);
}

.navbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 62px;
  gap: 1.25rem;
}

.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.58rem;
  color: var(--text-primary);
  text-decoration: none;
  flex-shrink: 0;
}

.custom-logo {
  width: 30px;
  height: 30px;
  flex-shrink: 0;
}

.custom-logo svg {
  width: 100%;
  height: 100%;
}

.logo-text {
  font-family: var(--font-display);
  font-size: 1.1rem;
  font-weight: 800;
  color: var(--text-primary);
  letter-spacing: -0.025em;
  white-space: nowrap;
}

/* Precision Centered Navigation Rail */
.nav-rail {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 11px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 0.44rem;
  color: var(--text-secondary);
  text-decoration: none;
  font-family: var(--font-display);
  font-size: 0.835rem;
  font-weight: 600;
  padding: 0.42rem 0.88rem;
  border-radius: 8px;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.nav-link:hover {
  color: var(--text-primary);
}

.nav-link.router-link-active {
  color: var(--text-primary);
  background: var(--bg-elevated);
  box-shadow:
    inset 0 0 0 1px var(--border),
    0 1px 3px rgba(15, 23, 42, 0.12);
}

.nav-user {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  flex-shrink: 0;
}

.nav-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}

.nav-icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--bg-elevated);
}

.logout-btn:hover {
  color: var(--error);
  border-color: rgba(220, 38, 38, 0.4);
}

.profile-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 34px;
  padding: 0 0.72rem 0 0.25rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-primary);
  text-decoration: none;
  flex-shrink: 0;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.profile-pill:hover {
  border-color: var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text-primary);
}

.profile-pill.router-link-active {
  border-color: var(--text-primary);
  background: var(--bg-elevated);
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
  font-size: 0.825rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  max-width: 132px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mobile-bottom-nav {
  display: none;
}

@media (max-width: 1020px) {
  .user-name {
    display: none;
  }

  .profile-pill {
    padding: 0 0.25rem;
    width: 34px;
    justify-content: center;
  }
}

@media (max-width: 820px) {
  .navbar-inner {
    padding: 0 0.85rem;
    gap: 0.6rem;
  }

  .nav-rail {
    display: none;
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
    padding: 0 0.25rem;
    box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.16);
  }

  .mobile-nav-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.18rem;
    color: var(--text-muted);
    text-decoration: none;
    font-size: 0.68rem;
    font-weight: 600;
    padding: 0.35rem 0.3rem;
    border-radius: 9px;
    transition: all 0.15s;
    flex: 1;
    white-space: nowrap;
  }

  .mobile-nav-item.router-link-active {
    color: var(--text-primary);
    background: var(--bg-primary);
  }
}
</style>
