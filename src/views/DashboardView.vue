<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import { confirmDialog } from '@/composables/useConfirm.js'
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
import {
  SECTION_ICON_OPTIONS,
  resolveSectionIcon,
  resolveSectionColor,
  cleanSectionName,
} from '@/utils/sectionIcons.js'

const router = useRouter()
const auth = useAuthStore()
const vocab = useVocabularyStore()

const showModal = ref(false)
const editingSectionId = ref(null)
const showStarterModal = ref(false)
const starterCategory = ref('all')
const starterSearch = ref('')
const previewPackId = ref(null)
const previewWordSearch = ref('')
const importingPackId = ref(null)
const creatingSection = ref(false)
const toast = ref({ message: '', type: 'success' })
let toastTimer = null

const newSection = ref({ name: '', description: '', icon: 'book', color: '#2c4a3e' })
const colors = ['#2c4a3e', '#475569', '#6b5b47', '#3d5467', '#3f3f46', '#5d4d66', '#4a5d47', '#734945']

const userExamGoal = computed(() => normalizeExamGoal(auth.user?.exam_goal || auth.user?.examGoal))
const userExamField = computed(() => normalizeYokdilField(auth.user?.exam_field))
const userExamLabel = computed(() => getExamLabel(userExamGoal.value))
const userFieldLabel = computed(() => getYokdilFieldLabel(userExamField.value))
const recommendedPackId = computed(() => getRecommendedPackId(userExamGoal.value, userExamField.value))

const todayDateLabel = computed(() =>
  new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
  }).format(new Date())
)

const learnedPercent = computed(() => {
  const total = vocab.stats?.totalWords || 0
  const learned = vocab.stats?.learned || 0
  if (!total) return 0
  return Math.min(100, Math.round((learned / total) * 100))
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

const totalStarterWords = computed(() =>
  (vocab.starterPacks || []).reduce((acc, p) => acc + (p.words?.length || 0), 0)
)

const existingSectionNames = computed(
  () => new Set((vocab.sections || []).map((s) => cleanSectionName(s.name).toLowerCase()))
)

const filteredStarterPacks = computed(() => {
  let list = sortedStarterPacks.value
  if (starterCategory.value !== 'all') {
    list = list.filter((p) => (p.category || 'core') === starterCategory.value)
  }
  const q = starterSearch.value.trim().toLowerCase()
  if (q) {
    list = list.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.badge || '').toLowerCase().includes(q) ||
        (p.words || []).some(
          (w) =>
            (w.english || '').toLowerCase().includes(q) ||
            (w.turkish || '').toLowerCase().includes(q)
        )
    )
  }
  return list
})

const activePreviewPack = computed(
  () => (vocab.starterPacks || []).find((p) => p.id === previewPackId.value) || null
)

const filteredPreviewWords = computed(() => {
  const words = activePreviewPack.value?.words || []
  const q = previewWordSearch.value.trim().toLowerCase()
  if (!q) return words
  return words.filter(
    (w) =>
      (w.english || '').toLowerCase().includes(q) ||
      (w.turkish || '').toLowerCase().includes(q) ||
      (w.synonyms || '').toLowerCase().includes(q) ||
      (w.word_type || '').toLowerCase().includes(q)
  )
})

function openStarterArchive() {
  starterCategory.value = 'all'
  starterSearch.value = ''
  previewPackId.value = null
  previewWordSearch.value = ''
  showStarterModal.value = true
}

function closeStarterArchive() {
  showStarterModal.value = false
  previewPackId.value = null
  previewWordSearch.value = ''
}

function openPackPreview(packId) {
  previewPackId.value = packId
  previewWordSearch.value = ''
}

function isPackAlreadyImported(pack) {
  return existingSectionNames.value.has(cleanSectionName(pack?.name || '').toLowerCase())
}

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

function openCreateSectionModal() {
  editingSectionId.value = null
  newSection.value = { name: '', description: '', icon: 'book', color: '#2c4a3e' }
  showModal.value = true
}

function openEditSectionModal(section) {
  editingSectionId.value = section.id
  newSection.value = {
    name: cleanSectionName(section.name),
    description: section.description || '',
    icon: resolveSectionIcon(section.icon),
    color: resolveSectionColor(section.color),
  }
  showModal.value = true
}

async function saveSection() {
  if (!newSection.value.name.trim() || creatingSection.value) return
  creatingSection.value = true
  try {
    if (editingSectionId.value) {
      const updated = await vocab.updateSection(editingSectionId.value, newSection.value)
      showModal.value = false
      editingSectionId.value = null
      showToast(`"${cleanSectionName(updated.name)}" bölümü güncellendi.`)
    } else {
      const created = await vocab.createSection(newSection.value)
      showModal.value = false
      await vocab.fetchStats()
      showToast(`"${cleanSectionName(created.name)}" bölümü oluşturuldu.`)
    }
    newSection.value = { name: '', description: '', icon: 'book', color: '#2c4a3e' }
  } catch (err) {
    showToast(err.message || 'Bölüm kaydedilemedi.', 'error')
  } finally {
    creatingSection.value = false
  }
}

async function handleImportPack(packId) {
  importingPackId.value = packId
  try {
    const sec = await vocab.importPack(packId)
    closeStarterArchive()
    showToast(`"${cleanSectionName(sec.name)}" (${sec.word_count} kelime) defterinize eklendi.`)
  } catch (err) {
    showToast(err.message || 'Paket eklenirken bir hata oluştu.', 'error')
  } finally {
    importingPackId.value = null
  }
}

async function removeSection(id) {
  const target = (vocab.sections || []).find((s) => Number(s.id) === Number(id))
  const ok = await confirmDialog({
    title: 'Defter Bölümünü Sil',
    message: target
      ? `"${cleanSectionName(target.name)}" bölümünü ve içindeki tüm kelimeleri kalıcı olarak silmek istediğinize emin misiniz?`
      : 'Bu bölümü ve içindeki tüm kelimeleri silmek istediğinize emin misiniz?',
    confirmText: 'Evet, Sil',
    danger: true,
  })
  if (!ok) return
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
      <!-- Editorial Candidate Header -->
      <header class="dash-header">
        <div class="dash-title-col">
          <span class="dash-date-kicker">{{ todayDateLabel }}</span>
          <h1>Merhaba, {{ auth.user?.display_name }}</h1>
          <div class="dash-badge-row">
            <span class="exam-pill">
              <span class="exam-pill-mark"></span>
              <span>{{ userExamLabel }}</span>
              <template v-if="userExamGoal === 'yokdil' && userFieldLabel">
                <span class="pill-dot">·</span>
                <span>{{ userFieldLabel }}</span>
              </template>
            </span>
            <span v-if="auth.user?.target_score" class="target-pill-linen">
              <AppIcon name="target" :size="12" />
              <span>Hedef {{ formatScore(auth.user.target_score) }} Puan</span>
            </span>
            <RouterLink to="/profile" class="meta-edit-link">
              <AppIcon name="edit" :size="12" />
              <span>Düzenle</span>
            </RouterLink>
          </div>
        </div>

        <div class="header-actions">
          <button type="button" class="btn btn-primary" @click="router.push('/quiz')">
            <AppIcon name="target" :size="16" />
            <span>Test Başlat</span>
          </button>
          <button type="button" class="btn btn-ghost" @click="router.push('/study-room')">
            <AppIcon name="headphones" :size="16" />
            <span>Çalışma Odası</span>
          </button>
          <button type="button" class="btn btn-ghost" @click="openCreateSectionModal">
            <AppIcon name="plus" :size="16" />
            <span>Yeni Bölüm</span>
          </button>
        </div>
      </header>

      <!-- Flagship 3-Card Bento KPI Row -->
      <div v-if="vocab.stats" class="bento-kpi-row">
        <!-- Card 1: Learned Progress -->
        <button
          type="button"
          class="kpi-card glass-card clickable-kpi"
          @click="router.push('/words?learned=1')"
          title="Öğrenilen kelimeleri görüntüle"
        >
          <div class="kpi-top">
            <span class="kpi-label">ÖĞRENİLEN KELİME</span>
            <AppIcon name="arrow-right" :size="14" class="kpi-arrow" />
          </div>
          <div class="kpi-main-val">
            <span class="kpi-num">{{ vocab.stats.learned || 0 }}</span>
            <span class="kpi-denom">/ {{ vocab.stats.totalWords || 0 }}</span>
          </div>
          <div class="kpi-progress">
            <div class="kpi-bar-track">
              <div class="kpi-bar-fill" :style="{ width: `${learnedPercent}%` }"></div>
            </div>
            <span class="kpi-foot-note">%{{ learnedPercent }} tamamlandı</span>
          </div>
        </button>

        <!-- Card 2: Adaptive Editorial Countdown -->
        <div v-if="nextExam" class="kpi-card glass-card countdown-hero-card">
          <div class="ch-top">
            <span class="ch-kicker">YAKLAŞAN OTURUM</span>
            <span class="ch-exam-code">{{ nextExam.label }}</span>
          </div>

          <div class="ch-clock" aria-label="Sınava kalan süre">
            <div class="ch-unit">
              <span class="ch-digits">{{ countdown.days }}</span>
              <span class="ch-lbl">GÜN</span>
            </div>
            <span class="ch-colon">:</span>
            <div class="ch-unit">
              <span class="ch-digits">{{ countdown.hours.toString().padStart(2, '0') }}</span>
              <span class="ch-lbl">SAAT</span>
            </div>
            <span class="ch-colon">:</span>
            <div class="ch-unit">
              <span class="ch-digits">{{ countdown.mins.toString().padStart(2, '0') }}</span>
              <span class="ch-lbl">DK</span>
            </div>
            <span class="ch-colon">:</span>
            <div class="ch-unit">
              <span class="ch-digits">{{ countdown.secs.toString().padStart(2, '0') }}</span>
              <span class="ch-lbl">SN</span>
            </div>
          </div>

          <div class="ch-foot">
            <AppIcon name="calendar" :size="13" />
            <span>{{ nextExam.formattedDate }} · 10:15</span>
            <span v-if="nextExam.estimated" class="ch-est">· Tahmini</span>
          </div>
        </div>

        <!-- Card 3: Structured Study Summary -->
        <div class="kpi-card glass-card summary-kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">ÇALIŞMA ÖZETİ</span>
            <AppIcon name="layers" :size="14" class="kpi-muted-ic" />
          </div>

          <div class="summary-rows">
            <div class="sum-row">
              <span class="sum-key">Defter Bölümü</span>
              <span class="sum-val">{{ vocab.stats.sectionCount || 0 }}</span>
            </div>
            <div class="sum-row">
              <span class="sum-key">Toplam Kelime</span>
              <span class="sum-val">{{ vocab.stats.totalWords || 0 }}</span>
            </div>
            <div v-if="vocab.stats.weakWords > 0" class="sum-row">
              <span class="sum-key">
                <span class="warn-dot"></span>
                <span>Tekrar Gereken</span>
              </span>
              <span class="sum-val sum-warn">{{ vocab.stats.weakWords }}</span>
            </div>
            <div v-else class="sum-row">
              <span class="sum-key">Günlük Hedef</span>
              <span class="sum-val">{{ auth.user?.daily_goal || 15 }} <small class="sum-unit">kelime</small></span>
            </div>
          </div>

          <button
            type="button"
            class="summary-foot-btn"
            @click="vocab.stats.weakWords > 0 ? router.push('/quiz') : router.push('/words')"
          >
            <span>{{ vocab.stats.weakWords > 0 ? 'Tekrar gerekenleri çalış' : 'Tüm defteri yönet' }}</span>
            <AppIcon name="arrow-right" :size="13" />
          </button>
        </div>
      </div>

      <!-- Target Score & Exam Gap Analysis Panel -->
      <section v-if="studyProfile" class="profile-panel glass-card">
        <div class="profile-panel-head">
          <div class="profile-title-group">
            <AppIcon name="award" :size="17" class="panel-accent-icon" />
            <h3>Sınav Hedefi ve Seviye Analizi</h3>
          </div>
          <RouterLink to="/profile" class="btn btn-ghost btn-sm">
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
            <AppIcon name="package" :size="20" />
          </div>
          <div class="banner-info">
            <h3>Hazır YÖKDİL &amp; YDS Kelime Paketleri</h3>
            <p>
              Doğrulanmış akademik bağlaçlar, fiiller, isimler, sıfat-zarflar, edat kalıpları ve alan kelimelerini önizleyip tek tıkla defterinize aktarın.
            </p>
          </div>
        </div>
        <button type="button" class="btn btn-primary banner-btn" @click="openStarterArchive">
          <AppIcon name="plus" :size="15" />
          <span>Paketleri İncele ({{ vocab.starterPacks.length || 9 }})</span>
        </button>
      </div>

      <!-- Sections Grid -->
      <section class="sections-area">
        <div class="sections-header">
          <h2>Defter Bölümlerim</h2>
          <button type="button" class="btn btn-ghost btn-sm" @click="openCreateSectionModal">
            <AppIcon name="plus" :size="14" />
            <span>Bölüm Ekle</span>
          </button>
        </div>

        <div v-if="vocab.loading" class="loading">Yükleniyor...</div>

        <div v-else-if="vocab.sections.length === 0" class="empty-state glass-card">
          <div class="empty-icon-wrap">
            <AppIcon name="folder" :size="26" />
          </div>
          <h3>Henüz defter bölümünüz yok</h3>
          <p>Kendi kategorinizi oluşturun veya hazır YÖKDİL &amp; YDS paketlerinden birini defterinize ekleyin.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" @click="openCreateSectionModal">
              <AppIcon name="plus" :size="15" />
              <span>Yeni Bölüm Oluştur</span>
            </button>
            <button type="button" class="btn btn-ghost" @click="openStarterArchive">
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
            :style="{ borderTopColor: resolveSectionColor(section.color) }"
            @click="router.push(`/section/${section.id}`)"
          >
            <div class="section-top">
              <div class="section-icon" :style="{ backgroundColor: resolveSectionColor(section.color) }">
                <AppIcon :name="resolveSectionIcon(section.icon)" :size="18" />
              </div>
              <div class="section-card-tools">
                <button
                  type="button"
                  class="card-tool-btn"
                  title="Bölümü Düzenle"
                  aria-label="Bölümü Düzenle"
                  @click.stop="openEditSectionModal(section)"
                >
                  <AppIcon name="edit" :size="14" />
                </button>
                <button
                  type="button"
                  class="card-tool-btn delete-btn"
                  title="Bölümü Sil"
                  aria-label="Bölümü Sil"
                  @click.stop="removeSection(section.id)"
                >
                  <AppIcon name="trash" :size="14" />
                </button>
              </div>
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

    <!-- Create Section Studio Modal -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
          <div class="modal-frame">
            <div class="modal">
              <div class="modal-header-row">
                <div>
                  <p class="modal-kicker">{{ editingSectionId ? 'BÖLÜM DÜZENLEME' : 'YENİ KATEGORİ' }}</p>
                  <h2>{{ editingSectionId ? 'Defter Bölümünü Güncelle' : 'Defter Bölümü Oluştur' }}</h2>
                </div>
                <button type="button" class="modal-close-btn" aria-label="Kapat" @click="showModal = false">
                  <AppIcon name="x" :size="18" />
                </button>
              </div>
              <form @submit.prevent="saveSection" class="modal-form">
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
                  <div class="picker-head-row">
                    <label>İkon ve Vurgu Rengi Önizleme</label>
                    <span class="live-section-preview">
                      <span
                        class="live-preview-tile"
                        :style="{ backgroundColor: resolveSectionColor(newSection.color) }"
                      >
                        <AppIcon :name="newSection.icon" :size="15" />
                      </span>
                      <span class="live-preview-name">{{ newSection.name.trim() || 'Örnek Bölüm' }}</span>
                    </span>
                  </div>
                  <div class="picker-row">
                    <button
                      v-for="ic in SECTION_ICON_OPTIONS"
                      :key="ic.id"
                      type="button"
                      class="picker-item"
                      :class="{ active: newSection.icon === ic.id }"
                      :style="
                        newSection.icon === ic.id
                          ? { backgroundColor: resolveSectionColor(newSection.color), borderColor: 'transparent', color: '#f8faf9' }
                          : {}
                      "
                      :title="ic.label"
                      @click="newSection.icon = ic.id"
                    >
                      <AppIcon :name="ic.id" :size="17" />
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
                    {{
                      creatingSection
                        ? 'Kaydediliyor...'
                        : editingSectionId
                          ? 'Değişiklikleri Kaydet'
                          : 'Bölümü Oluştur'
                    }}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Starter Packs Archive Modal (Wide + Categorized + Live Word Preview) -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showStarterModal" class="modal-overlay" @click.self="closeStarterArchive">
          <div class="modal-frame starter-frame">
            <div class="modal starter-modal">
              <!-- VIEW A: PACK PREVIEW / WORD INSPECTOR -->
              <template v-if="activePreviewPack">
                <div class="modal-header-row">
                  <div class="preview-head-left">
                    <button type="button" class="preview-back-btn" @click="previewPackId = null">
                      <AppIcon name="arrow-left" :size="14" />
                      <span>Tüm Paketlere Dön</span>
                    </button>
                    <div class="preview-title-block">
                      <div
                        class="pack-icon"
                        :style="{ backgroundColor: resolveSectionColor(activePreviewPack.color) }"
                      >
                        <AppIcon :name="resolveSectionIcon(activePreviewPack.icon)" :size="18" />
                      </div>
                      <div>
                        <p class="modal-kicker">{{ activePreviewPack.badge || 'HAZIR PAKET ÖNİZLEME' }}</p>
                        <h2>{{ activePreviewPack.name }}</h2>
                      </div>
                    </div>
                  </div>
                  <button type="button" class="modal-close-btn" aria-label="Kapat" @click="closeStarterArchive">
                    <AppIcon name="x" :size="18" />
                  </button>
                </div>

                <div class="preview-toolbar">
                  <div class="starter-search-wrap">
                    <AppIcon name="search" :size="14" class="starter-search-ic" />
                    <input
                      v-model="previewWordSearch"
                      type="search"
                      class="form-input starter-search-input"
                      placeholder="Bu paketteki kelimelerde ara (İngilizce, Türkçe, eş anlam)..."
                    />
                  </div>
                  <span class="pack-badge">{{ filteredPreviewWords.length }} / {{ activePreviewPack.words.length }} kelime</span>
                </div>

                <div class="preview-words-scroll">
                  <div v-for="(w, idx) in filteredPreviewWords" :key="`${w.english}-${idx}`" class="pw-row">
                    <div class="pw-top">
                      <span class="pw-en">{{ w.english }}</span>
                      <span class="pw-tr">{{ w.turkish }}</span>
                      <span class="pw-type">{{ w.word_type || 'Genel' }}</span>
                    </div>
                    <p v-if="w.synonyms" class="pw-syn">
                      <strong>Eş anlam:</strong> {{ w.synonyms }}
                    </p>
                    <p v-if="w.example" class="pw-ex">{{ w.example }}</p>
                    <p v-if="w.notes" class="pw-note">{{ w.notes }}</p>
                  </div>
                  <p v-if="filteredPreviewWords.length === 0" class="pw-empty">
                    Aramanızla eşleşen kelime bulunamadı.
                  </p>
                </div>

                <div class="modal-actions preview-footer">
                  <button type="button" class="btn btn-ghost" @click="previewPackId = null">
                    <AppIcon name="arrow-left" :size="14" />
                    <span>Paketlere Dön</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-primary"
                    :disabled="importingPackId === activePreviewPack.id"
                    @click="handleImportPack(activePreviewPack.id)"
                  >
                    <AppIcon v-if="importingPackId !== activePreviewPack.id" name="plus" :size="15" />
                    <span>
                      {{
                        importingPackId === activePreviewPack.id
                          ? 'Deftere Ekleniyor...'
                          : `Deftere Ekle (${activePreviewPack.words.length} Kelime)`
                      }}
                    </span>
                  </button>
                </div>
              </template>

              <!-- VIEW B: ALL STARTER PACKS CATALOG -->
              <template v-else>
                <div class="modal-header-row">
                  <div>
                    <p class="modal-kicker">DOĞRULANMIŞ AKADEMİK ARŞİV · {{ vocab.starterPacks.length }} PAKET · {{ totalStarterWords }} KELİME</p>
                    <h2>Hazır YÖKDİL &amp; YDS Kelime Paketleri</h2>
                  </div>
                  <button type="button" class="modal-close-btn" aria-label="Kapat" @click="closeStarterArchive">
                    <AppIcon name="x" :size="18" />
                  </button>
                </div>
                <p class="modal-sub">
                  Her paket ÖSYM YÖKDİL ve YDS müfredatına göre mükerrer kayıtlar temizlenerek hazırlanmıştır. Eklemek istediğiniz paketin içeriğini önceden inceleyebilirsiniz.
                </p>

                <div class="starter-controls">
                  <div class="starter-tabs" role="tablist">
                    <button
                      type="button"
                      class="starter-tab"
                      :class="{ active: starterCategory === 'all' }"
                      @click="starterCategory = 'all'"
                    >
                      Tümü ({{ sortedStarterPacks.length }})
                    </button>
                    <button
                      type="button"
                      class="starter-tab"
                      :class="{ active: starterCategory === 'core' }"
                      @click="starterCategory = 'core'"
                    >
                      Sınav Çekirdeği
                    </button>
                    <button
                      type="button"
                      class="starter-tab"
                      :class="{ active: starterCategory === 'field' }"
                      @click="starterCategory = 'field'"
                    >
                      YÖKDİL Alanları
                    </button>
                  </div>

                  <div class="starter-search-wrap">
                    <AppIcon name="search" :size="14" class="starter-search-ic" />
                    <input
                      v-model="starterSearch"
                      type="search"
                      class="form-input starter-search-input"
                      placeholder="Paket veya kelime ara..."
                    />
                  </div>
                </div>

                <div class="packs-grid">
                  <div
                    v-for="pack in filteredStarterPacks"
                    :key="pack.id"
                    class="pack-card glass-card"
                    :class="{ recommended: pack.id === recommendedPackId }"
                  >
                    <div class="pack-card-head">
                      <div
                        class="pack-icon"
                        :style="{ backgroundColor: resolveSectionColor(pack.color) }"
                      >
                        <AppIcon :name="resolveSectionIcon(pack.icon)" :size="18" />
                      </div>
                      <div class="pack-meta-tags">
                        <span class="pack-cat-label">{{ pack.badge || 'YDS & YÖKDİL' }}</span>
                        <span v-if="pack.id === recommendedPackId" class="rec-tag">Alanınıza Önerilen</span>
                        <span v-else-if="isPackAlreadyImported(pack)" class="imported-tag">Defterinizde</span>
                      </div>
                    </div>

                    <div class="pack-details">
                      <h4>{{ pack.name }}</h4>
                      <p>{{ pack.description }}</p>
                    </div>

                    <div class="pack-actions">
                      <span class="pack-badge">{{ pack.words.length }} kelime</span>
                      <div class="pack-btn-group">
                        <button
                          type="button"
                          class="btn btn-ghost btn-sm"
                          @click="openPackPreview(pack.id)"
                        >
                          <AppIcon name="eye" :size="13" />
                          <span>Önizle</span>
                        </button>
                        <button
                          type="button"
                          class="btn btn-primary btn-sm"
                          :disabled="importingPackId === pack.id"
                          @click="handleImportPack(pack.id)"
                        >
                          <AppIcon v-if="importingPackId !== pack.id" name="plus" :size="13" />
                          <span>{{ importingPackId === pack.id ? 'Ekleniyor...' : 'Ekle' }}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <p v-if="filteredStarterPacks.length === 0" class="pw-empty">
                  Aramanızla eşleşen hazır paket bulunamadı.
                </p>

                <div class="modal-actions">
                  <button type="button" class="btn btn-ghost" @click="closeStarterArchive">Kapat</button>
                </div>
              </template>
            </div>
          </div>
        </div>
      </Transition>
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
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--success);
  color: var(--text-primary);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
  max-width: min(440px, calc(100vw - 32px));
}

.toast-banner.error {
  border-left-color: var(--error);
}

.toast-close {
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  padding: 0.15rem;
  margin-left: auto;
}

.toast-close:hover {
  color: var(--text-primary);
}

/* Editorial Candidate Header */
.dash-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 1.85rem;
  padding-bottom: 1.4rem;
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}

.dash-title-col {
  display: flex;
  flex-direction: column;
  gap: 0.34rem;
  min-width: 0;
  flex: 1;
}

.dash-date-kicker {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.dash-header h1 {
  font-size: clamp(1.5rem, 3vw, 1.9rem);
  font-weight: 800;
  line-height: 1.15;
}

.dash-badge-row {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  margin-top: 0.18rem;
}

.exam-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.24rem 0.66rem;
  border-radius: 7px;
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  font-size: 0.76rem;
  font-weight: 600;
}

.exam-pill-mark {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #162922;
  flex-shrink: 0;
}

[data-theme="dark"] .exam-pill-mark {
  background: #d6c8ae;
}

.pill-dot {
  color: var(--text-muted);
}

.target-pill-linen {
  display: inline-flex;
  align-items: center;
  gap: 0.34rem;
  padding: 0.24rem 0.64rem;
  border-radius: 7px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 600;
}

.meta-edit-link {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-secondary);
  padding: 0.23rem 0.58rem;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--bg-card);
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}

.meta-edit-link:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--bg-elevated);
}

.header-actions {
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
}

/* 3-Card Bento KPI Row */
.bento-kpi-row {
  display: grid;
  grid-template-columns: minmax(210px, 1fr) minmax(320px, 1.55fr) minmax(210px, 1fr);
  gap: 1rem;
  margin-bottom: 1.5rem;
  align-items: stretch;
}

.kpi-card {
  padding: 1.35rem 1.45rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.9rem;
  text-align: left;
  color: var(--text-primary);
}

.clickable-kpi {
  cursor: pointer;
}

.clickable-kpi:hover {
  transform: translateY(-2px);
}

.clickable-kpi:hover .kpi-arrow {
  transform: translateX(3px);
  color: var(--text-primary);
}

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.kpi-label {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.07em;
  color: var(--text-muted);
}

.kpi-arrow,
.kpi-muted-ic {
  color: var(--text-muted);
  transition: transform 0.16s ease, color 0.16s ease;
}

.kpi-main-val {
  display: flex;
  align-items: baseline;
  gap: 0.4rem;
}

.kpi-num {
  font-family: var(--font-mono);
  font-size: 2rem;
  font-weight: 700;
  line-height: 1;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.kpi-denom {
  font-family: var(--font-mono);
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--text-muted);
}

.kpi-progress {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.kpi-bar-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
}

.kpi-bar-fill {
  height: 100%;
  background: var(--success);
  border-radius: 999px;
  transition: width 0.35s ease;
}

.kpi-foot-note {
  font-size: 0.8rem;
  color: var(--text-secondary);
}

/* Card 3: Structured Study Summary */
.summary-kpi-card {
  gap: 0.65rem;
}

.summary-rows {
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
}

.sum-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.84rem;
  padding-bottom: 0.38rem;
  border-bottom: 1px dashed var(--border);
}

.sum-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.sum-key {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.warn-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--warning);
}

.sum-val {
  font-family: var(--font-mono);
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.sum-val.sum-warn {
  color: var(--warning);
}

.sum-unit {
  font-family: var(--font-sans);
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--text-muted);
}

.summary-foot-btn {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0.42rem 0.65rem;
  border-radius: 8px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.summary-foot-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

/* Crisp Porcelain + Deep Pine Header Strip Countdown Card */
.countdown-hero-card {
  position: relative;
  border-radius: var(--radius);
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--text-primary);
  padding: 0;
  overflow: hidden;
  gap: 0;
}

.ch-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.8rem 1.25rem;
  background: linear-gradient(155deg, #1a3128 0%, #13241d 100%);
  border-bottom: 1px solid rgba(214, 200, 174, 0.2);
}

.ch-kicker {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: rgba(244, 241, 234, 0.84);
}

.ch-exam-code {
  font-family: var(--font-mono);
  font-size: 0.73rem;
  font-weight: 700;
  color: #f6f4ee;
  padding: 0.18rem 0.54rem;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(214, 200, 174, 0.24);
}

.ch-clock {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  padding: 1.05rem 1.25rem 0.75rem;
}

.ch-unit {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0.62rem 0.4rem;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.ch-digits {
  font-family: var(--font-mono);
  font-size: 1.55rem;
  font-weight: 700;
  line-height: 1;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.ch-lbl {
  font-family: var(--font-mono);
  font-size: 0.6rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-top: 0.3rem;
}

.ch-colon {
  font-family: var(--font-mono);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--border-strong);
}

.ch-foot {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.79rem;
  color: var(--text-secondary);
  padding: 0 1.25rem 1.05rem;
}

.ch-est {
  opacity: 0.78;
  font-size: 0.75rem;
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
  color: var(--text-secondary);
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
  background: var(--bg-primary);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.pm-label {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
}

.pm-value {
  font-family: var(--font-mono);
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.pm-value-sm {
  font-family: var(--font-display);
  font-size: 1.05rem;
}

.pm-sub {
  font-size: 0.85rem;
  font-weight: 500;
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
  font-family: var(--font-mono);
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.gap-progress-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--border);
  overflow: hidden;
}

.gap-progress-fill {
  height: 100%;
  background: var(--text-primary);
  border-radius: 999px;
  transition: width 0.4s ease;
}

.profile-advice {
  font-size: 0.86rem;
  color: var(--text-secondary);
  padding-top: 0.75rem;
  border-top: 1px solid var(--border);
  line-height: 1.55;
}

.starter-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
  padding: 1.35rem 1.6rem;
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
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.banner-info h3 {
  font-size: 1.02rem;
  font-weight: 700;
  margin-bottom: 0.2rem;
  color: var(--text-primary);
}

.banner-info p {
  color: var(--text-secondary);
  font-size: 0.87rem;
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
  border-top: 3px solid #2c4a3e;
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
  width: 42px;
  height: 42px;
  border-radius: 11px;
  background: #2c4a3e;
  color: #f8faf9;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 5px 12px rgba(15, 23, 42, 0.14);
}

.section-card-tools {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.card-tool-btn {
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

.section-card:hover .card-tool-btn,
.card-tool-btn:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .card-tool-btn {
    opacity: 0.78;
  }
}

.card-tool-btn:hover {
  background: var(--bg-primary);
  color: var(--text-primary);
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
  font-family: var(--font-mono);
  font-size: 0.78rem;
  color: var(--text-secondary);
  font-weight: 600;
}

.go-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-primary);
}

.empty-state {
  text-align: center;
  padding: 3.25rem 2rem;
}

.empty-icon-wrap {
  width: 52px;
  height: 52px;
  border-radius: 13px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 1rem;
}

.empty-state h3 {
  font-size: 1.18rem;
  margin-bottom: 0.45rem;
}

.empty-state p {
  color: var(--text-secondary);
  font-size: 0.92rem;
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

/* Precision Framed Modals */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(6, 9, 15, 0.68);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.modal-frame {
  width: 100%;
  max-width: 500px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow: 0 28px 70px -16px rgba(0, 0, 0, 0.6);
  max-height: 90vh;
  display: flex;
}

.starter-frame {
  max-width: 980px;
}

[data-theme="light"] .modal-frame {
  background: rgba(255, 255, 255, 0.78);
  border-color: rgba(15, 23, 42, 0.12);
  box-shadow: 0 28px 64px -16px rgba(15, 23, 42, 0.24);
}

.modal {
  width: 100%;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 1.75rem 1.85rem;
  overflow-y: auto;
}

.modal-kicker {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.2rem;
}

.modal-header-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.85rem;
}

.modal h2 {
  font-size: 1.3rem;
  font-weight: 800;
}

.modal-close-btn {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.modal-close-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.modal-sub {
  color: var(--text-secondary);
  font-size: 0.8875rem;
  margin-bottom: 1.35rem;
  line-height: 1.55;
}

.starter-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.2rem;
  flex-wrap: wrap;
}

.starter-tabs {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.starter-tab {
  padding: 0.38rem 0.78rem;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.starter-tab:hover {
  color: var(--text-primary);
}

.starter-tab.active {
  background: var(--bg-elevated);
  color: var(--text-primary);
  box-shadow: inset 0 0 0 1px var(--border-strong);
}

.starter-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 220px;
  max-width: 340px;
}

.starter-search-ic {
  position: absolute;
  left: 0.8rem;
  color: var(--text-muted);
  pointer-events: none;
}

.starter-search-input {
  padding-left: 2.2rem !important;
  height: 36px;
  font-size: 0.84rem;
}

.packs-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
  margin-bottom: 1.25rem;
}

.pack-card {
  padding: 1.15rem 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.pack-card.recommended {
  border-color: var(--border-strong);
  border-left: 3px solid #2c4a3e;
}

.pack-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.pack-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #2c4a3e;
  color: #f8faf9;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.18),
    0 4px 10px rgba(15, 23, 42, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.pack-meta-tags {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.pack-cat-label {
  font-family: var(--font-mono);
  font-size: 0.67rem;
  font-weight: 600;
  color: var(--text-muted);
}

.pack-details {
  flex: 1;
}

.pack-details h4 {
  font-size: 0.96rem;
  font-weight: 700;
  margin-bottom: 0.3rem;
  line-height: 1.32;
}

.rec-tag {
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 700;
  padding: 0.15rem 0.5rem;
  border-radius: 5px;
  background: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .rec-tag {
  background: #233830;
  border: 1px solid rgba(214, 200, 174, 0.24);
  color: #f4f1ea;
}

.imported-tag {
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 600;
  padding: 0.15rem 0.48rem;
  border-radius: 5px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.pack-details p {
  font-size: 0.815rem;
  color: var(--text-secondary);
  line-height: 1.48;
}

.pack-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding-top: 0.7rem;
  border-top: 1px solid var(--border);
}

.pack-btn-group {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.pack-badge {
  font-family: var(--font-mono);
  font-size: 0.73rem;
  color: var(--text-secondary);
  font-weight: 600;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  padding: 0.22rem 0.58rem;
  border-radius: 6px;
}

/* PACK WORD PREVIEW INSPECTOR */
.preview-head-left {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.preview-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  align-self: flex-start;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0;
}

.preview-back-btn:hover {
  color: var(--text-primary);
}

.preview-title-block {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.preview-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
  flex-wrap: wrap;
}

.preview-toolbar .starter-search-wrap {
  max-width: 460px;
}

.preview-words-scroll {
  max-height: 46vh;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-primary);
  padding: 0.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-bottom: 1rem;
}

.pw-row {
  padding: 0.78rem 0.95rem;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
}

.pw-top {
  display: flex;
  align-items: baseline;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.pw-en {
  font-family: var(--font-display);
  font-size: 0.96rem;
  font-weight: 700;
  color: var(--text-primary);
}

.pw-tr {
  font-size: 0.88rem;
  color: var(--text-secondary);
  font-weight: 500;
}

.pw-type {
  margin-left: auto;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--text-muted);
  background: var(--bg-primary);
  border: 1px solid var(--border);
  padding: 0.14rem 0.45rem;
  border-radius: 5px;
}

.pw-syn {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.pw-ex {
  font-size: 0.815rem;
  color: var(--text-secondary);
  line-height: 1.48;
  font-style: italic;
}

.pw-note {
  font-size: 0.77rem;
  color: var(--text-muted);
  border-left: 2px solid var(--border-strong);
  padding-left: 0.55rem;
  margin-top: 0.15rem;
}

.pw-empty {
  text-align: center;
  padding: 1.75rem 1rem;
  font-size: 0.86rem;
  color: var(--text-muted);
}

.preview-footer {
  justify-content: space-between;
}

.picker-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.35rem;
}

.live-section-preview {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.22rem 0.6rem 0.22rem 0.25rem;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.live-preview-tile {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  color: #f8faf9;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.live-preview-name {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-primary);
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  margin-top: 0.5rem;
}

.picker-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.picker-item {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  transition: all 0.15s ease;
}

.picker-item:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.picker-item.active {
  border-color: var(--text-primary);
  background: var(--bg-card-hover);
  color: var(--text-primary);
}

.color-item {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid transparent;
  transition: transform 0.15s ease;
}

.color-item.active {
  border-color: var(--text-primary);
  transform: scale(1.12);
}

.modal-actions {
  display: flex;
  gap: 0.65rem;
  justify-content: flex-end;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
  margin-top: 0.35rem;
}

@media (max-width: 960px) {
  .bento-kpi-row {
    grid-template-columns: 1fr;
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

  .packs-grid {
    grid-template-columns: 1fr;
  }

  .starter-search-wrap {
    max-width: none;
    width: 100%;
  }
}

@media (max-width: 640px) {
  .dash-header h1 {
    font-size: 1.38rem;
  }
}

@media (max-width: 420px) {
  .ch-digits {
    font-size: 1.25rem;
  }

  .ch-unit {
    padding: 0.45rem 0.25rem;
  }
}
</style>
