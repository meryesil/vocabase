<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import AppIcon from '@/components/AppIcon.vue'
import AuthShowcase from '@/components/AuthShowcase.vue'

const router = useRouter()
const auth = useAuthStore()

const displayName = ref('')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const theme = ref(localStorage.getItem('theme') || 'dark')

function toggleTheme() {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  localStorage.setItem('theme', next)
  document.documentElement.setAttribute('data-theme', next)
}

onMounted(() => {
  auth.clearError()
  document.documentElement.setAttribute('data-theme', theme.value)
})

async function handleRegister() {
  auth.clearError()
  const trimmedName = displayName.value.trim()
  const trimmedEmail = email.value.trim()

  if (trimmedName.length < 2) {
    auth.error = 'Lütfen adınızı ve soyadınızı en az 2 karakter olacak şekilde girin.'
    return
  }
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    auth.error = 'Lütfen geçerli bir e-posta adresi girin.'
    return
  }
  if (password.value.length < 6) {
    auth.error = 'Şifreniz en az 6 karakterden oluşmalıdır.'
    return
  }

  const ok = await auth.register(trimmedEmail, password.value, trimmedName)
  if (ok) {
    router.push('/onboarding')
  }
}
</script>

<template>
  <div class="page auth-split">
    <section class="auth-form-pane">
      <div class="pane-top">
        <RouterLink to="/" class="auth-logo">
          <div class="custom-logo">
            <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="36" height="36" rx="8" fill="#1E293B" />
              <path
                d="M10 11.5 L18 26 L26 11.5"
                stroke="#3B82F6"
                stroke-width="3.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M14.5 11.5 L18 18 L21.5 11.5"
                stroke="#F8FAFC"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
          <span class="logo-text">VocaBase</span>
        </RouterLink>

        <button
          type="button"
          class="theme-icon-btn"
          @click="toggleTheme"
          :title="theme === 'dark' ? 'Açık tema' : 'Koyu tema'"
          :aria-label="theme === 'dark' ? 'Açık tema' : 'Koyu tema'"
        >
          <AppIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="16" />
        </button>
      </div>

      <div class="auth-form-wrap">
        <div class="auth-form-inner">
          <div class="auth-head">
            <h1>Hesap Oluştur</h1>
            <p class="auth-sub">Ücretsiz hesabınızı oluşturup YÖKDİL &amp; YDS kelime defterinize başlayın.</p>
          </div>

          <form @submit.prevent="handleRegister" class="auth-form" novalidate>
            <div class="form-group">
              <label for="name">Ad Soyad</label>
              <input
                id="name"
                v-model="displayName"
                type="text"
                class="form-input"
                placeholder="Adınız Soyadınız"
                autocomplete="name"
                required
              />
            </div>

            <div class="form-group">
              <label for="email">E-posta Adresi</label>
              <input
                id="email"
                v-model="email"
                type="email"
                class="form-input"
                placeholder="ornek@email.com"
                autocomplete="email"
                required
              />
            </div>

            <div class="form-group">
              <label for="password">Şifre</label>
              <div class="password-input-wrapper">
                <input
                  id="password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  class="form-input password-input"
                  placeholder="En az 6 karakter"
                  autocomplete="new-password"
                  minlength="6"
                  required
                />
                <button
                  type="button"
                  class="password-toggle-btn"
                  @click="showPassword = !showPassword"
                  :aria-label="showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'"
                  :title="showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'"
                >
                  <AppIcon :name="showPassword ? 'eye-off' : 'eye'" :size="18" />
                </button>
              </div>
              <span class="password-hint">En az 6 karakter; harf ve rakam kombinasyonu önerilir.</span>
            </div>

            <p v-if="auth.error" class="error-msg" role="alert">{{ auth.error }}</p>

            <button type="submit" class="btn btn-primary btn-lg btn-full" :disabled="auth.loading">
              {{ auth.loading ? 'Kayıt oluşturuluyor...' : 'Kayıt Ol' }}
            </button>
          </form>

          <p class="auth-footer">
            Zaten hesabınız var mı?
            <RouterLink to="/login">Giriş yapın</RouterLink>
          </p>
        </div>
      </div>
    </section>

    <AuthShowcase mode="register" />
  </div>
</template>

<style scoped>
.auth-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  min-height: 100vh;
}

.auth-form-pane {
  display: flex;
  flex-direction: column;
  padding: 1.75rem 2.5rem 2.5rem;
  background: var(--bg-elevated);
}

.pane-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.auth-logo {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--text-primary);
  text-decoration: none;
}

.custom-logo {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.custom-logo svg {
  width: 100%;
  height: 100%;
}

.logo-text {
  font-weight: 800;
  font-size: 1.15rem;
  letter-spacing: -0.025em;
}

.theme-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.theme-icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.auth-form-wrap {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem 0;
}

.auth-form-inner {
  width: 100%;
  max-width: 380px;
}

.auth-head {
  margin-bottom: 1.75rem;
}

.auth-head h1 {
  font-size: 1.7rem;
  font-weight: 800;
  margin-bottom: 0.35rem;
}

.auth-sub {
  color: var(--text-secondary);
  font-size: 0.925rem;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.password-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.password-input {
  width: 100%;
  padding-right: 2.75rem;
}

.password-toggle-btn {
  position: absolute;
  right: 0.6rem;
  background: transparent;
  border: none;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0.35rem;
  border-radius: 6px;
}

.password-toggle-btn:hover {
  color: var(--text-primary);
  background: var(--accent-soft);
}

.password-hint {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.btn-full {
  width: 100%;
  margin-top: 0.35rem;
}

.auth-footer {
  margin-top: 1.6rem;
  font-size: 0.8875rem;
  color: var(--text-secondary);
}

.auth-footer a {
  font-weight: 600;
}

@media (max-width: 960px) {
  .auth-split {
    grid-template-columns: 1fr;
  }

  .auth-form-pane {
    padding: 1.25rem 1.25rem 2rem;
  }
}
</style>
