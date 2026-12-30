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
            <AppIcon name="home" :size="14" />
            <span>Genel Bakış</span>
          </RouterLink>
          <RouterLink to="/words" class="nav-link">
            <AppIcon name="book-open" :size="14" />
            <span>Defterim</span>
          </RouterLink>
          <RouterLink to="/quiz" class="nav-link">
            <AppIcon name="target" :size="14" />
            <span>Testler</span>
          </RouterLink>
          <RouterLink to="/study-room" class="nav-link">
            <AppIcon name="headphones" :size="14" />
            <span>Çalışma Odası</span>
          </RouterLink>
          <RouterLink to="/notes" class="nav-link">
            <AppIcon name="file-text" :size="14" />
            <span>Notlarım</span>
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

          <RouterLink
            to="/profile"
            class="profile-pill"
            :title="auth.user?.display_name ? `${auth.user.display_name} — Profilim` : 'Profilim'"
          >
            <span class="nav-avatar">
              <img
                v-if="auth.user?.avatar_url"
                :src="auth.user.avatar_url"
                :alt="auth.user.display_name"
                class="nav-avatar-img"
              />
              <span v-else class="nav-avatar-initials">{{ userInitials }}</span>
            </span>
            <span class="user-name">Profilim</span>
          </RouterLink>

          <button type="button" class="nav-icon-btn logout-btn" title="Çıkış Yap" aria-label="Çıkış Yap" @click="logout">
            <AppIcon name="logout" :size="15" />
          </button>
        </div>
      </div>
    </nav>

    <div class="mobile-bottom-nav">
      <RouterLink to="/dashboard" class="mobile-nav-item">
        <AppIcon name="home" :size="18" />
        <span class="mob-label">Özet</span>
      </RouterLink>
      <RouterLink to="/words" class="mobile-nav-item">
        <AppIcon name="book-open" :size="18" />
        <span class="mob-label">Defter</span>
      </RouterLink>
      <RouterLink to="/quiz" class="mobile-nav-item">
        <AppIcon name="target" :size="18" />
        <span class="mob-label">Test</span>
      </RouterLink>
      <RouterLink to="/study-room" class="mobile-nav-item">
        <AppIcon name="headphones" :size="18" />
        <span class="mob-label">Etüt</span>
      </RouterLink>
      <RouterLink to="/notes" class="mobile-nav-item">
        <AppIcon name="file-text" :size="18" />
        <span class="mob-label">Notlar</span>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.navbar {
  position: sticky;
  top: 0;
  z-index: 1000;
  background: rgba(16, 26, 22, 0.94);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid rgba(214, 200, 174, 0.16);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.24);
  transition: background-color 0.25s ease, border-color 0.25s ease;
}

[data-theme="light"] .navbar {
  background: linear-gradient(180deg, rgba(22, 39, 32, 0.98) 0%, rgba(18, 32, 26, 0.97) 100%);
  border-bottom: 1px solid rgba(214, 200, 174, 0.24);
  box-shadow: 0 4px 20px rgba(16, 30, 24, 0.15);
}

.navbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 62px;
  gap: 0.9rem;
}

.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  color: #f6f4ee;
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
  font-size: 1.08rem;
  font-weight: 800;
  color: #f6f4ee;
  letter-spacing: -0.015em;
  white-space: nowrap;
}

.nav-rail {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(214, 200, 174, 0.15);
  flex-shrink: 0;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: rgba(235, 231, 221, 0.74);
  text-decoration: none;
  font-family: var(--font-display);
  font-size: 0.815rem;
  font-weight: 600;
  padding: 0.4rem 0.76rem;
  border-radius: 8px;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.nav-link:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.06);
}

.nav-link.router-link-active {
  color: #ffffff;
  background: rgba(246, 244, 238, 0.14);
  box-shadow:
    inset 0 0 0 1px rgba(214, 200, 174, 0.28),
    0 1px 3px rgba(0, 0, 0, 0.18);
}

.nav-user {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.45rem;
  flex-shrink: 0;
}

.nav-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid rgba(214, 200, 174, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(240, 236, 227, 0.84);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}

.nav-icon-btn:hover {
  color: #ffffff;
  border-color: rgba(214, 200, 174, 0.36);
  background: rgba(255, 255, 255, 0.12);
}

.logout-btn:hover {
  color: #fca5a5;
  border-color: rgba(248, 113, 113, 0.45);
  background: rgba(239, 68, 68, 0.14);
}

.profile-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.48rem;
  height: 34px;
  padding: 0 0.68rem 0 0.25rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 200, 174, 0.2);
  background: rgba(255, 255, 255, 0.07);
  color: #f6f4ee;
  text-decoration: none;
  flex-shrink: 0;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.profile-pill:hover,
.profile-pill.router-link-active {
  border-color: rgba(214, 200, 174, 0.45);
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}

.nav-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #d6c8ae;
  color: #14241e;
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
  font-weight: 800;
}

.user-name {
  font-size: 0.815rem;
  font-weight: 600;
  color: #f6f4ee;
  white-space: nowrap;
}

.mobile-bottom-nav {
  display: none;
}

@media (max-width: 1100px) {
  .user-name {
    display: none;
  }

  .profile-pill {
    padding: 0 0.25rem;
    width: 34px;
    justify-content: center;
  }
}

@media (max-width: 880px) {
  .navbar-inner {
    padding: 0 0.85rem;
    gap: 0.55rem;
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
    font-size: 0.67rem;
    font-weight: 600;
    padding: 0.35rem 0.25rem;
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
