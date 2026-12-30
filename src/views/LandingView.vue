<script setup>
import { useRouter } from 'vue-router'
import { useTheme } from '@/composables/useTheme.js'
import AppIcon from '@/components/AppIcon.vue'
import { getNextExam } from '@/utils/examSchedule.js'

const ribbonWords = [
  { en: 'nevertheless', tr: 'buna rağmen' },
  { en: 'corroborate', tr: 'doğrulamak' },
  { en: 'mitigate', tr: 'hafifletmek' },
  { en: 'discrepancy', tr: 'tutarsızlık' },
  { en: 'substantiate', tr: 'kanıtlamak' },
  { en: 'prevalent', tr: 'yaygın' },
  { en: 'feasible', tr: 'uygulanabilir' },
  { en: 'notwithstanding', tr: '-e karşın' },
  { en: 'fluctuate', tr: 'dalgalanmak' },
  { en: 'resilient', tr: 'dirençli' },
  { en: 'ubiquitous', tr: 'her yerde bulunan' },
  { en: 'repercussion', tr: 'yankı, sonuç' },
]

const router = useRouter()
const { theme, toggleTheme } = useTheme()

const nextYokdil = getNextExam('yokdil')
const nextYds = getNextExam('yds')

function daysUntil(targetMs) {
  return Math.max(0, Math.ceil((targetMs - Date.now()) / (1000 * 60 * 60 * 24)))
}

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
              <rect width="36" height="36" rx="8" fill="#14241E" />
              <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="7.25" stroke="#D6C8AE" stroke-opacity="0.28" stroke-width="1.5" />
              <path
                d="M10 11.5 L18 26 L26 11.5"
                stroke="#D6C8AE"
                stroke-width="3.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M14.5 11.5 L18 18 L21.5 11.5"
                stroke="#F6F4EE"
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
        <div class="hero-grid-bg" aria-hidden="true"></div>
        <div class="container hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">
              <span class="eyebrow-dot"></span>
              <span>YÖKDİL · YDS ÇALIŞMA PLATFORMU</span>
            </p>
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

          <aside class="schedule-frame" aria-label="Yaklaşan ÖSYM Sınav Tarihleri">
            <div class="schedule-card">
              <div class="schedule-head">
                <span class="schedule-kicker">YAKLAŞAN ÖSYM OTURUMLARI</span>
                <AppIcon name="calendar" :size="15" class="schedule-ic" />
              </div>

              <div class="schedule-list">
                <div v-if="nextYokdil" class="schedule-row">
                  <div class="sr-left">
                    <span class="exam-code">{{ nextYokdil.label }}</span>
                    <span class="exam-date">{{ nextYokdil.formattedDate }} · 10:15</span>
                  </div>
                  <div class="days-box">
                    <span class="days-num">{{ daysUntil(nextYokdil.targetMs) }}</span>
                    <span class="days-lbl">GÜN</span>
                  </div>
                </div>

                <div v-if="nextYds" class="schedule-row">
                  <div class="sr-left">
                    <span class="exam-code">{{ nextYds.label }}</span>
                    <span class="exam-date">{{ nextYds.formattedDate }} · 10:15</span>
                  </div>
                  <div class="days-box">
                    <span class="days-num">{{ daysUntil(nextYds.targetMs) }}</span>
                    <span class="days-lbl">GÜN</span>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      <!-- Calm Editorial Academic Lexicon Strip -->
      <div class="lexicon-ribbon" aria-hidden="true">
        <div class="lr-track">
          <div v-for="copy in 2" :key="copy" class="lr-group">
            <span v-for="w in ribbonWords" :key="`${copy}-${w.en}`" class="lr-item">
              <span class="lr-en">{{ w.en }}</span>
              <span class="lr-tr">{{ w.tr }}</span>
              <span class="lr-sep">·</span>
            </span>
          </div>
        </div>
      </div>

      <section class="features">
        <div class="container">
          <div class="section-heading">
            <span class="section-kicker">PLATFORM ÖZELLİKLERİ</span>
            <h2>Neler Sunar?</h2>
            <p>Sınav hazırlığında ihtiyaç duyulan temel araçlar sade bir arayüzde.</p>
          </div>

          <div class="features-grid">
            <div v-for="f in features" :key="f.title" class="feature-card glass-card">
              <div class="feature-icon-tile">
                <AppIcon :name="f.icon" :size="18" />
              </div>
              <h3>{{ f.title }}</h3>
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
  position: sticky;
  top: 0;
  z-index: 100;
  border-bottom: 1px solid var(--border);
  background: rgba(12, 12, 14, 0.88);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

[data-theme="light"] .top-bar {
  background: rgba(255, 255, 255, 0.9);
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
  width: 31px;
  height: 31px;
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

.top-actions {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.theme-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.theme-icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.hero {
  position: relative;
  z-index: 1;
  padding: 4.75rem 0 4rem;
  border-bottom: 1px solid var(--border);
  overflow: hidden;
}

.hero-grid-bg {
  position: absolute;
  inset: 0;
  background-image:
    radial-gradient(ellipse 46% 58% at 78% 42%, rgba(22, 41, 34, 0.08), transparent 72%),
    linear-gradient(to right, var(--border) 1px, transparent 1px),
    linear-gradient(to bottom, var(--border) 1px, transparent 1px);
  background-size: 100% 100%, 56px 56px, 56px 56px;
  opacity: 0.55;
  mask-image: radial-gradient(ellipse 80% 85% at 50% 40%, #000 15%, transparent 82%);
  -webkit-mask-image: radial-gradient(ellipse 80% 85% at 50% 40%, #000 15%, transparent 82%);
  pointer-events: none;
}

[data-theme="dark"] .hero-grid-bg {
  background-image:
    radial-gradient(ellipse 46% 58% at 78% 42%, rgba(214, 200, 174, 0.06), transparent 72%),
    linear-gradient(to right, var(--border) 1px, transparent 1px),
    linear-gradient(to bottom, var(--border) 1px, transparent 1px);
}

/* Dedicated Calm Editorial Lexicon Ribbon */
.lexicon-ribbon {
  position: relative;
  z-index: 1;
  overflow: hidden;
  border-bottom: 1px solid var(--border);
  background: var(--bg-elevated);
  padding: 0.85rem 0;
  mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent);
  -webkit-mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent);
}

.lr-track {
  display: flex;
  width: max-content;
  animation: ribbon-scroll 65s linear infinite;
}

.lr-group {
  display: flex;
  align-items: center;
}

.lr-item {
  display: inline-flex;
  align-items: baseline;
  gap: 0.45rem;
  padding-right: 1.5rem;
  white-space: nowrap;
}

.lr-en {
  font-family: var(--font-serif);
  font-size: 1.02rem;
  font-weight: 500;
  color: var(--text-primary);
}

.lr-tr {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  color: var(--text-muted);
}

.lr-sep {
  color: var(--border-strong);
  margin-left: 0.9rem;
}

@keyframes ribbon-scroll {
  0% {
    transform: translateX(0);
  }
  100% {
    transform: translateX(-50%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .lr-track {
    animation: none;
  }
}

.hero-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(320px, 0.95fr);
  gap: 2.75rem;
  align-items: center;
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  font-weight: 600;
  letter-spacing: 0.09em;
  color: var(--text-secondary);
  margin-bottom: 1rem;
}

.eyebrow-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-primary);
}

.hero-copy h1 {
  font-size: clamp(2.05rem, 4.2vw, 3.05rem);
  font-weight: 800;
  line-height: 1.14;
  color: var(--text-primary);
  margin-bottom: 1.15rem;
  letter-spacing: -0.03em;
}

.hero-desc {
  font-size: 1.02rem;
  color: var(--text-secondary);
  max-width: 550px;
  line-height: 1.65;
  margin-bottom: 1.95rem;
}

.hero-actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}

/* Crisp Porcelain + Deep Pine Header ÖSYM Schedule Card */
.schedule-frame {
  position: relative;
  z-index: 1;
  padding: 5px;
  border-radius: 18px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: var(--card-shadow);
}

.schedule-card {
  border-radius: 13px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.schedule-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.95rem 1.25rem;
  background: linear-gradient(155deg, #1a3128 0%, #13241d 100%);
  border-bottom: 1px solid rgba(214, 200, 174, 0.2);
}

.schedule-kicker {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  color: #f4f1ea;
}

.schedule-ic {
  color: #d6c8ae;
}

.schedule-list {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1.15rem 1.25rem 1.25rem;
}

.schedule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.9rem 1rem;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.exam-code {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: 0.01em;
}

.exam-date {
  display: block;
  font-size: 0.79rem;
  color: var(--text-secondary);
  margin-top: 0.16rem;
}

.days-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 64px;
  padding: 0.44rem 0.68rem;
  border-radius: 8px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  flex-shrink: 0;
}

.days-num {
  font-family: var(--font-mono);
  font-size: 1.14rem;
  font-weight: 700;
  line-height: 1;
  color: #162922;
  font-variant-numeric: tabular-nums;
}

[data-theme="dark"] .days-num {
  color: #f4f1ea;
}

.days-lbl {
  font-family: var(--font-mono);
  font-size: 0.58rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-top: 0.22rem;
}

.features {
  position: relative;
  z-index: 1;
  padding: 3.75rem 0 4.75rem;
}

.section-heading {
  margin-bottom: 1.85rem;
}

.section-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.09em;
  color: var(--text-muted);
  margin-bottom: 0.4rem;
}

.section-heading h2 {
  font-size: 1.5rem;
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
  gap: 1.1rem;
}

.feature-card {
  padding: 1.55rem;
  display: flex;
  flex-direction: column;
}

.feature-card:hover {
  transform: translateY(-2px);
}

.feature-icon-tile {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
}

.feature-card h3 {
  font-size: 1.03rem;
  font-weight: 700;
  margin-bottom: 0.4rem;
}

.feature-card p {
  font-size: 0.8875rem;
  color: var(--text-secondary);
  line-height: 1.62;
}

.landing-footer {
  margin-top: auto;
  border-top: 1px solid var(--border);
  padding: 1.45rem 0;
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
  font-weight: 600;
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
    gap: 1.75rem;
  }
}

@media (max-width: 520px) {
  .hero-actions {
    flex-direction: column;
  }

  .hero-actions .btn {
    width: 100%;
  }
}
</style>
