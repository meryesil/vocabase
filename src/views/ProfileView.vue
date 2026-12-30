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

const activeTab = ref('personal') // 'personal' | 'exam' | 'security' | 'preferences'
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

const NAV_ITEMS = [
  { id: 'personal', label: 'Kişisel Profil', icon: 'user' },
  { id: 'exam', label: 'Sınav & Hedef', icon: 'graduation' },
  { id: 'security', label: 'Güvenlik', icon: 'lock' },
  { id: 'preferences', label: 'Görünüm & Veri', icon: 'sliders' },
]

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

const newPwHasMinLen = computed(() => newPassword.value.length >= 8)
const newPwHasLetter = computed(() => /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(newPassword.value))
const newPwHasDigit = computed(() => /\d/.test(newPassword.value))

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
  if (!newPwHasMinLen.value) {
    passwordError.value = 'Yeni şifre en az 8 karakter olmalıdır.'
    return
  }
  if (!newPwHasLetter.value || !newPwHasDigit.value) {
    passwordError.value = 'Yeni şifre en az bir harf ve bir rakam içermelidir.'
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
      <!-- UNIFIED HORIZONTAL ACCOUNT HEADER -->
      <section class="account-hero glass-card">
        <div class="ah-left">
          <div class="avatar-box">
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
                <AppIcon name="camera" :size="16" />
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

          <div class="ah-identity">
            <div class="ah-name-row">
              <h1>{{ auth.user?.display_name }}</h1>
              <span v-if="currentExamSummary" class="ah-exam-pill">{{ currentExamSummary }}</span>
            </div>
            <p class="ah-meta">
              <span>{{ auth.user?.email }}</span>
              <template v-if="memberSince">
                <span class="ah-dot">·</span>
                <span>Üyelik: {{ memberSince }}</span>
              </template>
            </p>
            <div class="ah-photo-actions">
              <button
                type="button"
                class="ah-link-btn"
                :disabled="uploadingAvatar"
                @click="triggerAvatarPicker"
              >
                <AppIcon name="camera" :size="12" />
                <span>{{ auth.user?.avatar_url ? 'Fotoğrafı Değiştir' : 'Fotoğraf Yükle' }}</span>
              </button>
              <button
                v-if="auth.user?.avatar_url"
                type="button"
                class="ah-link-btn danger"
                :disabled="uploadingAvatar"
                @click="removeAvatar"
              >
                <span>Kaldır</span>
              </button>
            </div>
          </div>
        </div>

        <div class="ah-stats">
          <div class="ahs-item">
            <span class="ahs-val">{{ vocab.stats?.totalWords ?? 0 }}</span>
            <span class="ahs-lbl">Kelime</span>
          </div>
          <div class="ahs-item">
            <span class="ahs-val">{{ vocab.stats?.learned ?? 0 }}</span>
            <span class="ahs-lbl">Öğrenilen</span>
          </div>
          <div class="ahs-item">
            <span class="ahs-val">{{ vocab.stats?.sectionCount ?? 0 }}</span>
            <span class="ahs-lbl">Bölüm</span>
          </div>
          <div class="ahs-item">
            <span class="ahs-val">{{ auth.user?.daily_goal || 15 }}</span>
            <span class="ahs-lbl">Günlük</span>
          </div>
        </div>
      </section>

      <!-- CLEAN HORIZONTAL UNDERLINE TAB BAR -->
      <nav class="tab-bar" role="tablist" aria-label="Profil Ayar Sekmeleri">
        <button
          v-for="item in NAV_ITEMS"
          :key="item.id"
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === item.id }"
          :aria-selected="activeTab === item.id"
          @click="activeTab = item.id"
        >
          <AppIcon :name="item.icon" :size="15" />
          <span>{{ item.label }}</span>
        </button>
      </nav>

      <!-- SINGLE SERENE HORIZONTAL-ROW SETTINGS SHEET -->
      <main class="settings-sheet glass-card">
        <!-- TAB 1: PERSONAL PROFILE -->
        <form v-if="activeTab === 'personal'" @submit.prevent="savePersonalProfile" class="sheet-body">
          <div class="setting-row">
            <div class="sr-label">
              <h3>Kimlik Bilgileri</h3>
              <p>Uygulama genelinde görünen adınız ve çalışma amacınız.</p>
            </div>
            <div class="sr-control grid-2">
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
                <label for="prof-note">Akademik Amaç / Kurum</label>
                <input
                  id="prof-note"
                  v-model="studyNote"
                  class="form-input"
                  maxlength="160"
                  placeholder="Örn: Yüksek Lisans · Fen Bilimleri"
                />
              </div>
            </div>
          </div>

          <div class="setting-row">
            <div class="sr-label">
              <h3>Hakkımda Notu</h3>
              <p>Hazırlık süreciniz veya kendinize hatırlatmak istediğiniz kısa bir not.</p>
            </div>
            <div class="sr-control">
              <div class="form-group">
                <div class="label-row">
                  <label for="prof-bio">Kısa Açıklama</label>
                  <span class="char-counter">{{ bio.length }} / 400</span>
                </div>
                <textarea
                  id="prof-bio"
                  v-model="bio"
                  class="form-input bio-textarea"
                  rows="3"
                  maxlength="400"
                  placeholder="Çalışma rutininiz veya motivasyon notunuz..."
                ></textarea>
              </div>
            </div>
          </div>

          <div class="setting-row">
            <div class="sr-label">
              <h3>Günlük Kelime Hedefi</h3>
              <p>Her gün tekrar etmek istediğiniz hedef kelime sayısı.</p>
            </div>
            <div class="sr-control">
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
          </div>

          <div class="sheet-footer">
            <button type="submit" class="btn btn-primary" :disabled="savingPersonal">
              <AppIcon v-if="!savingPersonal" name="check" :size="15" />
              <span>{{ savingPersonal ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet' }}</span>
            </button>
          </div>
        </form>

        <!-- TAB 2: EXAM PROFILE -->
        <form v-else-if="activeTab === 'exam'" @submit.prevent="saveExamSettings" class="sheet-body">
          <div class="setting-row">
            <div class="sr-label">
              <h3>Sınav Türü</h3>
              <p>Ana ekrandaki ÖSYM sayacı seçtiğiniz sınava göre hesaplanır.</p>
            </div>
            <div class="sr-control">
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
          </div>

          <div v-if="examGoal === 'yokdil'" class="setting-row">
            <div class="sr-label">
              <h3>YÖKDİL Alanı</h3>
              <p>Hazır kelime paketleri seçtiğiniz alana göre önceliklendirilir.</p>
            </div>
            <div class="sr-control">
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
          </div>

          <div class="setting-row">
            <div class="sr-label">
              <h3>Hedef Puan</h3>
              <p><strong>{{ targetScore }} puan</strong> için en az <strong>{{ requiredCorrect }} / 80 doğru</strong> gerekir.</p>
            </div>
            <div class="sr-control">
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
          </div>

          <div class="setting-row">
            <div class="sr-label">
              <h3>Önceki Sınav Geçmişi</h3>
              <p>Hedefe kalan puan farkını hesaplamak için kullanılır.</p>
            </div>
            <div class="sr-control stack-sm">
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
                  <label for="pe-correct">Doğru</label>
                  <input id="pe-correct" v-model="prevExamCorrect" type="number" min="0" max="80" class="form-input" placeholder="48" />
                </div>
                <div class="form-group">
                  <label for="pe-wrong">Yanlış</label>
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
          </div>

          <div class="sheet-footer">
            <button type="submit" class="btn btn-primary" :disabled="savingExam">
              <AppIcon v-if="!savingExam" name="check" :size="15" />
              <span>{{ savingExam ? 'Güncelleniyor...' : 'Sınav Profilini Kaydet' }}</span>
            </button>
          </div>
        </form>

        <!-- TAB 3: ACCOUNT SECURITY -->
        <div v-else-if="activeTab === 'security'" class="sheet-body">
          <form @submit.prevent="handleEmailUpdate" class="setting-row">
            <div class="sr-label">
              <h3>E-posta Adresi</h3>
              <p>Giriş adresinizi değiştirmek için mevcut şifrenizi doğrulayın.</p>
            </div>
            <div class="sr-control stack-sm">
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
                  <label for="em-pw">Mevcut Şifre</label>
                  <input
                    id="em-pw"
                    v-model="emailPassword"
                    type="password"
                    class="form-input"
                    placeholder="Onay için şifreniz"
                    autocomplete="current-password"
                  />
                </div>
              </div>
              <p v-if="emailError" class="error-msg" role="alert">{{ emailError }}</p>
              <div class="inline-submit">
                <button type="submit" class="btn btn-primary btn-sm" :disabled="savingEmail">
                  <AppIcon v-if="!savingEmail" name="check" :size="14" />
                  <span>{{ savingEmail ? 'Güncelleniyor...' : 'E-postayı Güncelle' }}</span>
                </button>
              </div>
            </div>
          </form>

          <form @submit.prevent="handlePasswordUpdate" class="setting-row">
            <div class="sr-label">
              <h3>Şifre Değiştir</h3>
              <p>En az 8 karakter, en az 1 harf ve 1 rakam içermelidir.</p>
            </div>
            <div class="sr-control stack-sm">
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
                      placeholder="Yeni şifreniz"
                      autocomplete="new-password"
                    />
                    <button type="button" class="pw-eye" @click="showNewPw = !showNewPw">
                      <AppIcon :name="showNewPw ? 'eye-off' : 'eye'" :size="15" />
                    </button>
                  </div>
                </div>

                <div class="form-group">
                  <label for="pw-conf">Yeni Şifre Tekrarı</label>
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

              <div class="pw-rules" aria-label="Şifre kuralları">
                <span class="pw-rule" :class="{ ok: newPwHasMinLen }">
                  <AppIcon name="check" :size="12" :stroke-width="2.6" />
                  <span>En az 8 karakter</span>
                </span>
                <span class="pw-rule" :class="{ ok: newPwHasLetter }">
                  <AppIcon name="check" :size="12" :stroke-width="2.6" />
                  <span>En az 1 harf</span>
                </span>
                <span class="pw-rule" :class="{ ok: newPwHasDigit }">
                  <AppIcon name="check" :size="12" :stroke-width="2.6" />
                  <span>En az 1 rakam</span>
                </span>
              </div>

              <p v-if="passwordError" class="error-msg" role="alert">{{ passwordError }}</p>
              <div class="inline-submit">
                <button type="submit" class="btn btn-primary btn-sm" :disabled="savingPassword">
                  <AppIcon v-if="!savingPassword" name="lock" :size="14" />
                  <span>{{ savingPassword ? 'Güncelleniyor...' : 'Şifreyi Güncelle' }}</span>
                </button>
              </div>
            </div>
          </form>
        </div>

        <!-- TAB 4: APPEARANCE & DATA -->
        <div v-else class="sheet-body">
          <div class="setting-row">
            <div class="sr-label">
              <h3>Görünüm Teması</h3>
              <p>Üst menüdeki tema anahtarıyla anlık senkronize çalışır.</p>
            </div>
            <div class="sr-control">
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
            </div>
          </div>

          <div class="setting-row">
            <div class="sr-label">
              <h3>Veri Yedekleme</h3>
              <p>Profilinizi, tüm bölümlerinizi ve kelimelerinizi JSON olarak indirin.</p>
            </div>
            <div class="sr-control action-align">
              <button type="button" class="btn btn-ghost btn-sm" :disabled="exportingData" @click="exportAccountBackup">
                <AppIcon name="download" :size="14" />
                <span>{{ exportingData ? 'Hazırlanıyor...' : 'JSON Yedeği İndir' }}</span>
              </button>
            </div>
          </div>

          <div class="setting-row">
            <div class="sr-label">
              <h3>Oturum Yönetimi</h3>
              <p>Bu tarayıcıdaki aktif oturumunuzu güvenli biçimde kapatın.</p>
            </div>
            <div class="sr-control action-align">
              <button type="button" class="btn btn-ghost btn-sm" @click="logout">
                <AppIcon name="logout" :size="14" />
                <span>Oturumu Kapat</span>
              </button>
            </div>
          </div>

          <div class="setting-row danger-row">
            <div class="sr-label">
              <h3>Hesabı Kalıcı Sil</h3>
              <p>Hesabınız, tüm kelime defterleriniz, ders notlarınız ve ekli dosyalarınız kalıcı olarak silinir.</p>
            </div>
            <div class="sr-control action-align">
              <button
                type="button"
                class="btn btn-danger-outline btn-sm"
                @click="showDeleteModal = true; deletePassword = ''; deleteError = ''"
              >
                <AppIcon name="trash" :size="14" />
                <span>Hesabı Sil</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>

    <!-- Delete Account Confirmation Modal -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showDeleteModal" class="modal-overlay" @click.self="!deletingAccount && (showDeleteModal = false)">
          <div class="modal-frame" role="dialog" aria-modal="true">
            <div class="modal-box">
              <div class="modal-head">
                <div>
                  <span class="modal-kicker">KALICI İŞLEM</span>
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
                Bu işlem geri alınamaz. Tüm defter bölümleriniz, kelimeleriniz, ders notlarınız ve ekli dosyalarınız kalıcı olarak silinecektir. Devam etmek için şifrenizi doğrulayın.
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
  padding: 2rem 1.5rem 5rem;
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
  border-left: 3px solid #163a2c;
  color: var(--text-primary);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
  max-width: min(440px, calc(100vw - 32px));
}

.toast-banner.error {
  border-left-color: #8e3535;
}

.toast-close {
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  margin-left: auto;
}

/* UNIFIED HORIZONTAL ACCOUNT HERO */
.account-hero {
  padding: 1.45rem 1.65rem;
  border-top: 3px solid #162922;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  flex-wrap: wrap;
  margin-bottom: 1.5rem;
}

[data-theme="dark"] .account-hero {
  border-top-color: #d6c8ae;
}

.ah-left {
  display: flex;
  align-items: center;
  gap: 1.15rem;
  min-width: 0;
}

.avatar-box {
  flex-shrink: 0;
}

.avatar-btn {
  position: relative;
  width: 78px;
  height: 78px;
  border-radius: 17px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(155deg, #1b3128 0%, #101d18 100%);
  border: 1px solid var(--border-strong);
  color: #f6f4ee;
  box-shadow: 0 8px 20px -10px rgba(16, 29, 24, 0.35);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.avatar-monogram {
  font-family: var(--font-display);
  font-size: 1.5rem;
  font-weight: 800;
}

.avatar-overlay {
  position: absolute;
  inset: 0;
  background: rgba(12, 12, 14, 0.68);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.avatar-btn:hover .avatar-overlay,
.avatar-btn:focus-visible .avatar-overlay {
  opacity: 1;
}

.hidden-file-input {
  display: none;
}

.ah-identity {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.ah-name-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.ah-name-row h1 {
  font-size: 1.3rem;
  font-weight: 800;
  line-height: 1.2;
}

.ah-exam-pill {
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  padding: 0.2rem 0.62rem;
  border-radius: 7px;
}

.ah-meta {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.ah-dot {
  color: var(--border-strong);
}

.ah-photo-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.2rem;
}

.ah-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  background: transparent;
  padding: 0;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-secondary);
  transition: color 0.14s ease;
}

.ah-link-btn:hover {
  color: var(--text-primary);
}

.ah-link-btn.danger:hover {
  color: #8e3535;
}

[data-theme="dark"] .ah-link-btn.danger:hover {
  color: #dca0a0;
}

.ah-stats {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  padding-left: 1.35rem;
  border-left: 1px solid var(--border);
}

.ahs-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 48px;
}

.ahs-val {
  font-family: var(--font-mono);
  font-size: 1.12rem;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.ahs-lbl {
  font-size: 0.71rem;
  color: var(--text-muted);
  margin-top: 0.12rem;
}

/* CLEAN HORIZONTAL UNDERLINE TAB BAR */
.tab-bar {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  border-bottom: 1px solid var(--border);
  margin-bottom: 1.5rem;
  overflow-x: auto;
}

.tab-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.72rem 0.95rem;
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-display);
  font-size: 0.86rem;
  font-weight: 600;
  white-space: nowrap;
  transition: color 0.15s ease;
}

.tab-btn:hover {
  color: var(--text-primary);
}

.tab-btn.active {
  color: var(--text-primary);
}

.tab-btn.active::after {
  content: '';
  position: absolute;
  left: 0.5rem;
  right: 0.5rem;
  bottom: -1px;
  height: 2px;
  border-radius: 99px;
  background: #162922;
}

[data-theme="dark"] .tab-btn.active::after {
  background: #d6c8ae;
}

/* HORIZONTAL-ROW SETTINGS SHEET */
.settings-sheet {
  overflow: hidden;
}

.sheet-body {
  display: flex;
  flex-direction: column;
}

.setting-row {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 1.75rem;
  padding: 1.55rem 1.75rem;
  border-bottom: 1px solid var(--border);
  align-items: start;
}

.setting-row:last-of-type {
  border-bottom: none;
}

.sr-label h3 {
  font-size: 0.94rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.25rem;
}

.sr-label p {
  font-size: 0.81rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

.sr-label strong {
  color: var(--text-primary);
}

.sr-control {
  min-width: 0;
}

.stack-sm {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.action-align {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.sheet-footer {
  display: flex;
  justify-content: flex-end;
  padding: 1.15rem 1.75rem;
  background: var(--bg-primary);
  border-top: 1px solid var(--border);
}

.inline-submit {
  display: flex;
  justify-content: flex-end;
}

.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.8rem;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.char-counter {
  font-family: var(--font-mono);
  font-size: 0.71rem;
  color: var(--text-muted);
}

.bio-textarea {
  resize: vertical;
  min-height: 86px;
}

/* Daily Goal Row */
.goal-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.goal-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.goal-chip {
  padding: 0.44rem 0.78rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 0.77rem;
  font-weight: 600;
  transition: all 0.14s ease;
}

.goal-chip:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.goal-chip.active {
  background: #162922;
  border-color: #162922;
  color: #f6f4ee;
}

[data-theme="dark"] .goal-chip.active {
  background: #ece4d5;
  border-color: #ece4d5;
  color: #14241e;
}

.goal-custom {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}

.goal-input {
  width: 74px;
  text-align: center;
  font-family: var(--font-mono);
  font-weight: 700;
  padding: 0.42rem 0.5rem;
}

.goal-unit {
  font-size: 0.78rem;
  color: var(--text-muted);
}

/* Exam Choice Tiles */
.choice-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.choice-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
}

.choice-tile {
  padding: 0.9rem 1rem;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}

.choice-tile:hover {
  border-color: var(--border-strong);
}

.choice-tile.active {
  border-color: #162922;
  background: var(--bg-elevated);
  box-shadow: 0 0 0 1px #162922;
}

[data-theme="dark"] .choice-tile.active {
  border-color: #d6c8ae;
  box-shadow: 0 0 0 1px #d6c8ae;
}

.ct-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.choice-tile strong {
  font-size: 0.9rem;
  color: var(--text-primary);
}

.choice-tile span {
  font-size: 0.76rem;
  color: var(--text-secondary);
  line-height: 1.42;
}

.ct-radio {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #f6f4ee;
  flex-shrink: 0;
}

.ct-radio.checked {
  background: #162922;
  border-color: #162922;
}

[data-theme="dark"] .ct-radio.checked {
  background: #ece4d5;
  border-color: #ece4d5;
  color: #14241e;
}

.target-presets-row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.45rem;
}

.score-chip {
  padding: 0.52rem 0.35rem;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
  transition: all 0.14s ease;
}

.score-chip strong {
  font-family: var(--font-mono);
  font-size: 0.9rem;
  color: var(--text-primary);
}

.score-chip span {
  font-size: 0.65rem;
  color: var(--text-muted);
  text-align: center;
}

.score-chip.active {
  background: #162922;
  border-color: #162922;
}

.score-chip.active strong,
.score-chip.active span {
  color: #f6f4ee;
}

[data-theme="dark"] .score-chip.active {
  background: #ece4d5;
  border-color: #ece4d5;
}

[data-theme="dark"] .score-chip.active strong,
[data-theme="dark"] .score-chip.active span {
  color: #14241e;
}

.seg-toggle {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  gap: 2px;
  align-self: flex-start;
}

.seg-opt {
  padding: 0.42rem 0.85rem;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  transition: all 0.14s ease;
}

.seg-opt.active {
  background: var(--bg-elevated);
  color: var(--text-primary);
  box-shadow: inset 0 0 0 1px var(--border-strong);
}

.prev-exam-grid {
  display: grid;
  grid-template-columns: auto repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  align-items: end;
}

/* Password Rules */
.pw-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.pw-input {
  width: 100%;
  padding-right: 2.4rem !important;
}

.pw-eye {
  position: absolute;
  right: 0.55rem;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  padding: 0.25rem;
}

.pw-eye:hover {
  color: var(--text-primary);
}

.pw-rules {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.pw-rule {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  font-size: 0.73rem;
  font-weight: 600;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.pw-rule.ok {
  color: #163a2c;
  border-color: rgba(22, 58, 44, 0.3);
  background: rgba(22, 58, 44, 0.06);
}

[data-theme="dark"] .pw-rule.ok {
  color: #a9cebc;
  border-color: rgba(142, 184, 163, 0.3);
  background: rgba(142, 184, 163, 0.1);
}

.error-msg {
  padding: 0.68rem 0.9rem;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  border-left: 3px solid #8e3535;
  color: var(--text-primary);
  font-size: 0.83rem;
}

/* Theme Cards */
.theme-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem;
  max-width: 440px;
}

.theme-card {
  padding: 0.85rem;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--bg-primary);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  text-align: left;
  color: var(--text-primary);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.theme-card.active {
  border-color: #162922;
  box-shadow: 0 0 0 1px #162922;
}

[data-theme="dark"] .theme-card.active {
  border-color: #d6c8ae;
  box-shadow: 0 0 0 1px #d6c8ae;
}

.tc-preview {
  height: 62px;
  border-radius: 8px;
  padding: 0.6rem;
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.tc-light {
  background: #f6f6f7;
}

.tc-light .tc-bar {
  height: 10px;
  width: 45%;
  border-radius: 4px;
  background: #162922;
}

.tc-light .tc-lines span {
  display: block;
  height: 6px;
  border-radius: 4px;
  background: #d4d4d8;
  margin-bottom: 5px;
}

.tc-light .tc-lines span:last-child {
  width: 70%;
  margin-bottom: 0;
}

.tc-dark {
  background: #0c0c0e;
}

.tc-dark .tc-bar {
  height: 10px;
  width: 45%;
  border-radius: 4px;
  background: #e4e4e7;
}

.tc-dark .tc-lines span {
  display: block;
  height: 6px;
  border-radius: 4px;
  background: #232328;
  margin-bottom: 5px;
}

.tc-dark .tc-lines span:last-child {
  width: 70%;
  margin-bottom: 0;
}

.tc-meta {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.85rem;
}

.btn-danger-outline {
  background: transparent;
  border: 1px solid rgba(142, 53, 53, 0.36);
  color: #8e3535;
}

.btn-danger-outline:hover {
  background: rgba(142, 53, 53, 0.08);
  border-color: #8e3535;
}

[data-theme="dark"] .btn-danger-outline {
  color: #dca0a0;
  border-color: rgba(201, 123, 123, 0.36);
}

.btn-danger-solid {
  background: #8e3535;
  color: #ffffff;
  border: 1px solid #7a2c2c;
}

.btn-danger-solid:hover {
  background: #772a2a;
}

/* Delete Modal */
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

.modal-kicker {
  display: block;
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.25rem;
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

@media (max-width: 820px) {
  .ah-stats {
    width: 100%;
    padding-left: 0;
    padding-top: 1rem;
    border-left: none;
    border-top: 1px solid var(--border);
    justify-content: space-between;
  }

  .setting-row {
    grid-template-columns: 1fr;
    gap: 1rem;
    padding: 1.35rem 1.25rem;
  }

  .action-align {
    justify-content: flex-start;
  }

  .prev-exam-grid {
    grid-template-columns: 1fr 1fr;
  }
}

@media (max-width: 640px) {
  .profile-content {
    padding: 1.35rem 1rem 5.5rem;
  }

  .account-hero {
    padding: 1.15rem;
  }

  .ah-left {
    align-items: flex-start;
    gap: 0.9rem;
    width: 100%;
  }

  .avatar-btn {
    width: 62px;
    height: 62px;
    border-radius: 14px;
  }

  .avatar-monogram {
    font-size: 1.22rem;
  }

  .ah-name-row h1 {
    font-size: 1.15rem;
  }

  .ah-meta {
    word-break: break-word;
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

  .sheet-footer {
    padding: 1rem 1.25rem;
  }

  .sheet-footer .btn {
    width: 100%;
  }
}
</style>
