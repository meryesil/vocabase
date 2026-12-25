<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import { useTheme } from '@/composables/useTheme.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import {
  EXAM_OPTIONS,
  YOKDIL_FIELDS,
  TARGET_SCORE_PRESETS,
  getExamLabel,
  getYokdilFieldLabel,
  normalizeExamGoal,
  normalizeYokdilField,
  scoreToRequiredCorrect,
  formatScore,
} from '@/utils/examSchedule.js'

const router = useRouter()
const auth = useAuthStore()
const vocab = useVocabularyStore()
const { theme, setTheme } = useTheme()

const activeTab = ref('personal') // 'personal' | 'exam' | 'security'
const fileInputRef = ref(null)
const uploadingAvatar = ref(false)
const savingPersonal = ref(false)
const savingExam = ref(false)
const savingPassword = ref(false)
const savingEmail = ref(false)
const exportingData = ref(false)
const showDeleteModal = ref(false)
const deletePassword = ref('')
const deleteError = ref('')
const deletingAccount = ref(false)

const toast = ref({ text: '', type: 'success' })
let toastTimer = null

// Personal Form
const displayName = ref('')
const studyNote = ref('')
const bio = ref('')
const dailyGoal = ref(15)
const dailyGoalPresets = [10, 15, 25, 40]

// Exam Form
const examGoal = ref('yokdil')
const examField = ref('')
const targetScore = ref(70)
const hasTakenExam = ref(false)
const prevExamType = ref('yokdil')
const prevExamScore = ref('')
const prevExamCorrect = ref('')
const prevExamWrong = ref('')
const scoreManuallyEdited = ref(false)

// Security Form
const newEmail = ref('')
const emailPassword = ref('')
const emailError = ref('')

const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const showCurrentPw = ref(false)
const showNewPw = ref(false)
const passwordError = ref('')

function showToast(text, type = 'success') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = { text: '', type: 'success' }
  }, 4200)
}

const initials = computed(() => {
  const name = (auth.user?.display_name || 'VB').trim()
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
})

const memberSince = computed(() => {
  if (!auth.user?.created_at) return ''
  try {
    return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' }).format(new Date(auth.user.created_at))
  } catch {
    return ''
  }
})

const currentExamSummary = computed(() => {
  const g = normalizeExamGoal(auth.user?.exam_goal)
  const f = normalizeYokdilField(auth.user?.exam_field)
  const parts = []
  if (g) parts.push(getExamLabel(g))
  if (g === 'yokdil' && f) parts.push(getYokdilFieldLabel(f))
  if (auth.user?.target_score) parts.push(`Hedef ${formatScore(auth.user.target_score)}`)
  return parts.join(' · ')
})

const requiredCorrect = computed(() => scoreToRequiredCorrect(targetScore.value))

const blankCount = computed(() => {
  const c = prevExamCorrect.value === '' ? null : Number(prevExamCorrect.value)
  const w = prevExamWrong.value === '' ? null : Number(prevExamWrong.value)
  if (c === null && w === null) return null
  return 80 - (c || 0) - (w || 0)
})

function syncFormsFromUser() {
  const u = auth.user
  if (!u) return
  displayName.value = u.display_name || ''
  newEmail.value = u.email || ''
  studyNote.value = u.study_note || ''
  bio.value = u.bio || ''
  dailyGoal.value = Number(u.daily_goal) || 15

  const normGoal = normalizeExamGoal(u.exam_goal) || 'yokdil'
  examGoal.value = normGoal
  examField.value = normalizeYokdilField(u.exam_field) || ''
  targetScore.value = u.target_score !== null && u.target_score !== undefined ? Number(u.target_score) : 70
  hasTakenExam.value = Boolean(u.has_taken_exam)
  prevExamType.value = normalizeExamGoal(u.prev_exam_type) || normGoal
  prevExamScore.value = u.prev_exam_score !== null && u.prev_exam_score !== undefined ? formatScore(u.prev_exam_score) : ''
  prevExamCorrect.value = u.prev_exam_correct !== null && u.prev_exam_correct !== undefined ? String(u.prev_exam_correct) : ''
  prevExamWrong.value = u.prev_exam_wrong !== null && u.prev_exam_wrong !== undefined ? String(u.prev_exam_wrong) : ''
  scoreManuallyEdited.value = prevExamScore.value !== ''
}

watch(examGoal, (val) => {
  if (val === 'yds') examField.value = ''
})

watch(prevExamCorrect, (val) => {
  if (scoreManuallyEdited.value) return
  if (val === '' || val === null) {
    prevExamScore.value = ''
    return
  }
  const num = Number(val)
  if (Number.isInteger(num) && num >= 0 && num <= 80) {
    prevExamScore.value = formatScore(num * 1.25)
  }
})

onMounted(async () => {
  if (!auth.user) await auth.fetchMe()
  syncFormsFromUser()
  await vocab.fetchStats()
})

function triggerAvatarPicker() {
  fileInputRef.value?.click()
}

function cropAndCompressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Dosya okunamadı.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Görsel işlenemedi. Lütfen geçerli bir resim seçin.'))
      img.onload = () => {
        const size = 256
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('Tarayıcı görsel işlemeyi desteklemiyor.'))
          return
        }

        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2

        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)

        let dataUrl = canvas.toDataURL('image/webp', 0.84)
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.84)
        }
        resolve(dataUrl)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

async function handleAvatarChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return

  if (!file.type.startsWith('image/')) {
    showToast('Lütfen yalnızca JPG, PNG veya WebP formatında bir fotoğraf seçin.', 'error')
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('Seçilen dosya çok büyük (maksimum 10 MB).', 'error')
    return
  }

  uploadingAvatar.value = true
  try {
    const compressed = await cropAndCompressImage(file)
    await auth.updateProfile({ avatarUrl: compressed })
    showToast('Profil fotoğrafınız güncellendi.')
  } catch (err) {
    showToast(err.message || 'Fotoğraf yüklenirken bir hata oluştu.', 'error')
  } finally {
    uploadingAvatar.value = false
  }
}

async function removeAvatar() {
  if (!auth.user?.avatar_url || uploadingAvatar.value) return
  uploadingAvatar.value = true
  try {
    await auth.updateProfile({ avatarUrl: null })
    showToast('Profil fotoğrafınız kaldırıldı.')
  } catch (err) {
    showToast(err.message || 'Fotoğraf kaldırılamadı.', 'error')
  } finally {
    uploadingAvatar.value = false
  }
}

async function savePersonalProfile() {
  if (savingPersonal.value) return
  if (displayName.value.trim().length < 2) {
    showToast('Ad soyad en az 2 karakter olmalıdır.', 'error')
    return
  }
  const goalNum = Number(dailyGoal.value)
  if (!Number.isInteger(goalNum) || goalNum < 5 || goalNum > 200) {
    showToast('Günlük kelime hedefi 5 ile 200 arasında tam sayı olmalıdır.', 'error')
    return
  }

  savingPersonal.value = true
  try {
    await auth.updateProfile({
      displayName: displayName.value.trim(),
      studyNote: studyNote.value.trim(),
      bio: bio.value.trim(),
      dailyGoal: goalNum,
    })
    showToast('Kişisel profil bilgileriniz kaydedildi.')
  } catch (err) {
    showToast(err.message || 'Profil kaydedilemedi.', 'error')
  } finally {
    savingPersonal.value = false
  }
}

async function saveExamSettings() {
  if (savingExam.value) return
  if (examGoal.value === 'yokdil' && !examField.value) {
    showToast('Lütfen YÖKDİL alanınızı seçin.', 'error')
    return
  }
  const ts = Number(targetScore.value)
  if (!Number.isFinite(ts) || ts < 40 || ts > 100) {
    showToast('Hedef puan 40 ile 100 arasında olmalıdır.', 'error')
    return
  }
  if (hasTakenExam.value && blankCount.value !== null && blankCount.value < 0) {
    showToast('Doğru ve yanlış sayılarının toplamı 80 soruyu geçemez.', 'error')
    return
  }

  savingExam.value = true
  try {
    await auth.updateProfile({
      examGoal: examGoal.value,
      examField: examGoal.value === 'yokdil' ? examField.value : null,
      targetScore: ts,
      hasTakenExam: hasTakenExam.value,
      prevExamType: hasTakenExam.value ? prevExamType.value : null,
      prevExamScore: hasTakenExam.value && prevExamScore.value !== '' ? Number(String(prevExamScore.value).replace(',', '.')) : null,
      prevExamCorrect: hasTakenExam.value && prevExamCorrect.value !== '' ? Number(prevExamCorrect.value) : null,
      prevExamWrong: hasTakenExam.value && prevExamWrong.value !== '' ? Number(prevExamWrong.value) : null,
    })
    showToast('Sınav hedefiniz ve ÖSYM profiliniz güncellendi.')
  } catch (err) {
    showToast(err.message || 'Sınav bilgileri güncellenemedi.', 'error')
  } finally {
    savingExam.value = false
  }
}

async function handlePasswordUpdate() {
  passwordError.value = ''
  if (!currentPassword.value || !newPassword.value) {
    passwordError.value = 'Lütfen mevcut ve yeni şifrenizi girin.'
    return
  }
  if (newPassword.value.length < 6) {
    passwordError.value = 'Yeni şifre en az 6 karakter olmalıdır.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = 'Yeni şifreler birbiriyle eşleşmiyor.'
    return
  }

  savingPassword.value = true
  try {
    await auth.changePassword(currentPassword.value, newPassword.value)
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    showToast('Şifreniz başarıyla güncellendi.')
  } catch (err) {
    passwordError.value = err.message || 'Şifre güncellenemedi.'
  } finally {
    savingPassword.value = false
  }
}

async function handleEmailUpdate() {
  emailError.value = ''
  const trimmed = newEmail.value.trim().toLowerCase()
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    emailError.value = 'Lütfen geçerli bir e-posta adresi girin.'
    return
  }
  if (trimmed === (auth.user?.email || '').toLowerCase()) {
    emailError.value = 'Yeni e-posta adresi mevcut adresinizle aynı.'
    return
  }
  if (!emailPassword.value) {
    emailError.value = 'Onay için mevcut şifrenizi girin.'
    return
  }

  savingEmail.value = true
  try {
    await auth.changeEmail(trimmed, emailPassword.value)
    emailPassword.value = ''
    showToast('E-posta adresiniz başarıyla güncellendi.')
  } catch (err) {
    emailError.value = err.message || 'E-posta güncellenemedi.'
  } finally {
    savingEmail.value = false
  }
}

async function exportAccountBackup() {
  if (exportingData.value) return
  exportingData.value = true
  try {
    await Promise.all([vocab.fetchSections(), vocab.fetchAllWords()])
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: {
        display_name: auth.user?.display_name,
        email: auth.user?.email,
        exam_goal: auth.user?.exam_goal,
        exam_field: auth.user?.exam_field,
        target_score: auth.user?.target_score,
        daily_goal: auth.user?.daily_goal,
        study_note: auth.user?.study_note,
        bio: auth.user?.bio,
      },
      sections: vocab.sections,
      words: vocab.allWords,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vocabase_hesap_yedegi_${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Tüm hesap verileriniz JSON olarak indirildi.')
  } catch (err) {
    showToast(err.message || 'Yedek alınırken hata oluştu.', 'error')
  } finally {
    exportingData.value = false
  }
}

async function confirmDeleteAccount() {
  deleteError.value = ''
  if (!deletePassword.value) {
    deleteError.value = 'Lütfen mevcut şifrenizi girin.'
    return
  }
  deletingAccount.value = true
  try {
    await auth.deleteAccount(deletePassword.value)
    router.push('/')
  } catch (err) {
    deleteError.value = err.message || 'Hesap silinemedi.'
  } finally {
    deletingAccount.value = false
  }
}

function logout() {
  auth.logout()
  router.push('/')
}
</script>

<template>
  <div class="page profile-page">
    <AppNavbar />

    <Transition name="fade">
      <div v-if="toast.text" class="toast-banner" :class="toast.type" role="status">
        <AppIcon :name="toast.type === 'error' ? 'alert' : 'check-circle'" :size="16" />
        <span>{{ toast.text }}</span>
        <button type="button" class="toast-close" aria-label="Kapat" @click="toast.text = ''">
          <AppIcon name="x" :size="14" />
        </button>
      </div>
    </Transition>

    <div class="container profile-content">
      <!-- Editorial Profile Hero Card -->
      <section class="profile-hero glass-card">
        <div class="hero-left">
          <div class="avatar-shell">
            <button
              type="button"
              class="avatar-btn"
              :disabled="uploadingAvatar"
              title="Profil fotoğrafını değiştir"
              @click="triggerAvatarPicker"
            >
              <img
                v-if="auth.user?.avatar_url"
                :src="auth.user.avatar_url"
                :alt="auth.user.display_name"
                class="avatar-img"
              />
              <span v-else class="avatar-monogram">{{ initials }}</span>
              <span class="avatar-overlay">
                <AppIcon name="camera" :size="18" />
                <span>{{ uploadingAvatar ? 'Yükleniyor' : 'Değiştir' }}</span>
              </span>
            </button>
            <input
              ref="fileInputRef"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden-file-input"
              @change="handleAvatarChange"
            />
          </div>

          <div class="hero-identity">
            <div class="hero-meta-row">
              <span v-if="currentExamSummary" class="hero-kicker">{{ currentExamSummary }}</span>
              <span v-if="memberSince" class="hero-since">Üyelik: {{ memberSince }}</span>
            </div>
            <h1>{{ auth.user?.display_name }}</h1>
            <p class="hero-email">{{ auth.user?.email }}</p>
            <p v-if="auth.user?.study_note" class="hero-study-note">{{ auth.user.study_note }}</p>
            <p v-if="auth.user?.bio" class="hero-bio">"{{ auth.user.bio }}"</p>

            <div class="avatar-quick-actions">
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                :disabled="uploadingAvatar"
                @click="triggerAvatarPicker"
              >
                <AppIcon name="camera" :size="14" />
                <span>{{ auth.user?.avatar_url ? 'Fotoğrafı Değiştir' : 'Fotoğraf Yükle' }}</span>
              </button>
              <button
                v-if="auth.user?.avatar_url"
                type="button"
                class="btn btn-ghost btn-sm remove-photo-btn"
                :disabled="uploadingAvatar"
                @click="removeAvatar"
              >
                <AppIcon name="trash" :size="14" />
                <span>Kaldır</span>
              </button>
            </div>
          </div>
        </div>

        <div class="hero-stats-grid">
          <div class="hero-stat-tile">
            <span class="hs-val">{{ vocab.stats?.totalWords ?? 0 }}</span>
            <span class="hs-lbl">Toplam Kelime</span>
          </div>
          <div class="hero-stat-tile">
            <span class="hs-val">{{ vocab.stats?.learned ?? 0 }}</span>
            <span class="hs-lbl">Öğrenilen</span>
          </div>
          <div class="hero-stat-tile">
            <span class="hs-val">{{ vocab.stats?.sectionCount ?? 0 }}</span>
            <span class="hs-lbl">Defter Bölümü</span>
          </div>
          <div class="hero-stat-tile">
            <span class="hs-val">{{ auth.user?.daily_goal || 15 }}</span>
            <span class="hs-lbl">Günlük Hedef</span>
          </div>
        </div>
      </section>

      <!-- Section Tabs -->
      <div class="profile-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="ptab-btn"
          :class="{ active: activeTab === 'personal' }"
          :aria-selected="activeTab === 'personal'"
          @click="activeTab = 'personal'"
        >
          <AppIcon name="user" :size="15" />
          <span>Kişisel Bilgiler &amp; Hakkımda</span>
        </button>
        <button
          type="button"
          role="tab"
          class="ptab-btn"
          :class="{ active: activeTab === 'exam' }"
          :aria-selected="activeTab === 'exam'"
          @click="activeTab = 'exam'"
        >
          <AppIcon name="graduation" :size="15" />
          <span>Sınav Hedefi</span>
        </button>
        <button
          type="button"
          role="tab"
          class="ptab-btn"
          :class="{ active: activeTab === 'security' }"
          :aria-selected="activeTab === 'security'"
          @click="activeTab = 'security'"
        >
          <AppIcon name="shield" :size="15" />
          <span>Güvenlik &amp; Görünüm</span>
        </button>
      </div>

      <!-- TAB 1: PERSONAL & BIO -->
      <section v-if="activeTab === 'personal'" class="settings-card glass-card">
        <div class="card-head">
          <div>
            <span class="card-kicker">KİŞİSEL KİMLİK</span>
            <h2>Profil ve Çalışma Notu</h2>
          </div>
        </div>

        <form @submit.prevent="savePersonalProfile" class="settings-form">
          <div class="grid-2">
            <div class="form-group">
              <label for="prof-name">Ad Soyad</label>
              <input
                id="prof-name"
                v-model="displayName"
                class="form-input"
                placeholder="Adınız ve soyadınız"
                required
              />
            </div>

            <div class="form-group">
              <label for="prof-note">Akademik Amaç / Hedef Kurum</label>
              <input
                id="prof-note"
                v-model="studyNote"
                class="form-input"
                maxlength="160"
                placeholder="Örn: Yüksek Lisans Başvurusu · Fen Bilimleri"
              />
            </div>
          </div>

          <div class="form-group">
            <div class="label-row">
              <label for="prof-bio">Hakkımda &amp; Çalışma Motivasyonum</label>
              <span class="char-counter">{{ bio.length }} / 400</span>
            </div>
            <textarea
              id="prof-bio"
              v-model="bio"
              class="form-input bio-textarea"
              rows="4"
              maxlength="400"
              placeholder="Hazırlık süreciniz, çalışma rutininiz veya kendinize hatırlatmak istediğiniz kısa not..."
            ></textarea>
          </div>

          <div class="form-group">
            <label>Günlük Kelime Çalışma Hedefi</label>
            <div class="goal-row">
              <div class="goal-presets">
                <button
                  v-for="preset in dailyGoalPresets"
                  :key="preset"
                  type="button"
                  class="goal-chip"
                  :class="{ active: Number(dailyGoal) === preset }"
                  @click="dailyGoal = preset"
                >
                  {{ preset }} kelime
                </button>
              </div>
              <div class="goal-custom">
                <input
                  v-model.number="dailyGoal"
                  type="number"
                  min="5"
                  max="200"
                  step="1"
                  class="form-input goal-input"
                  aria-label="Günlük kelime hedefi"
                />
                <span class="goal-unit">/ gün</span>
              </div>
            </div>
          </div>

          <div class="form-footer">
            <button type="submit" class="btn btn-primary" :disabled="savingPersonal">
              <AppIcon v-if="!savingPersonal" name="check" :size="15" />
              <span>{{ savingPersonal ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet' }}</span>
            </button>
          </div>
        </form>
      </section>

      <!-- TAB 2: EXAM PROFILE -->
      <section v-else-if="activeTab === 'exam'" class="settings-card glass-card">
        <div class="card-head">
          <div>
            <span class="card-kicker">ÖSYM SINAV PLANI</span>
            <h2>Sınav Hedefi ve Geçmiş Bilgileri</h2>
          </div>
        </div>

        <form @submit.prevent="saveExamSettings" class="settings-form">
          <div class="form-group">
            <label>Sınav Türü</label>
            <div class="choice-grid-2">
              <button
                v-for="exam in EXAM_OPTIONS"
                :key="exam.id"
                type="button"
                class="choice-tile"
                :class="{ active: examGoal === exam.id }"
                @click="examGoal = exam.id"
              >
                <div class="ct-head">
                  <strong>{{ exam.name }}</strong>
                  <span class="ct-radio" :class="{ checked: examGoal === exam.id }">
                    <AppIcon v-if="examGoal === exam.id" name="check" :size="11" :stroke-width="2.6" />
                  </span>
                </div>
                <span>{{ exam.desc }}</span>
              </button>
            </div>
          </div>

          <div v-if="examGoal === 'yokdil'" class="form-group">
            <label>YÖKDİL Alanı</label>
            <div class="choice-grid-3">
              <button
                v-for="field in YOKDIL_FIELDS"
                :key="field.id"
                type="button"
                class="choice-tile compact"
                :class="{ active: examField === field.id }"
                @click="examField = field.id"
              >
                <div class="ct-head">
                  <strong>{{ field.name }}</strong>
                  <span class="ct-radio" :class="{ checked: examField === field.id }">
                    <AppIcon v-if="examField === field.id" name="check" :size="11" :stroke-width="2.6" />
                  </span>
                </div>
                <span>{{ field.desc }}</span>
              </button>
            </div>
          </div>

          <div class="form-group">
            <div class="label-row">
              <label>Hedef Puan</label>
              <span class="mono-meta">En az {{ requiredCorrect }} / 80 doğru gerekir</span>
            </div>
            <div class="target-presets-row">
              <button
                v-for="p in TARGET_SCORE_PRESETS"
                :key="p.score"
                type="button"
                class="score-chip"
                :class="{ active: Number(targetScore) === p.score }"
                @click="targetScore = p.score"
              >
                <strong>{{ p.score }}</strong>
                <span>{{ p.note }}</span>
              </button>
            </div>
          </div>

          <div class="form-group">
            <label>Önceki Sınav Geçmişi</label>
            <div class="seg-toggle">
              <button
                type="button"
                class="seg-opt"
                :class="{ active: !hasTakenExam }"
                @click="hasTakenExam = false"
              >
                İlk kez hazırlanıyorum
              </button>
              <button
                type="button"
                class="seg-opt"
                :class="{ active: hasTakenExam }"
                @click="hasTakenExam = true"
              >
                Daha önce sınava girdim
              </button>
            </div>

            <div v-if="hasTakenExam" class="prev-exam-grid">
              <div class="form-group">
                <label>Girilen Sınav</label>
                <div class="seg-toggle compact">
                  <button
                    type="button"
                    class="seg-opt"
                    :class="{ active: prevExamType === 'yokdil' }"
                    @click="prevExamType = 'yokdil'"
                  >
                    YÖKDİL
                  </button>
                  <button
                    type="button"
                    class="seg-opt"
                    :class="{ active: prevExamType === 'yds' }"
                    @click="prevExamType = 'yds'"
                  >
                    YDS
                  </button>
                </div>
              </div>
              <div class="form-group">
                <label for="pe-correct">Doğru (0–80)</label>
                <input id="pe-correct" v-model="prevExamCorrect" type="number" min="0" max="80" class="form-input" placeholder="48" />
              </div>
              <div class="form-group">
                <label for="pe-wrong">Yanlış (0–80)</label>
                <input id="pe-wrong" v-model="prevExamWrong" type="number" min="0" max="80" class="form-input" placeholder="24" />
              </div>
              <div class="form-group">
                <label for="pe-score">Alınan Puan</label>
                <input
                  id="pe-score"
                  v-model="prevExamScore"
                  type="number"
                  min="0"
                  max="100"
                  step="0.25"
                  class="form-input"
                  placeholder="60"
                  @input="scoreManuallyEdited = true"
                />
              </div>
            </div>
          </div>

          <div class="form-footer">
            <button type="submit" class="btn btn-primary" :disabled="savingExam">
              <AppIcon v-if="!savingExam" name="check" :size="15" />
              <span>{{ savingExam ? 'Güncelleniyor...' : 'Sınav Profilini Kaydet' }}</span>
            </button>
          </div>
        </form>
      </section>

      <!-- TAB 3: SECURITY & APPEARANCE -->
      <div v-else class="security-stack">
        <section class="settings-card glass-card">
          <div class="card-head">
            <div>
              <span class="card-kicker">HESAP KİMLİĞİ</span>
              <h2>E-posta Adresi</h2>
            </div>
          </div>

          <form @submit.prevent="handleEmailUpdate" class="settings-form">
            <div class="grid-2">
              <div class="form-group">
                <label for="em-new">Yeni E-posta Adresi</label>
                <input
                  id="em-new"
                  v-model="newEmail"
                  type="email"
                  class="form-input"
                  placeholder="yeni@email.com"
                  autocomplete="email"
                />
              </div>

              <div class="form-group">
                <label for="em-pw">Mevcut Şifre (Doğrulama)</label>
                <input
                  id="em-pw"
                  v-model="emailPassword"
                  type="password"
                  class="form-input"
                  placeholder="Değişikliği onaylamak için şifreniz"
                  autocomplete="current-password"
                />
              </div>
            </div>

            <p v-if="emailError" class="error-msg" role="alert">{{ emailError }}</p>

            <div class="form-footer">
              <button type="submit" class="btn btn-primary" :disabled="savingEmail">
                <AppIcon v-if="!savingEmail" name="check" :size="15" />
                <span>{{ savingEmail ? 'Güncelleniyor...' : 'E-postayı Güncelle' }}</span>
              </button>
            </div>
          </form>
        </section>

        <section class="settings-card glass-card">
          <div class="card-head">
            <div>
              <span class="card-kicker">HESAP GÜVENLİĞİ</span>
              <h2>Şifre Değiştir</h2>
            </div>
          </div>

          <form @submit.prevent="handlePasswordUpdate" class="settings-form">
            <div class="grid-3">
              <div class="form-group">
                <label for="pw-cur">Mevcut Şifre</label>
                <div class="pw-wrap">
                  <input
                    id="pw-cur"
                    v-model="currentPassword"
                    :type="showCurrentPw ? 'text' : 'password'"
                    class="form-input pw-input"
                    placeholder="••••••••"
                    autocomplete="current-password"
                  />
                  <button type="button" class="pw-eye" @click="showCurrentPw = !showCurrentPw">
                    <AppIcon :name="showCurrentPw ? 'eye-off' : 'eye'" :size="15" />
                  </button>
                </div>
              </div>

              <div class="form-group">
                <label for="pw-new">Yeni Şifre</label>
                <div class="pw-wrap">
                  <input
                    id="pw-new"
                    v-model="newPassword"
                    :type="showNewPw ? 'text' : 'password'"
                    class="form-input pw-input"
                    placeholder="En az 6 karakter"
                    autocomplete="new-password"
                  />
                  <button type="button" class="pw-eye" @click="showNewPw = !showNewPw">
                    <AppIcon :name="showNewPw ? 'eye-off' : 'eye'" :size="15" />
                  </button>
                </div>
              </div>

              <div class="form-group">
                <label for="pw-conf">Yeni Şifre (Tekrar)</label>
                <input
                  id="pw-conf"
                  v-model="confirmPassword"
                  :type="showNewPw ? 'text' : 'password'"
                  class="form-input"
                  placeholder="Şifreyi doğrulayın"
                  autocomplete="new-password"
                />
              </div>
            </div>

            <p v-if="passwordError" class="error-msg" role="alert">{{ passwordError }}</p>

            <div class="form-footer">
              <button type="submit" class="btn btn-primary" :disabled="savingPassword">
                <AppIcon v-if="!savingPassword" name="lock" :size="15" />
                <span>{{ savingPassword ? 'Güncelleniyor...' : 'Şifreyi Güncelle' }}</span>
              </button>
            </div>
          </form>
        </section>

        <section class="settings-card glass-card">
          <div class="card-head">
            <div>
              <span class="card-kicker">ARAYÜZ TERCİHİ</span>
              <h2>Görünüm Teması</h2>
            </div>
          </div>

          <div class="theme-cards">
            <button
              type="button"
              class="theme-card"
              :class="{ active: theme === 'light' }"
              @click="setTheme('light')"
            >
              <div class="tc-preview tc-light">
                <div class="tc-bar"></div>
                <div class="tc-lines"><span></span><span></span></div>
              </div>
              <div class="tc-meta">
                <AppIcon name="sun" :size="15" />
                <strong>Açık Tema</strong>
              </div>
            </button>

            <button
              type="button"
              class="theme-card"
              :class="{ active: theme === 'dark' }"
              @click="setTheme('dark')"
            >
              <div class="tc-preview tc-dark">
                <div class="tc-bar"></div>
                <div class="tc-lines"><span></span><span></span></div>
              </div>
              <div class="tc-meta">
                <AppIcon name="moon" :size="15" />
                <strong>Koyu Tema</strong>
              </div>
            </button>
          </div>

          <div class="session-footer">
            <div class="sf-text">
              <strong>Verilerimi Yedekle (JSON)</strong>
              <span>Profil bilgileriniz, tüm defter bölümleriniz ve kelimeleriniz tek dosyada indirilir.</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" :disabled="exportingData" @click="exportAccountBackup">
              <AppIcon name="download" :size="14" />
              <span>{{ exportingData ? 'Hazırlanıyor...' : 'Yedeği İndir' }}</span>
            </button>
          </div>

          <div class="session-footer">
            <div class="sf-text">
              <strong>Oturumu Kapat</strong>
              <span>Bu tarayıcıdaki aktif oturumunuzu sonlandırır.</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" @click="logout">
              <AppIcon name="logout" :size="14" />
              <span>Çıkış Yap</span>
            </button>
          </div>

          <div class="session-footer danger-row">
            <div class="sf-text">
              <strong>Hesabı Kalıcı Olarak Sil</strong>
              <span>Hesabınız, tüm kelime defterleriniz ve çalışma geçmişiniz geri döndürülemez biçimde silinir.</span>
            </div>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              @click="showDeleteModal = true; deletePassword = ''; deleteError = ''"
            >
              <AppIcon name="trash" :size="14" />
              <span>Hesabı Sil</span>
            </button>
          </div>
        </section>
      </div>
    </div>

    <!-- Delete Account Confirmation Modal -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showDeleteModal" class="modal-overlay" @click.self="!deletingAccount && (showDeleteModal = false)">
          <div class="modal-frame" role="dialog" aria-modal="true">
            <div class="modal-box">
              <div class="modal-head">
                <div>
                  <span class="card-kicker">KALICI İŞLEM</span>
                  <h2>Hesabınızı Silmek İstediğinize Emin misiniz?</h2>
                </div>
                <button
                  type="button"
                  class="modal-x"
                  aria-label="Kapat"
                  :disabled="deletingAccount"
                  @click="showDeleteModal = false"
                >
                  <AppIcon name="x" :size="17" />
                </button>
              </div>
              <p class="modal-desc">
                Bu işlem geri alınamaz. Tüm defter bölümleriniz, kelimeleriniz ve ilerleme kayıtlarınız kalıcı olarak silinecektir. Devam etmek için şifrenizi doğrulayın.
              </p>
              <form @submit.prevent="confirmDeleteAccount" class="modal-form">
                <div class="form-group">
                  <label for="del-pw">Mevcut Şifre</label>
                  <input
                    id="del-pw"
                    v-model="deletePassword"
                    type="password"
                    class="form-input"
                    placeholder="Şifrenizi girin"
                    autocomplete="current-password"
                    required
                  />
                </div>
                <p v-if="deleteError" class="error-msg" role="alert">{{ deleteError }}</p>
                <div class="modal-actions">
                  <button
                    type="button"
                    class="btn btn-ghost"
                    :disabled="deletingAccount"
                    @click="showDeleteModal = false"
                  >
                    Vazgeç
                  </button>
                  <button type="submit" class="btn btn-danger-solid" :disabled="deletingAccount">
                    {{ deletingAccount ? 'Siliniyor...' : 'Hesabı Kalıcı Sil' }}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.profile-content {
  padding: 2.25rem 1.5rem 5rem;
  max-width: 960px;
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
  margin-left: auto;
}

/* Profile Hero */
.profile-hero {
  padding: 1.85rem;
  margin-bottom: 1.5rem;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 2rem;
  flex-wrap: wrap;
}

.hero-left {
  display: flex;
  align-items: flex-start;
  gap: 1.45rem;
  flex: 1;
  min-width: 280px;
}

.avatar-shell {
  padding: 4px;
  border-radius: 22px;
  border: 1px solid var(--border-strong);
  background: var(--bg-primary);
  flex-shrink: 0;
}

.avatar-btn {
  position: relative;
  width: 92px;
  height: 92px;
  border-radius: 18px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(155deg, #1e293b 0%, #0b1120 100%);
  color: #ffffff;
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.avatar-monogram {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.avatar-overlay {
  position: absolute;
  inset: 0;
  background: rgba(9, 11, 16, 0.72);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  font-size: 0.72rem;
  font-weight: 600;
  opacity: 0;
  transition: opacity 0.16s ease;
}

.avatar-btn:hover .avatar-overlay,
.avatar-btn:focus-visible .avatar-overlay {
  opacity: 1;
}

.hidden-file-input {
  display: none;
}

.hero-identity {
  flex: 1;
  min-width: 0;
}

.hero-meta-row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
  margin-bottom: 0.35rem;
}

.hero-kicker {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--text-primary);
  background: var(--bg-primary);
  border: 1px solid var(--border);
  padding: 0.18rem 0.55rem;
  border-radius: 6px;
}

.hero-since {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.hero-identity h1 {
  font-size: 1.6rem;
  font-weight: 800;
  line-height: 1.2;
}

.hero-email {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin-top: 0.15rem;
}

.hero-study-note {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-top: 0.55rem;
}

.hero-bio {
  font-size: 0.86rem;
  font-style: italic;
  color: var(--text-secondary);
  margin-top: 0.4rem;
  line-height: 1.55;
  max-width: 520px;
}

.avatar-quick-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.9rem;
  flex-wrap: wrap;
}

.remove-photo-btn:hover {
  color: var(--error);
  border-color: rgba(239, 68, 68, 0.35);
}

.hero-stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(118px, 1fr));
  gap: 0.65rem;
  min-width: 250px;
}

.hero-stat-tile {
  padding: 0.85rem 1rem;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.hs-val {
  font-family: var(--font-mono);
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.hs-lbl {
  font-size: 0.75rem;
  color: var(--text-muted);
  font-weight: 600;
}

/* Tabs */
.profile-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border-radius: 11px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  margin-bottom: 1.25rem;
  flex-wrap: wrap;
}

.ptab-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.55rem 0.95rem;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.85rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.ptab-btn:hover {
  color: var(--text-primary);
}

.ptab-btn.active {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.16);
}

/* Settings Cards */
.security-stack {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.settings-card {
  padding: 1.75rem;
}

.card-head {
  margin-bottom: 1.35rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}

.card-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.25rem;
}

.card-head h2 {
  font-size: 1.2rem;
  font-weight: 800;
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.9rem;
}

.label-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}

.char-counter,
.mono-meta {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  color: var(--text-muted);
}

.bio-textarea {
  resize: vertical;
  min-height: 96px;
}

.goal-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.goal-presets {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.goal-chip {
  padding: 0.5rem 0.88rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.goal-chip:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.goal-chip.active {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-text);
  border-color: var(--btn-primary-border);
}

.goal-custom {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
}

.goal-input {
  width: 82px;
  text-align: center;
  font-family: var(--font-mono);
  font-weight: 700;
  padding: 0.48rem 0.6rem;
}

.goal-unit {
  font-size: 0.82rem;
  color: var(--text-muted);
  font-weight: 600;
}

.choice-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
}

.choice-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.8rem;
}

.choice-tile {
  padding: 1rem 1.1rem;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  text-align: left;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  transition: all 0.16s ease;
}

.choice-tile:hover {
  border-color: var(--border-strong);
}

.choice-tile.active {
  border-color: var(--text-primary);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.ct-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.ct-head strong {
  font-size: 0.96rem;
}

.choice-tile > span {
  font-size: 0.8rem;
  color: var(--text-secondary);
  line-height: 1.45;
}

.ct-radio {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ct-radio.checked {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-border);
  color: var(--btn-primary-text);
}

.target-presets-row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.5rem;
}

.score-chip {
  padding: 0.55rem 0.4rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.12rem;
  transition: all 0.15s ease;
}

.score-chip strong {
  font-family: var(--font-mono);
  font-size: 0.95rem;
  color: var(--text-primary);
}

.score-chip span {
  font-size: 0.67rem;
  color: var(--text-muted);
  text-align: center;
}

.score-chip.active {
  background: var(--btn-primary-bg);
  border-color: var(--btn-primary-border);
}

.score-chip.active strong,
.score-chip.active span {
  color: var(--btn-primary-text);
}

.seg-toggle {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  align-self: flex-start;
}

.seg-opt {
  padding: 0.45rem 0.9rem;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.84rem;
  font-weight: 600;
  transition: all 0.15s ease;
}

.seg-opt.active {
  background: var(--bg-elevated);
  color: var(--text-primary);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.14);
}

.prev-exam-grid {
  display: grid;
  grid-template-columns: auto repeat(3, minmax(0, 1fr));
  gap: 0.85rem;
  margin-top: 0.85rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
  align-items: end;
}

.pw-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.pw-input {
  width: 100%;
  padding-right: 2.5rem;
}

.pw-eye {
  position: absolute;
  right: 0.7rem;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  padding: 0.2rem;
}

.pw-eye:hover {
  color: var(--text-primary);
}

.form-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 0.75rem;
  border-top: 1px solid var(--border);
}

/* Theme Cards */
.theme-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.theme-card {
  padding: 0.95rem;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  text-align: left;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  transition: all 0.16s ease;
}

.theme-card.active {
  border-color: var(--text-primary);
  box-shadow: 0 0 0 1px var(--text-primary);
}

.tc-preview {
  height: 76px;
  border-radius: 8px;
  padding: 0.7rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  border: 1px solid rgba(148, 163, 184, 0.22);
}

.tc-light {
  background: #f7f8fa;
}

.tc-light .tc-bar {
  height: 12px;
  width: 45%;
  border-radius: 4px;
  background: #0f172a;
}

.tc-light .tc-lines span {
  display: block;
  height: 7px;
  border-radius: 4px;
  background: #cbd5e1;
  margin-bottom: 5px;
}

.tc-light .tc-lines span:last-child {
  width: 72%;
}

.tc-dark {
  background: #090b10;
}

.tc-dark .tc-bar {
  height: 12px;
  width: 45%;
  border-radius: 4px;
  background: #f8fafc;
}

.tc-dark .tc-lines span {
  display: block;
  height: 7px;
  border-radius: 4px;
  background: #1e293b;
  margin-bottom: 5px;
}

.tc-dark .tc-lines span:last-child {
  width: 72%;
}

.tc-meta {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.88rem;
}

.session-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-top: 1.1rem;
  margin-top: 1.1rem;
  border-top: 1px solid var(--border);
  flex-wrap: wrap;
}

.session-footer:first-of-type {
  margin-top: 0;
}

.danger-row .sf-text strong {
  color: var(--text-primary);
}

.sf-text strong {
  display: block;
  font-size: 0.92rem;
}

.sf-text span {
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2200;
  background: rgba(6, 9, 15, 0.72);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.modal-frame {
  width: 100%;
  max-width: 480px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow: 0 28px 70px -16px rgba(0, 0, 0, 0.6);
}

[data-theme="light"] .modal-frame {
  background: rgba(255, 255, 255, 0.82);
  border-color: rgba(15, 23, 42, 0.14);
}

.modal-box {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 1.6rem 1.7rem;
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}

.modal-head h2 {
  font-size: 1.18rem;
  font-weight: 800;
}

.modal-x {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.modal-desc {
  font-size: 0.88rem;
  color: var(--text-secondary);
  line-height: 1.55;
  margin-bottom: 1.15rem;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
}

@media (max-width: 768px) {
  .profile-content {
    padding: 1.35rem 1rem 5.5rem;
  }

  .profile-hero {
    padding: 1.35rem;
    gap: 1.35rem;
  }

  .hero-left {
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    width: 100%;
  }

  .hero-stats-grid {
    width: 100%;
    min-width: 0;
  }

  .profile-tabs {
    display: flex;
    width: 100%;
  }

  .ptab-btn {
    flex: 1 1 auto;
    justify-content: center;
    font-size: 0.8rem;
    padding: 0.5rem 0.65rem;
  }

  .settings-card {
    padding: 1.3rem;
  }

  .grid-2,
  .grid-3,
  .choice-grid-2,
  .choice-grid-3,
  .prev-exam-grid,
  .theme-cards {
    grid-template-columns: 1fr;
  }

  .target-presets-row {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .form-footer .btn {
    width: 100%;
  }

  .session-footer .btn {
    width: 100%;
  }
}
</style>
