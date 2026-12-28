<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useTheme } from '@/composables/useTheme.js'
import AppIcon from '@/components/AppIcon.vue'
import AuthBackdrop from '@/components/AuthBackdrop.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { theme, toggleTheme } = useTheme()

const mode = computed(() => (route.name === 'register' ? 'register' : 'login'))
const isRegister = computed(() => mode.value === 'register')

// Login fields
const loginEmail = ref('')
const loginPassword = ref('')
const showLoginPw = ref(false)
const showForgotInfo = ref(false)

// Register fields
const regName = ref('')
const regEmail = ref('')
const regPassword = ref('')
const showRegPw = ref(false)

const pwHasMinLen = computed(() => regPassword.value.length >= 8)
const pwHasLetter = computed(() => /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(regPassword.value))
const pwHasDigit = computed(() => /\d/.test(regPassword.value))

function switchMode(target) {
  if (mode.value === target) return
  auth.clearError()
  showForgotInfo.value = false
  router.replace({ name: target })
}

watch(mode, () => {
  auth.clearError()
  showForgotInfo.value = false
})

onMounted(() => {
  auth.clearError()
})

async function handleLogin() {
  auth.clearError()
  const trimmedEmail = loginEmail.value.trim()
  if (!trimmedEmail || !loginPassword.value) {
    auth.error = 'Lütfen e-posta adresinizi ve şifrenizi girin.'
    return
  }

  const ok = await auth.login(trimmedEmail, loginPassword.value)
  if (ok) {
    router.push(auth.needsOnboarding ? '/onboarding' : '/dashboard')
  }
}

async function handleRegister() {
  auth.clearError()
  const trimmedName = regName.value.trim()
  const trimmedEmail = regEmail.value.trim()

  if (trimmedName.length < 2) {
    auth.error = 'Lütfen adınızı ve soyadınızı en az 2 karakter olacak şekilde girin.'
    return
  }
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    auth.error = 'Lütfen geçerli bir e-posta adresi girin.'
    return
  }
  if (regPassword.value.length < 8) {
    auth.error = 'Şifreniz en az 8 karakter uzunluğunda olmalıdır.'
    return
  }
  if (!pwHasLetter.value || !pwHasDigit.value) {
    auth.error = 'Şifreniz en az bir harf ve bir rakam içermelidir.'
    return
  }

  const ok = await auth.register(trimmedEmail, regPassword.value, trimmedName)
  if (ok) {
    router.push('/onboarding')
  }
}
</script>

<template>
  <div class="page auth-stage">
    <AuthBackdrop />

    <header class="auth-topbar">
      <RouterLink to="/" class="brand">
        <div class="brand-mark">
          <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="36" height="36" rx="8" fill="#14241E" />
            <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="7.25" stroke="#D6C8AE" stroke-opacity="0.28" stroke-width="1.5" />
            <path d="M10 11.5 L18 26 L26 11.5" stroke="#D6C8AE" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M14.5 11.5 L18 18 L21.5 11.5" stroke="#F6F4EE" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
        <span class="brand-name">VocaBase</span>
      </RouterLink>

      <div class="topbar-right">
        <RouterLink to="/" class="back-home-link">
          <AppIcon name="arrow-left" :size="14" />
          <span>Ana Sayfa</span>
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
    </header>

    <main class="auth-center">
      <div class="auth-frame">
        <div class="auth-card">
          <!-- Sliding Segmented Tab Switcher -->
          <div class="auth-tabs" role="tablist" aria-label="Hesap İşlemleri">
            <span class="tab-glider" :class="{ right: isRegister }" aria-hidden="true"></span>
            <button
              type="button"
              role="tab"
              class="auth-tab"
              :class="{ active: !isRegister }"
              :aria-selected="!isRegister"
              @click="switchMode('login')"
            >
              Giriş Yap
            </button>
            <button
              type="button"
              role="tab"
              class="auth-tab"
              :class="{ active: isRegister }"
              :aria-selected="isRegister"
              @click="switchMode('register')"
            >
              Kayıt Ol
            </button>
          </div>

          <!-- Horizontal Sliding Form Track -->
          <div class="auth-slider-viewport">
            <div class="auth-slider-track" :class="{ 'show-register': isRegister }">
              <!-- PANEL 1: LOGIN -->
              <div class="auth-panel" :aria-hidden="isRegister" :inert="isRegister">
                <div class="auth-head">
                  <h1>Tekrar Hoş Geldiniz</h1>
                  <p class="auth-sub">Kelime defterinize ve YÖKDİL / YDS çalışma panelinize erişin.</p>
                </div>

                <form @submit.prevent="handleLogin" class="auth-form" novalidate>
                  <div class="form-group">
                    <label for="login-email">E-posta Adresi</label>
                    <input
                      id="login-email"
                      v-model="loginEmail"
                      type="email"
                      class="form-input compact-input"
                      placeholder="ornek@email.com"
                      autocomplete="email"
                      required
                    />
                  </div>

                  <div class="form-group">
                    <div class="pw-label-row">
                      <label for="login-password">Şifre</label>
                      <button type="button" class="forgot-link" @click="showForgotInfo = !showForgotInfo">
                        Şifremi unuttum
                      </button>
                    </div>
                    <div class="password-input-wrapper">
                      <input
                        id="login-password"
                        v-model="loginPassword"
                        :type="showLoginPw ? 'text' : 'password'"
                        class="form-input compact-input password-input"
                        placeholder="Şifrenizi girin"
                        autocomplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        class="password-toggle-btn"
                        @click="showLoginPw = !showLoginPw"
                        :aria-label="showLoginPw ? 'Şifreyi gizle' : 'Şifreyi göster'"
                      >
                        <AppIcon :name="showLoginPw ? 'eye-off' : 'eye'" :size="16" />
                      </button>
                    </div>
                  </div>

                  <p v-if="showForgotInfo" class="forgot-note" role="status">
                    Şifreler güvenliğiniz için tek yönlü şifrelenir. Giriş sonrası <strong>Profilim &rarr; Güvenlik</strong> sekmesinden şifrenizi değiştirebilirsiniz.
                  </p>

                  <p v-if="!isRegister && auth.error" class="error-msg" role="alert">{{ auth.error }}</p>

                  <button type="submit" class="btn btn-primary btn-full submit-btn" :disabled="auth.loading">
                    <span>{{ auth.loading ? 'Giriş yapılıyor...' : 'Giriş Yap' }}</span>
                    <AppIcon v-if="!auth.loading" name="arrow-right" :size="16" class="btn-arrow" />
                  </button>
                </form>

                <div class="auth-foot">
                  <span>Hesabınız yok mu?</span>
                  <button type="button" class="foot-switch-btn" @click="switchMode('register')">
                    Ücretsiz oluşturun
                  </button>
                </div>
              </div>

              <!-- PANEL 2: REGISTER -->
              <div class="auth-panel" :aria-hidden="!isRegister" :inert="!isRegister">
                <div class="auth-head">
                  <h1>Hesap Oluştur</h1>
                  <p class="auth-sub">Ücretsiz hesabınızı oluşturup YÖKDİL &amp; YDS defterinize başlayın.</p>
                </div>

                <form @submit.prevent="handleRegister" class="auth-form" novalidate>
                  <div class="form-group">
                    <label for="reg-name">Ad Soyad</label>
                    <input
                      id="reg-name"
                      v-model="regName"
                      type="text"
                      class="form-input compact-input"
                      placeholder="Adınız Soyadınız"
                      autocomplete="name"
                      required
                    />
                  </div>

                  <div class="form-group">
                    <label for="reg-email">E-posta Adresi</label>
                    <input
                      id="reg-email"
                      v-model="regEmail"
                      type="email"
                      class="form-input compact-input"
                      placeholder="ornek@email.com"
                      autocomplete="email"
                      required
                    />
                  </div>

                  <div class="form-group">
                    <label for="reg-password">Şifre</label>
                    <div class="password-input-wrapper">
                      <input
                        id="reg-password"
                        v-model="regPassword"
                        :type="showRegPw ? 'text' : 'password'"
                        class="form-input compact-input password-input"
                        placeholder="Şifrenizi belirleyin"
                        autocomplete="new-password"
                        minlength="8"
                        required
                      />
                      <button
                        type="button"
                        class="password-toggle-btn"
                        @click="showRegPw = !showRegPw"
                        :aria-label="showRegPw ? 'Şifreyi gizle' : 'Şifreyi göster'"
                      >
                        <AppIcon :name="showRegPw ? 'eye-off' : 'eye'" :size="16" />
                      </button>
                    </div>
                    <div class="pw-rules" aria-label="Şifre kuralları">
                      <span class="pw-rule" :class="{ ok: pwHasMinLen }">
                        <AppIcon name="check" :size="11" :stroke-width="2.6" />
                        <span>En az 8 karakter</span>
                      </span>
                      <span class="pw-rule" :class="{ ok: pwHasLetter }">
                        <AppIcon name="check" :size="11" :stroke-width="2.6" />
                        <span>En az 1 harf</span>
                      </span>
                      <span class="pw-rule" :class="{ ok: pwHasDigit }">
                        <AppIcon name="check" :size="11" :stroke-width="2.6" />
                        <span>En az 1 rakam</span>
                      </span>
                    </div>
                  </div>

                  <p v-if="isRegister && auth.error" class="error-msg" role="alert">{{ auth.error }}</p>

                  <button type="submit" class="btn btn-primary btn-full submit-btn" :disabled="auth.loading">
                    <span>{{ auth.loading ? 'Kayıt oluşturuluyor...' : 'Hesap Oluştur' }}</span>
                    <AppIcon v-if="!auth.loading" name="arrow-right" :size="16" class="btn-arrow" />
                  </button>
                </form>

                <div class="auth-foot">
                  <span>Zaten hesabınız var mı?</span>
                  <button type="button" class="foot-switch-btn" @click="switchMode('login')">
                    Giriş yapın
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.auth-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
}

.auth-topbar {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  padding: 0.9rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  color: var(--text-primary);
  text-decoration: none;
}

.brand-mark {
  width: 30px;
  height: 30px;
}

.brand-mark svg {
  width: 100%;
  height: 100%;
}

.brand-name {
  font-family: var(--font-display);
  font-size: 1.12rem;
  font-weight: 800;
  letter-spacing: -0.025em;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.back-home-link {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  font-size: 0.83rem;
  font-weight: 600;
  color: var(--text-secondary);
  padding: 0.38rem 0.72rem;
  border-radius: 8px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  transition: color 0.15s ease, border-color 0.15s ease;
}

.back-home-link:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.theme-icon-btn {
  width: 33px;
  height: 33px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.theme-icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.auth-center {
  position: relative;
  z-index: 2;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem 1rem 1.5rem;
}

/* Precision double-framed architectural card */
.auth-frame {
  width: 100%;
  max-width: 446px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
  box-shadow:
    0 24px 64px -16px rgba(0, 0, 0, 0.55),
    0 2px 8px rgba(0, 0, 0, 0.25);
}

[data-theme="light"] .auth-frame {
  background: rgba(255, 255, 255, 0.76);
  border-color: rgba(15, 23, 42, 0.09);
  box-shadow:
    0 24px 60px -16px rgba(15, 23, 42, 0.16),
    0 2px 6px rgba(15, 23, 42, 0.05);
}

.auth-card {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 1.55rem 1.8rem 1.45rem;
}

/* Sliding Segmented Control */
.auth-tabs {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  margin-bottom: 1.25rem;
}

.tab-glider {
  position: absolute;
  top: 4px;
  left: 4px;
  width: calc(50% - 4px);
  height: calc(100% - 8px);
  border-radius: 7px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
  transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.tab-glider.right {
  transform: translateX(100%);
}

.auth-tab {
  position: relative;
  z-index: 1;
  text-align: center;
  padding: 0.48rem 0.75rem;
  border-radius: 7px;
  background: transparent;
  font-family: var(--font-display);
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-secondary);
  transition: color 0.2s ease;
}

.auth-tab:hover {
  color: var(--text-primary);
}

.auth-tab.active {
  color: var(--text-primary);
}

/* Smooth Horizontal Sliding Panels */
.auth-slider-viewport {
  overflow: hidden;
  width: 100%;
  margin: 0 -2px;
  padding: 2px;
}

.auth-slider-track {
  display: flex;
  width: 200%;
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.auth-slider-track.show-register {
  transform: translateX(-50%);
}

.auth-panel {
  width: 50%;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  padding: 0 2px;
  transition: opacity 0.28s ease;
}

.auth-slider-track:not(.show-register) .auth-panel:last-child,
.auth-slider-track.show-register .auth-panel:first-child {
  opacity: 0.25;
}

.auth-head {
  margin-bottom: 1.1rem;
}

.auth-head h1 {
  font-size: 1.42rem;
  font-weight: 800;
  margin-bottom: 0.22rem;
}

.auth-sub {
  color: var(--text-secondary);
  font-size: 0.86rem;
  line-height: 1.5;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 0.82rem;
  margin-bottom: 1rem;
}

.compact-input {
  padding: 0.62rem 0.88rem;
  font-size: 0.915rem;
}

.pw-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.pw-rules {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-top: 0.15rem;
}

.pw-rule {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--text-muted);
  transition: color 0.15s ease;
}

.pw-rule.ok {
  color: var(--success);
  font-weight: 600;
}

.forgot-link {
  background: transparent;
  color: var(--text-muted);
  font-size: 0.76rem;
  font-weight: 600;
  padding: 0;
  transition: color 0.15s ease;
}

.forgot-link:hover {
  color: var(--text-primary);
}

.forgot-note {
  font-size: 0.8rem;
  line-height: 1.5;
  color: var(--text-secondary);
  padding: 0.65rem 0.82rem;
  border-radius: var(--radius-sm);
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
}

.password-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.password-input {
  width: 100%;
  padding-right: 2.65rem;
}

.password-toggle-btn {
  position: absolute;
  right: 0.55rem;
  background: transparent;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.3rem;
  border-radius: 6px;
}

.password-toggle-btn:hover {
  color: var(--text-primary);
}

.btn-full {
  width: 100%;
  padding: 0.74rem 1.25rem;
  margin-top: 0.25rem;
}

.submit-btn .btn-arrow {
  transition: transform 0.18s ease;
}

.submit-btn:hover:not(:disabled) .btn-arrow {
  transform: translateX(3px);
}

.auth-foot {
  margin-top: auto;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.foot-switch-btn {
  background: transparent;
  color: var(--text-primary);
  font-size: 0.84rem;
  font-weight: 700;
  padding: 0;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: var(--border-strong);
  transition: text-decoration-color 0.15s ease;
}

.foot-switch-btn:hover {
  text-decoration-color: var(--text-primary);
}

@media (max-width: 480px) {
  .auth-topbar {
    padding: 0.75rem 1rem;
  }

  .auth-card {
    padding: 1.35rem 1.2rem 1.25rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tab-glider,
  .auth-slider-track,
  .auth-panel {
    transition: none;
  }
}
</style>
