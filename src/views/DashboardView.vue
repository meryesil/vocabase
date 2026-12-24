<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import {
  getExamLabel,
  getYokdilFieldLabel,
  getRecommendedPackId,
  getNextExam,
  normalizeExamGoal,
  normalizeYokdilField,
  scoreToRequiredCorrect,
  formatScore,
} from '@/utils/examSchedule.js'
import { SECTION_ICON_OPTIONS, resolveSectionIcon, cleanSectionName } from '@/utils/sectionIcons.js'

const router = useRouter()
const auth = useAuthStore()
const vocab = useVocabularyStore()

const showModal = ref(false)
const showStarterModal = ref(false)
const importingPackId = ref(null)
const creatingSection = ref(false)
const toast = ref({ message: '', type: 'success' })
let toastTimer = null

const newSection = ref({ name: '', description: '', icon: 'book', color: '#6366f1' })
const colors = ['#6366f1', '#4f46e5', '#0284c7', '#0d9488', '#059669', '#d97706', '#dc2626', '#7c3aed']

const userExamGoal = computed(() => normalizeExamGoal(auth.user?.exam_goal || auth.user?.examGoal))
const userExamField = computed(() => normalizeYokdilField(auth.user?.exam_field))
const userExamLabel = computed(() => getExamLabel(userExamGoal.value))
const userFieldLabel = computed(() => getYokdilFieldLabel(userExamField.value))
const recommendedPackId = computed(() => getRecommendedPackId(userExamGoal.value, userExamField.value))

const fullExamBadgeText = computed(() => {
  if (userExamGoal.value === 'yokdil' && userFieldLabel.value) {
    return `${userExamLabel.value} · ${userFieldLabel.value}`
  }
  return `${userExamLabel.value} Hedefi`
})

const sortedStarterPacks = computed(() => {
  const packs = vocab.starterPacks || []
  if (!recommendedPackId.value) return packs
  return packs.slice().sort((a, b) => {
    if (a.id === recommendedPackId.value) return -1
    if (b.id === recommendedPackId.value) return 1
    return 0
  })
})

const studyProfile = computed(() => {
  const u = auth.user
  if (!u) return null

  const target = u.target_score !== null && u.target_score !== undefined ? Number(u.target_score) : null
  const taken = Boolean(u.has_taken_exam)
  const prevType = u.prev_exam_type ? getExamLabel(u.prev_exam_type) : userExamLabel.value
  const prevScore = u.prev_exam_score !== null && u.prev_exam_score !== undefined ? Number(u.prev_exam_score) : null
  const prevCorrect =
    u.prev_exam_correct !== null && u.prev_exam_correct !== undefined ? Number(u.prev_exam_correct) : null
  const prevWrong = u.prev_exam_wrong !== null && u.prev_exam_wrong !== undefined ? Number(u.prev_exam_wrong) : null
  const prevBlank =
    prevCorrect !== null || prevWrong !== null ? Math.max(0, 80 - (prevCorrect || 0) - (prevWrong || 0)) : null

  if (target === null && !taken) return null

  const targetCorrect = target !== null ? scoreToRequiredCorrect(target) : null
  const effectivePrevScore = prevScore !== null ? prevScore : prevCorrect !== null ? prevCorrect * 1.25 : null
  const scoreGap = target !== null && effectivePrevScore !== null ? Math.max(0, target - effectivePrevScore) : null
  const extraCorrectNeeded = scoreGap !== null ? Math.ceil(scoreGap / 1.25) : null
  const progressPct =
    target && effectivePrevScore !== null ? Math.min(100, Math.max(0, Math.round((effectivePrevScore / target) * 100))) : null

  let advice = ''
  if (scoreGap !== null) {
    if (scoreGap === 0) {
      advice = 'Mevcut puanınız hedefinize ulaşmış durumda. Düzenli tekrarlarla kelime hakimiyetinizi koruyup üst banda çıkabilirsiniz.'
    } else if (userExamGoal.value === 'yokdil' && userFieldLabel.value) {
      advice = `Hedefinize ulaşmak için yaklaşık ${extraCorrectNeeded} ek doğru gerekiyor. ${userFieldLabel.value} alan kelimeleri ve akademik bağlaçlara öncelik vermeniz önerilir.`
    } else {
      advice = `Hedefinize ulaşmak için yaklaşık ${extraCorrectNeeded} ek doğru gerekiyor. Akademik fiiller, phrasal verb yapıları ve bağlaç tekrarlarına odaklanın.`
    }
  } else if (target !== null) {
    if (userExamGoal.value === 'yokdil' && userFieldLabel.value) {
      advice = `${formatScore(target)} puan hedefi için 80 soruda en az ${targetCorrect} doğru gerekir. ${userFieldLabel.value} paketiyle temel kelime havuzunuzu oluşturabilirsiniz.`
    } else {
      advice = `${formatScore(target)} puan hedefi için 80 soruda en az ${targetCorrect} doğru gerekir. Günlük düzenli kelime ve bağlaç tekrarlarıyla ilerleyin.`
    }
  }

  return {
    target,
    targetCorrect,
    taken,
    prevType,
    prevScore: effectivePrevScore,
    prevCorrect,
    prevWrong,
    prevBlank,
    scoreGap,
    extraCorrectNeeded,
    progressPct,
    advice,
  }
})

function showToast(message, type = 'success') {
  toast.value = { message, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = { message: '', type: 'success' }
  }, 4000)
}

const nowMs = ref(Date.now())
let countdownTimer = null

const nextExam = computed(() => getNextExam(userExamGoal.value, nowMs.value))

const countdown = computed(() => {
  if (!nextExam.value) return { days: 0, hours: 0, mins: 0, secs: 0 }
  const diff = Math.max(0, nextExam.value.targetMs - nowMs.value)
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    mins: Math.floor((diff / 1000 / 60) % 60),
    secs: Math.floor((diff / 1000) % 60),
  }
})

onUnmounted(() => {
  if (countdownTimer) clearInterval(countdownTimer)
  if (toastTimer) clearTimeout(toastTimer)
})

onMounted(async () => {
  countdownTimer = setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
  await Promise.all([
    vocab.fetchSections(),
    vocab.fetchStats(),
    vocab.fetchStarterPacks(),
  ])
})

async function createSection() {
  if (!newSection.value.name.trim() || creatingSection.value) return
  creatingSection.value = true
  try {
    const created = await vocab.createSection(newSection.value)
    showModal.value = false
    newSection.value = { name: '', description: '', icon: 'book', color: '#6366f1' }
    await vocab.fetchStats()
    showToast(`"${cleanSectionName(created.name)}" bölümü oluşturuldu.`)
  } catch (err) {
    showToast(err.message || 'Bölüm oluşturulamadı.', 'error')
  } finally {
    creatingSection.value = false
  }
}

async function handleImportPack(packId) {
  importingPackId.value = packId
  try {
    const sec = await vocab.importPack(packId)
    showStarterModal.value = false
    showToast(`"${cleanSectionName(sec.name)}" (${sec.word_count} kelime) defterinize eklendi.`)
  } catch (err) {
    showToast(err.message || 'Paket eklenirken bir hata oluştu.', 'error')
  } finally {
    importingPackId.value = null
  }
}

async function removeSection(id) {
  if (!confirm('Bu bölümü ve içindeki tüm kelimeleri silmek istediğinize emin misiniz?')) return
  try {
    await vocab.deleteSection(id)
    await vocab.fetchStats()
    showToast('Bölüm silindi.')
  } catch (err) {
    showToast(err.message || 'Bölüm silinemedi.', 'error')
  }
}
</script>

<template>
  <div class="page dashboard">
    <AppNavbar />

    <Transition name="fade">
      <div v-if="toast.message" class="toast-banner" :class="toast.type" role="status">
        <AppIcon :name="toast.type === 'error' ? 'alert' : 'check-circle'" :size="16" />
        <span>{{ toast.message }}</span>
        <button type="button" class="toast-close" aria-label="Bildirimi kapat" @click="toast.message = ''">
          <AppIcon name="x" :size="14" />
        </button>
      </div>
    </Transition>

    <div class="container dashboard-content">
      <header class="dash-header">
        <div>
          <h1>Merhaba, {{ auth.user?.display_name }}</h1>
          <p class="dash-sub">
            <RouterLink to="/onboarding" class="exam-badge clickable-badge" title="Sınav Profilini Düzenle">
              <AppIcon name="graduation" :size="14" />
              <span>{{ fullExamBadgeText }}</span>
              <span v-if="auth.user?.target_score" class="badge-divider">·</span>
              <span v-if="auth.user?.target_score">Hedef {{ formatScore(auth.user.target_score) }}</span>
              <AppIcon name="edit" :size="12" />
            </RouterLink>
            <span>Akademik kelime defteriniz ve ölçme çalışma paneliniz hazır.</span>
          </p>
        </div>
        <div class="header-actions">
          <button type="button" class="btn btn-primary" @click="router.push('/quiz')">
            <AppIcon name="target" :size="16" />
            <span>Çalışma Başlat</span>
          </button>
          <button type="button" class="btn btn-ghost" @click="router.push('/words')">
            <AppIcon name="book-open" :size="16" />
            <span>Tüm Defterim</span>
          </button>
          <button type="button" class="btn btn-ghost" @click="showModal = true">
            <AppIcon name="plus" :size="16" />
            <span>Yeni Bölüm</span>
          </button>
        </div>
      </header>

      <!-- Progress Summary & Next Exam Countdown -->
      <div v-if="vocab.stats" class="gamify-strip glass-card">
        <div
          class="strip-item strip-start clickable-strip"
          @click="router.push('/words?learned=1')"
          title="Öğrenilen kelimeleri görüntüle"
        >
          <div class="strip-icon icon-accent">
            <AppIcon name="check-circle" :size="20" />
          </div>
          <div class="strip-text">
            <span class="strip-val">
              {{ vocab.stats.learned || 0 }}
              <span class="val-sub">/ {{ vocab.stats.totalWords || 0 }}</span>
            </span>
            <span class="strip-lbl">Öğrenilen Kelime</span>
          </div>
        </div>

        <div class="strip-item strip-center countdown-item" v-if="nextExam">
          <div class="strip-icon icon-timer">
            <AppIcon name="clock" :size="20" />
          </div>
          <div class="strip-text">
            <div class="countdown-display">
              <div class="cd-box">
                <span class="cd-num">{{ countdown.days }}</span>
                <span class="cd-lbl">Gün</span>
              </div>
              <span class="cd-sep">:</span>
              <div class="cd-box">
                <span class="cd-num">{{ countdown.hours.toString().padStart(2, '0') }}</span>
                <span class="cd-lbl">Saat</span>
              </div>
              <span class="cd-sep">:</span>
              <div class="cd-box">
                <span class="cd-num">{{ countdown.mins.toString().padStart(2, '0') }}</span>
                <span class="cd-lbl">Dk</span>
              </div>
              <span class="cd-sep">:</span>
              <div class="cd-box">
                <span class="cd-num">{{ countdown.secs.toString().padStart(2, '0') }}</span>
                <span class="cd-lbl">Sn</span>
              </div>
            </div>
            <span class="strip-lbl countdown-sub">
              <strong>{{ nextExam.label }}</strong> · {{ nextExam.formattedDate }}
              <span v-if="nextExam.estimated">(Tahmini)</span>
            </span>
          </div>
        </div>

        <div class="strip-item strip-end">
          <div class="strip-icon icon-neutral">
            <AppIcon name="layers" :size="20" />
          </div>
          <div class="strip-text">
            <span class="strip-val">{{ vocab.stats.sectionCount || 0 }}</span>
            <span class="strip-lbl">Defter Bölümü</span>
          </div>
        </div>
      </div>

      <!-- Target Score & Exam Gap Analysis Panel -->
      <section v-if="studyProfile" class="profile-panel glass-card">
        <div class="profile-panel-head">
          <div class="profile-title-group">
            <AppIcon name="award" :size="18" class="panel-accent-icon" />
            <h3>Sınav Hedefi ve Seviye Analizi</h3>
          </div>
          <RouterLink to="/onboarding" class="btn btn-ghost btn-sm">
            <AppIcon name="edit" :size="13" />
            <span>Profili Düzenle</span>
          </RouterLink>
        </div>

        <div class="profile-metrics">
          <div v-if="studyProfile.target !== null" class="pm-box">
            <span class="pm-label">Hedef Puan</span>
            <span class="pm-value">
              {{ formatScore(studyProfile.target) }}
              <span class="pm-sub">/ 100</span>
            </span>
            <span class="pm-meta">En az {{ studyProfile.targetCorrect }} / 80 doğru gerekir</span>
          </div>

          <div v-if="studyProfile.taken && studyProfile.prevScore !== null" class="pm-box">
            <span class="pm-label">Son Sınav ({{ studyProfile.prevType }})</span>
            <span class="pm-value">{{ formatScore(studyProfile.prevScore) }}</span>
            <span v-if="studyProfile.prevCorrect !== null" class="pm-meta">
              {{ studyProfile.prevCorrect }} Doğru · {{ studyProfile.prevWrong ?? 0 }} Yanlış · {{ studyProfile.prevBlank ?? 0 }} Boş
            </span>
            <span v-else class="pm-meta">Önceki sınav sonucu kayıtlı</span>
          </div>

          <div v-else class="pm-box">
            <span class="pm-label">Sınav Deneyimi</span>
            <span class="pm-value pm-value-sm">İlk Sınav Hazırlığı</span>
            <span class="pm-meta">Temel ve alan odaklı ilerleme</span>
          </div>

          <div v-if="studyProfile.scoreGap !== null" class="pm-box">
            <span class="pm-label">Hedefe Kalan Fark</span>
            <span class="pm-value" :class="{ 'pm-achieved': studyProfile.scoreGap === 0 }">
              {{ studyProfile.scoreGap === 0 ? 'Hedefe Ulaşıldı' : `+${formatScore(studyProfile.scoreGap)} Puan` }}
            </span>
            <span class="pm-meta">
              {{
                studyProfile.scoreGap === 0
                  ? 'Üst puan bandı için pekiştirme'
                  : `Yaklaşık ${studyProfile.extraCorrectNeeded} ek doğru gerekli`
              }}
            </span>
          </div>

          <div v-else-if="userExamGoal === 'yokdil' && userFieldLabel" class="pm-box">
            <span class="pm-label">Seçili YÖKDİL Alanı</span>
            <span class="pm-value pm-value-sm">{{ userFieldLabel }}</span>
            <span class="pm-meta">Alan kelime paketleri önceliklendirilir</span>
          </div>
        </div>

        <div v-if="studyProfile.progressPct !== null" class="gap-progress-wrap">
          <div class="gap-progress-labels">
            <span>Mevcut: {{ formatScore(studyProfile.prevScore) }}</span>
            <span>Hedef: {{ formatScore(studyProfile.target) }} (%{{ studyProfile.progressPct }})</span>
          </div>
          <div class="gap-progress-track">
            <div class="gap-progress-fill" :style="{ width: `${studyProfile.progressPct}%` }"></div>
          </div>
        </div>

        <p v-if="studyProfile.advice" class="profile-advice">{{ studyProfile.advice }}</p>
      </section>

      <!-- Starter Packs Banner -->
      <div class="starter-banner glass-card">
        <div class="banner-left">
          <div class="banner-icon-wrap">
            <AppIcon name="package" :size="22" />
          </div>
          <div class="banner-info">
            <h3>
              Hazır {{ userExamLabel }}
              <span v-if="userExamGoal === 'yokdil' && userFieldLabel">({{ userFieldLabel }})</span>
              Kelime &amp; Bağlaç Paketleri
            </h3>
            <p>
              Sınavlarda sık çıkan akademik bağlaçları, fiilleri ve
              {{ userFieldLabel ? `${userFieldLabel} alan` : 'alan' }} kelimelerini tek tıkla defterinize aktarın.
            </p>
          </div>
        </div>
        <button type="button" class="btn btn-primary banner-btn" @click="showStarterModal = true">
          <AppIcon name="plus" :size="15" />
          <span>Paketleri İncele</span>
        </button>
      </div>

      <!-- Sections Grid -->
      <section class="sections-area">
        <div class="sections-header">
          <h2>Defter Bölümlerim</h2>
          <button type="button" class="btn btn-ghost btn-sm" @click="showModal = true">
            <AppIcon name="plus" :size="14" />
            <span>Bölüm Ekle</span>
          </button>
        </div>

        <div v-if="vocab.loading" class="loading">Yükleniyor...</div>

        <div v-else-if="vocab.sections.length === 0" class="empty-state glass-card">
          <div class="empty-icon-wrap">
            <AppIcon name="folder" :size="28" />
          </div>
          <h3>Henüz defter bölümünüz yok</h3>
          <p>Kendi kategorinizi oluşturun veya hazır YÖKDİL &amp; YDS paketlerinden birini defterinize ekleyin.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" @click="showModal = true">
              <AppIcon name="plus" :size="15" />
              <span>Yeni Bölüm Oluştur</span>
            </button>
            <button type="button" class="btn btn-ghost" @click="showStarterModal = true">
              <AppIcon name="package" :size="15" />
              <span>Hazır Paket Ekle</span>
            </button>
          </div>
        </div>

        <div v-else class="sections-grid">
          <div
            v-for="section in vocab.sections"
            :key="section.id"
            class="section-card glass-card"
            @click="router.push(`/section/${section.id}`)"
          >
            <div class="section-top">
              <div
                class="section-icon"
                :style="{ background: section.color + '1c', borderColor: section.color + '44', color: section.color }"
              >
                <AppIcon :name="resolveSectionIcon(section.icon)" :size="20" />
              </div>
              <button
                type="button"
                class="delete-btn"
                title="Bölümü Sil"
                aria-label="Bölümü Sil"
                @click.stop="removeSection(section.id)"
              >
                <AppIcon name="trash" :size="15" />
              </button>
            </div>
            <h3>{{ cleanSectionName(section.name) }}</h3>
            <p v-if="section.description" class="section-desc">{{ section.description }}</p>
            <div class="section-meta">
              <span class="word-count">{{ section.word_count || 0 }} kelime</span>
              <span class="go-link">
                <span>İncele</span>
                <AppIcon name="arrow-right" :size="14" />
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Create Section Modal -->
    <Teleport to="body">
      <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
        <div class="modal glass-card">
          <div class="modal-header-row">
            <h2>Yeni Bölüm Oluştur</h2>
            <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showModal = false">
              <AppIcon name="x" :size="18" />
            </button>
          </div>
          <form @submit.prevent="createSection" class="modal-form">
            <div class="form-group">
              <label for="sec-name">Bölüm Adı</label>
              <input
                id="sec-name"
                v-model="newSection.name"
                class="form-input"
                placeholder="Örn: YÖKDİL Bağlaçlar, YDS Akademik Fiiller"
                required
              />
            </div>
            <div class="form-group">
              <label for="sec-desc">Açıklama (Opsiyonel)</label>
              <input
                id="sec-desc"
                v-model="newSection.description"
                class="form-input"
                placeholder="Bu bölümün kapsamını kısaca belirtin"
              />
            </div>
            <div class="form-group">
              <label>İkon</label>
              <div class="picker-row">
                <button
                  v-for="ic in SECTION_ICON_OPTIONS"
                  :key="ic.id"
                  type="button"
                  class="picker-item"
                  :class="{ active: newSection.icon === ic.id }"
                  :title="ic.label"
                  @click="newSection.icon = ic.id"
                >
                  <AppIcon :name="ic.id" :size="18" />
                </button>
              </div>
            </div>
            <div class="form-group">
              <label>Vurgu Rengi</label>
              <div class="picker-row">
                <button
                  v-for="c in colors"
                  :key="c"
                  type="button"
                  class="color-item"
                  :class="{ active: newSection.color === c }"
                  :style="{ background: c }"
                  :aria-label="`Renk ${c}`"
                  @click="newSection.color = c"
                ></button>
              </div>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn-ghost" @click="showModal = false">İptal</button>
              <button type="submit" class="btn btn-primary" :disabled="creatingSection">
                {{ creatingSection ? 'Oluşturuluyor...' : 'Oluştur' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- Starter Packs Modal -->
    <Teleport to="body">
      <div v-if="showStarterModal" class="modal-overlay" @click.self="showStarterModal = false">
        <div class="modal starter-modal glass-card">
          <div class="modal-header-row">
            <h2>Hazır {{ userExamLabel }} Kelime Paketleri</h2>
            <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showStarterModal = false">
              <AppIcon name="x" :size="18" />
            </button>
          </div>
          <p class="modal-sub">
            Aşağıdaki YÖKDİL ve YDS odaklı kelime paketlerinden dilediğinizi tek tıkla defterinize yeni bir bölüm olarak ekleyebilirsiniz.
          </p>

          <div class="packs-list">
            <div
              v-for="pack in sortedStarterPacks"
              :key="pack.id"
              class="pack-card glass-card"
              :class="{ recommended: pack.id === recommendedPackId }"
            >
              <div class="pack-top">
                <div
                  class="pack-icon"
                  :style="{ background: pack.color + '1c', color: pack.color, borderColor: pack.color + '44' }"
                >
                  <AppIcon :name="resolveSectionIcon(pack.icon)" :size="20" />
                </div>
                <div class="pack-details">
                  <div class="pack-title-row">
                    <h4>{{ pack.name }}</h4>
                    <span v-if="pack.id === recommendedPackId" class="rec-pill">Alanınıza Önerilen</span>
                  </div>
                  <p>{{ pack.description }}</p>
                </div>
              </div>
              <div class="pack-actions">
                <span class="pack-badge">{{ pack.words.length }} kelime</span>
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  :disabled="importingPackId === pack.id"
                  @click="handleImportPack(pack.id)"
                >
                  <AppIcon v-if="importingPackId !== pack.id" name="plus" :size="14" />
                  <span>{{ importingPackId === pack.id ? 'Ekleniyor...' : 'Deftere Ekle' }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" @click="showStarterModal = false">Kapat</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.dashboard-content {
  padding: 2.25rem 1.5rem 5rem;
}

.toast-banner {
  position: fixed;
  top: 72px;
  right: 20px;
  z-index: 10050;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.8rem 1.1rem;
  border-radius: 10px;
  font-size: 0.875rem;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(16, 185, 129, 0.4);
  color: #a7f3d0;
  backdrop-filter: blur(16px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.3);
  max-width: min(440px, calc(100vw - 32px));
}

.toast-banner.error {
  background: rgba(239, 68, 68, 0.18);
  border-color: rgba(239, 68, 68, 0.45);
  color: #fecaca;
}

[data-theme="light"] .toast-banner {
  background: #ecfdf5;
  border-color: #10b981;
  color: #065f46;
}

[data-theme="light"] .toast-banner.error {
  background: #fef2f2;
  border-color: #ef4444;
  color: #991b1b;
}

.toast-close {
  background: transparent;
  color: inherit;
  opacity: 0.75;
  display: inline-flex;
  padding: 0.15rem;
  margin-left: auto;
}

.toast-close:hover {
  opacity: 1;
}

.dash-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.25rem;
  margin-bottom: 1.75rem;
  flex-wrap: wrap;
}

.dash-header h1 {
  font-size: 1.75rem;
  font-weight: 800;
}

.dash-sub {
  color: var(--text-secondary);
  margin-top: 0.45rem;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
  font-size: 0.925rem;
}

.exam-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.25rem 0.75rem;
  background: var(--accent-soft);
  border: 1px solid rgba(99, 102, 241, 0.35);
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--accent);
  text-decoration: none;
  transition: all 0.2s ease;
}

.badge-divider {
  opacity: 0.55;
}

.clickable-badge:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.header-actions {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.gamify-strip {
  display: grid;
  grid-template-columns: minmax(180px, 1fr) auto minmax(180px, 1fr);
  align-items: center;
  gap: 1.25rem;
  padding: 1.35rem 1.65rem;
  margin-bottom: 1.5rem;
}

.strip-item {
  display: flex;
  align-items: center;
  gap: 0.9rem;
}

.strip-start {
  justify-content: flex-start;
}

.strip-center {
  justify-content: center;
}

.strip-end {
  justify-content: flex-end;
}

.clickable-strip {
  cursor: pointer;
  padding: 0.4rem 0.65rem;
  margin: -0.4rem -0.65rem;
  border-radius: 12px;
  transition: background-color 0.2s ease;
}

.clickable-strip:hover {
  background: var(--accent-soft);
}

.strip-icon {
  width: 44px;
  height: 44px;
  border-radius: 11px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid var(--border);
}

.icon-accent {
  background: rgba(16, 185, 129, 0.12);
  border-color: rgba(16, 185, 129, 0.28);
  color: var(--success);
}

.icon-timer {
  background: var(--accent-soft);
  border-color: rgba(99, 102, 241, 0.3);
  color: var(--accent);
}

.icon-neutral {
  background: rgba(148, 163, 184, 0.1);
  border-color: var(--border);
  color: var(--text-secondary);
}

.strip-text {
  display: flex;
  flex-direction: column;
}

.strip-val {
  font-size: 1.3rem;
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.val-sub {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.strip-lbl {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.countdown-sub {
  margin-top: 0.25rem;
}

.countdown-sub strong {
  color: var(--text-primary);
}

.countdown-display {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.cd-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid var(--border);
  padding: 0.32rem 0.5rem;
  border-radius: 8px;
  min-width: 46px;
}

.cd-num {
  font-size: 1.15rem;
  font-weight: 800;
  color: var(--text-primary);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.cd-lbl {
  font-size: 0.62rem;
  color: var(--text-muted);
  font-weight: 700;
  text-transform: uppercase;
  margin-top: 3px;
  letter-spacing: 0.04em;
}

.cd-sep {
  font-weight: 700;
  color: var(--text-muted);
}

/* Study Profile & Gap Analysis Panel */
.profile-panel {
  padding: 1.4rem 1.65rem;
  margin-bottom: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.profile-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.profile-title-group {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.panel-accent-icon {
  color: var(--accent);
}

.profile-panel-head h3 {
  font-size: 1.02rem;
  font-weight: 700;
}

.profile-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.85rem;
}

.pm-box {
  padding: 0.95rem 1.1rem;
  border-radius: 10px;
  background: rgba(148, 163, 184, 0.06);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.pm-label {
  font-size: 0.76rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.pm-value {
  font-size: 1.35rem;
  font-weight: 800;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.pm-value-sm {
  font-size: 1.08rem;
}

.pm-sub {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-muted);
}

.pm-achieved {
  color: var(--success);
}

.pm-meta {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.gap-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.gap-progress-labels {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.gap-progress-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
}

.gap-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent), var(--success));
  border-radius: 999px;
  transition: width 0.4s ease;
}

.profile-advice {
  font-size: 0.86rem;
  color: var(--text-secondary);
  padding-top: 0.65rem;
  border-top: 1px solid var(--border);
  line-height: 1.55;
}

.starter-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
  padding: 1.4rem 1.65rem;
  margin-bottom: 2.25rem;
  flex-wrap: wrap;
}

.banner-left {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: 1;
  min-width: 260px;
}

.banner-icon-wrap {
  width: 44px;
  height: 44px;
  border-radius: 11px;
  background: var(--accent-soft);
  border: 1px solid rgba(99, 102, 241, 0.28);
  color: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.banner-info h3 {
  font-size: 1.05rem;
  font-weight: 700;
  margin-bottom: 0.25rem;
  color: var(--text-primary);
}

.banner-info p {
  color: var(--text-secondary);
  font-size: 0.875rem;
  max-width: 640px;
}

.banner-btn {
  white-space: nowrap;
}

.sections-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.2rem;
}

.sections-header h2 {
  font-size: 1.25rem;
  font-weight: 800;
}

.sections-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1.15rem;
}

.section-card {
  padding: 1.45rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.section-card:hover {
  transform: translateY(-2px);
}

.section-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 1rem;
}

.section-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 11px;
  border: 1px solid transparent;
}

.delete-btn {
  background: none;
  color: var(--text-muted);
  padding: 0.35rem;
  border-radius: 7px;
  opacity: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}

.section-card:hover .delete-btn,
.delete-btn:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .delete-btn {
    opacity: 0.7;
  }
}

.delete-btn:hover {
  background: rgba(239, 68, 68, 0.14);
  color: var(--error);
}

.section-card h3 {
  font-size: 1.05rem;
  font-weight: 700;
  margin-bottom: 0.3rem;
}

.section-desc {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-bottom: 1.1rem;
  line-height: 1.5;
}

.section-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid var(--border);
  padding-top: 0.8rem;
  margin-top: auto;
}

.word-count {
  font-size: 0.8rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.go-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--accent);
}

.empty-state {
  text-align: center;
  padding: 3.25rem 2rem;
}

.empty-icon-wrap {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  background: var(--accent-soft);
  color: var(--accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
}

.empty-state h3 {
  font-size: 1.2rem;
  margin-bottom: 0.45rem;
}

.empty-state p {
  color: var(--text-secondary);
  font-size: 0.925rem;
  margin-bottom: 1.5rem;
}

.empty-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: center;
  flex-wrap: wrap;
}

.loading {
  text-align: center;
  color: var(--text-secondary);
  padding: 3rem;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.modal {
  width: 100%;
  max-width: 480px;
  padding: 1.85rem;
  max-height: 90vh;
  overflow-y: auto;
}

.starter-modal {
  max-width: 700px;
}

.modal-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.modal h2 {
  font-size: 1.3rem;
  font-weight: 800;
}

.modal-close-btn {
  background: transparent;
  color: var(--text-muted);
  padding: 0.35rem;
  border-radius: 8px;
  display: inline-flex;
}

.modal-close-btn:hover {
  color: var(--text-primary);
  background: var(--accent-soft);
}

.modal-sub {
  color: var(--text-secondary);
  font-size: 0.8875rem;
  margin-bottom: 1.4rem;
  line-height: 1.55;
}

.packs-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-bottom: 1.4rem;
}

.pack-card {
  padding: 1.15rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.pack-card.recommended {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.pack-top {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  flex: 1;
  min-width: 240px;
}

.pack-icon {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  border: 1px solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pack-title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: 0.2rem;
}

.pack-details h4 {
  font-size: 0.975rem;
  font-weight: 700;
}

.rec-pill {
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: var(--accent);
  color: #ffffff;
}

.pack-details p {
  font-size: 0.825rem;
  color: var(--text-secondary);
  line-height: 1.45;
}

.pack-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.pack-badge {
  font-size: 0.78rem;
  color: var(--text-secondary);
  font-weight: 600;
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid var(--border);
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  margin-top: 0.75rem;
}

.picker-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.picker-item {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  transition: all 0.2s ease;
}

.picker-item:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.picker-item.active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}

.color-item {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 2px solid transparent;
  transition: transform 0.2s ease;
}

.color-item.active {
  border-color: var(--text-primary);
  transform: scale(1.12);
}

.modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  margin-top: 0.5rem;
}

@media (max-width: 900px) {
  .gamify-strip {
    grid-template-columns: 1fr;
    gap: 1.1rem;
    padding: 1.25rem;
  }

  .strip-start,
  .strip-center,
  .strip-end {
    justify-content: flex-start;
  }
}

@media (max-width: 768px) {
  .dashboard-content {
    padding: 1.5rem 1rem 5rem;
  }

  .dash-header {
    flex-direction: column;
    align-items: stretch;
  }

  .header-actions {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.55rem;
  }

  .header-actions .btn:first-child {
    grid-column: 1 / -1;
  }

  .header-actions .btn {
    width: 100%;
  }

  .banner-btn {
    width: 100%;
  }

  .sections-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 420px) {
  .cd-box {
    min-width: 40px;
    padding: 0.28rem 0.4rem;
  }

  .cd-num {
    font-size: 1rem;
  }
}
</style>
