<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/AppIcon.vue'
import { getNextExam } from '@/utils/examSchedule.js'

const router = useRouter()
const theme = ref(localStorage.getItem('theme') || 'dark')

const nextYokdil = getNextExam('yokdil')
const nextYds = getNextExam('yds')

function daysUntil(targetMs) {
  return Math.max(0, Math.ceil((targetMs - Date.now()) / (1000 * 60 * 60 * 24)))
}

function toggleTheme() {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  localStorage.setItem('theme', next)
  document.documentElement.setAttribute('data-theme', next)
}

onMounted(() => {
  document.documentElement.setAttribute('data-theme', theme.value)
})

const features = [
  {
    icon: 'book-open',
    title: 'Kişisel Kelime Defteri',
    desc: 'Bilmediğiniz kelimeleri Türkçe anlamı, eş anlamlısı, örnek cümlesi ve kendi notlarınızla kategorilere ayırarak saklayın.',
  },
  {
    icon: 'package',
    title: 'Hazır YÖKDİL ve YDS Paketleri',
    desc: 'Fen, Sağlık ve Sosyal Bilimler alan kelimeleri ile akademik bağlaçlar ve temel fiilleri tek tıkla defterinize ekleyin.',
  },
  {
    icon: 'target',
    title: 'Hata Odaklı Tekrar Sistemi',
    desc: 'Çoktan seçmeli, bilgi kartı, eşleştirme ve yazım modlarıyla çalışın; yanlış yaptığınız kelimeler otomatik olarak daha sık karşınıza gelsin.',
  },
  {
    icon: 'calendar',
    title: 'Hedef Puan ve Sınav Takvimi',
    desc: 'Hedef puanınızı ve önceki sınav sonucunuzu kaydedin, bir sonraki YÖKDİL veya YDS oturumuna kalan süreyi ana ekrandan izleyin.',
  },
]
</script>

<template>
  <div class="page landing">
    <header class="top-bar">
      <div class="container top-bar-inner">
        <RouterLink to="/" class="brand">
          <div class="brand-mark">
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
          <span class="brand-name">VocaBase</span>
        </RouterLink>

        <div class="top-actions">
          <button
            type="button"
            class="theme-icon-btn"
            @click="toggleTheme"
            :title="theme === 'dark' ? 'Açık tema' : 'Koyu tema'"
            :aria-label="theme === 'dark' ? 'Açık tema' : 'Koyu tema'"
          >
            <AppIcon :name="theme === 'dark' ? 'sun' : 'moon'" :size="16" />
          </button>
          <RouterLink to="/login" class="btn btn-ghost btn-sm">Giriş Yap</RouterLink>
          <RouterLink to="/register" class="btn btn-primary btn-sm">Kayıt Ol</RouterLink>
        </div>
      </div>
    </header>

    <main>
      <section class="hero">
        <div class="container hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">YÖKDİL · YDS ÇALIŞMA PLATFORMU</p>
            <h1>Sınav kelimelerini kendi defterinde topla, eksiklerini kapat.</h1>
            <p class="hero-desc">
              Kendi kelime listelerini oluştur, hazır YÖKDİL ve YDS paketlerini defterine ekle. Yanlış yaptığın kelimeleri otomatik tekrarlarla kalıcı öğren.
            </p>

            <div class="hero-actions">
              <button type="button" class="btn btn-primary btn-lg" @click="router.push('/register')">
                <span>Ücretsiz Başla</span>
                <AppIcon name="arrow-right" :size="16" />
              </button>
              <button type="button" class="btn btn-ghost btn-lg" @click="router.push('/login')">
                Giriş Yap
              </button>
            </div>
          </div>

          <aside class="schedule-card glass-card" aria-label="Yaklaşan ÖSYM Sınav Tarihleri">
            <div class="schedule-head">
              <span class="schedule-title">Yaklaşan ÖSYM Oturumları</span>
              <AppIcon name="calendar" :size="16" class="schedule-ic" />
            </div>

            <div class="schedule-list">
              <div v-if="nextYokdil" class="schedule-row">
                <div>
                  <span class="exam-code">{{ nextYokdil.label }}</span>
                  <span class="exam-date">{{ nextYokdil.formattedDate }} · 10:15</span>
                </div>
                <span class="days-left">{{ daysUntil(nextYokdil.targetMs) }} gün</span>
              </div>

              <div v-if="nextYds" class="schedule-row">
                <div>
                  <span class="exam-code">{{ nextYds.label }}</span>
                  <span class="exam-date">{{ nextYds.formattedDate }} · 10:15</span>
                </div>
                <span class="days-left">{{ daysUntil(nextYds.targetMs) }} gün</span>
              </div>
            </div>

            <div class="schedule-foot">
              <span>80 soru · Her doğru 1,25 puan · Yanlış doğruyu götürmez</span>
            </div>
          </aside>
        </div>
      </section>

      <section class="features">
        <div class="container">
          <div class="section-heading">
            <h2>Neler Sunar?</h2>
            <p>Sınav hazırlığında ihtiyaç duyulan temel araçlar sade bir arayüzde.</p>
          </div>

          <div class="features-grid">
            <div v-for="f in features" :key="f.title" class="feature-card glass-card">
              <div class="feature-head">
                <AppIcon :name="f.icon" :size="18" class="feature-ic" />
                <h3>{{ f.title }}</h3>
              </div>
              <p>{{ f.desc }}</p>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer class="landing-footer">
      <div class="container footer-inner">
        <span>VocaBase · YÖKDİL ve YDS Kelime Çalışma Sistemi</span>
        <div class="footer-links">
          <RouterLink to="/login">Giriş Yap</RouterLink>
          <RouterLink to="/register">Kayıt Ol</RouterLink>
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.top-bar {
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
}

.top-bar-inner {
  height: 62px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  color: var(--text-primary);
  text-decoration: none;
}

.brand-mark {
  width: 32px;
  height: 32px;
}

.brand-mark svg {
  width: 100%;
  height: 100%;
}

.brand-name {
  font-size: 1.15rem;
  font-weight: 800;
  letter-spacing: -0.025em;
}

.top-actions {
  display: flex;
  align-items: center;
  gap: 0.55rem;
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

.hero {
  padding: 4.5rem 0 3.75rem;
  border-bottom: 1px solid var(--border);
}

.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(290px, 0.9fr);
  gap: 2.5rem;
  align-items: center;
}

.eyebrow {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent);
  margin-bottom: 0.9rem;
}

.hero-copy h1 {
  font-size: clamp(2rem, 4.2vw, 3rem);
  font-weight: 800;
  line-height: 1.16;
  color: var(--text-primary);
  margin-bottom: 1.1rem;
}

.hero-desc {
  font-size: 1.02rem;
  color: var(--text-secondary);
  max-width: 560px;
  line-height: 1.65;
  margin-bottom: 1.85rem;
}

.hero-actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.schedule-card {
  padding: 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.schedule-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--border);
}

.schedule-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--text-primary);
}

.schedule-ic {
  color: var(--text-muted);
}

.schedule-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.schedule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.8rem 0.95rem;
  border-radius: 8px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.exam-code {
  display: block;
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-primary);
}

.exam-date {
  display: block;
  font-size: 0.8rem;
  color: var(--text-secondary);
  margin-top: 0.1rem;
}

.days-left {
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.schedule-foot {
  font-size: 0.78rem;
  color: var(--text-muted);
  padding-top: 0.5rem;
  border-top: 1px solid var(--border);
}

.features {
  padding: 3.5rem 0 4.5rem;
}

.section-heading {
  margin-bottom: 1.75rem;
}

.section-heading h2 {
  font-size: 1.45rem;
  font-weight: 800;
  margin-bottom: 0.3rem;
}

.section-heading p {
  color: var(--text-secondary);
  font-size: 0.94rem;
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.feature-card {
  padding: 1.45rem;
}

.feature-head {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin-bottom: 0.55rem;
}

.feature-ic {
  color: var(--accent);
}

.feature-card h3 {
  font-size: 1.02rem;
  font-weight: 700;
}

.feature-card p {
  font-size: 0.8875rem;
  color: var(--text-secondary);
  line-height: 1.6;
}

.landing-footer {
  margin-top: auto;
  border-top: 1px solid var(--border);
  padding: 1.35rem 0;
  font-size: 0.825rem;
  color: var(--text-muted);
}

.footer-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.footer-links {
  display: flex;
  gap: 1.25rem;
}

.footer-links a {
  color: var(--text-secondary);
  font-weight: 500;
}

.footer-links a:hover {
  color: var(--text-primary);
}

@media (max-width: 860px) {
  .hero {
    padding: 3rem 0 2.75rem;
  }

  .hero-grid,
  .features-grid {
    grid-template-columns: 1fr;
  }
}
</style>
