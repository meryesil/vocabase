<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { api } from '@/api/client.js'
import { useStudyTimerStore, getLocalTodayIso } from '@/stores/studyTimer.js'
import AppNavbar from '@/components/AppNavbar.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'
import { confirmDialog } from '@/composables/useConfirm.js'

const studyTimer = useStudyTimerStore()

const NOTE_CATEGORIES = [
  'Ders Kaydı',
  'Gramer Notu',
  'Okuma / Paragraf',
  'Kelime Tekrarı',
  'Deneme Analizi',
  'Genel Etüt',
]

const categoryFilterOptions = [
  { value: '', label: 'Tüm Kategoriler' },
  ...NOTE_CATEGORIES.map((c) => ({ value: c, label: c })),
]

const categorySelectOptions = NOTE_CATEGORIES.map((c) => ({ value: c, label: c }))

const MAX_FILE_BYTES = 3 * 1024 * 1024
const ACCEPTED_FILES = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx'

const notes = ref([])
const loadingNotes = ref(false)
const filterSearch = ref('')
const filterCategory = ref('')
const filterDate = ref('')
const sortOrder = ref('newest')

const sortOptions = [
  { value: 'newest', label: 'En Yeni' },
  { value: 'oldest', label: 'En Eski' },
]

// Overlay Modal State
const showNoteModal = ref(false)
const editingNoteId = ref(null)
const savingNote = ref(false)
const uploadingFiles = ref(false)
const openingFileId = ref(null)
const noteError = ref('')
const fileInputRef = ref(null)
const pendingFiles = ref([])

const toast = ref({ text: '', type: 'success' })
let toastTimer = null

const noteForm = ref({
  noteDate: getLocalTodayIso(),
  title: '',
  category: 'Ders Kaydı',
  content: '',
  durationMinutes: '',
})

function showToast(text, type = 'success') {
  toast.value = { text, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = { text: '', type: 'success' }
  }, 4200)
}

const editingNote = computed(
  () => notes.value.find((n) => Number(n.id) === Number(editingNoteId.value)) || null
)

const editingNoteFiles = computed(() => editingNote.value?.files || [])

const totalFilesCount = computed(() =>
  notes.value.reduce((acc, n) => acc + (n.files?.length || 0), 0)
)

const totalNoteMinutes = computed(() =>
  notes.value.reduce((acc, n) => acc + (Number(n.duration_minutes) || 0), 0)
)

const hasActiveFilters = computed(
  () => Boolean(filterSearch.value.trim() || filterCategory.value || filterDate.value)
)

const filteredNotes = computed(() => {
  let list = (notes.value || []).slice()
  if (filterDate.value) {
    list = list.filter((n) => n.note_date === filterDate.value)
  }
  if (filterCategory.value) {
    list = list.filter((n) => n.category === filterCategory.value)
  }
  if (filterSearch.value.trim()) {
    const q = filterSearch.value.trim().toLowerCase()
    list = list.filter(
      (n) =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.content || '').toLowerCase().includes(q) ||
        (n.category || '').toLowerCase().includes(q) ||
        (n.files || []).some((f) => (f.file_name || '').toLowerCase().includes(q))
    )
  }
  list.sort((a, b) => {
    const cmp =
      (b.note_date || '').localeCompare(a.note_date || '') || Number(b.id) - Number(a.id)
    return sortOrder.value === 'oldest' ? -cmp : cmp
  })
  return list
})

function formatCardDate(isoDate) {
  const today = getLocalTodayIso()
  const parts = String(isoDate || '').split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const d = new Date(parts[0], parts[1] - 1, parts[2])
  const shortDate = new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
  if (isoDate === today) {
    const dayMonth = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(d)
    return `Bugün · ${dayMonth}`
  }
  return shortDate
}

function formatDuration(mins) {
  const m = Number(mins) || 0
  if (m < 60) return `${m} dk`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r > 0 ? `${h} sa ${r} dk` : `${h} sa`
}

function formatBytes(bytes) {
  const b = Number(bytes) || 0
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`
  return `${(b / (1024 * 1024)).toFixed(1)} MB`
}

function fileBadgeLabel(mime) {
  const m = String(mime || '').toLowerCase()
  if (m === 'application/pdf') return 'PDF'
  if (m.startsWith('image/')) return 'GÖRSEL'
  if (m.includes('word')) return 'WORD'
  if (m === 'text/plain') return 'TXT'
  return 'DOSYA'
}

function clearFilters() {
  filterSearch.value = ''
  filterCategory.value = ''
  filterDate.value = ''
}

function resetNoteForm() {
  editingNoteId.value = null
  noteError.value = ''
  pendingFiles.value = []
  noteForm.value = {
    noteDate: getLocalTodayIso(),
    title: '',
    category: 'Ders Kaydı',
    content: '',
    durationMinutes: '',
  }
}

function openCreateNoteModal() {
  resetNoteForm()
  if (filterDate.value) {
    noteForm.value.noteDate = filterDate.value
  }
  if (studyTimer.elapsedWholeMinutes > 0) {
    noteForm.value.durationMinutes = String(studyTimer.elapsedWholeMinutes)
  }
  showNoteModal.value = true
}

function openEditNoteModal(note) {
  editingNoteId.value = note.id
  noteError.value = ''
  pendingFiles.value = []
  noteForm.value = {
    noteDate: note.note_date || getLocalTodayIso(),
    title: note.title || '',
    category: note.category || 'Ders Kaydı',
    content: note.content || '',
    durationMinutes: note.duration_minutes ? String(note.duration_minutes) : '',
  }
  showNoteModal.value = true
}

function closeNoteModal() {
  if (savingNote.value || uploadingFiles.value) return
  showNoteModal.value = false
  resetNoteForm()
}

function applyTimerToNote() {
  if (studyTimer.focusTopic.trim() && !noteForm.value.title.trim()) {
    noteForm.value.title = studyTimer.focusTopic.trim()
  }
  const mins =
    studyTimer.elapsedWholeMinutes > 0
      ? studyTimer.elapsedWholeMinutes
      : studyTimer.summary.todayMinutes
  if (mins > 0) {
    noteForm.value.durationMinutes = String(mins)
  }
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Dosya okunamadı.'))
    reader.onload = () => resolve(String(reader.result || ''))
    reader.readAsDataURL(file)
  })
}

function triggerFilePicker() {
  fileInputRef.value?.click()
}

async function handleFileSelection(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  if (files.length === 0) return

  const currentCount = editingNoteId.value ? editingNoteFiles.value.length : pendingFiles.value.length
  if (currentCount + files.length > 5) {
    showToast('Bir nota en fazla 5 dosya ekleyebilirsiniz.', 'error')
    return
  }

  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      showToast(`"${file.name}" 3 MB sınırını aşıyor.`, 'error')
      return
    }
  }

  if (editingNoteId.value) {
    uploadingFiles.value = true
    try {
      for (const file of files) {
        const base64Data = await readFileAsBase64(file)
        const { file: saved } = await api(`/study/notes/${editingNoteId.value}/files`, {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            base64Data,
          }),
        })
        const target = notes.value.find((n) => Number(n.id) === Number(editingNoteId.value))
        if (target) {
          if (!Array.isArray(target.files)) target.files = []
          target.files.push(saved)
        }
      }
      showToast(files.length > 1 ? `${files.length} dosya nota eklendi.` : 'Dosya nota eklendi.')
    } catch (err) {
      showToast(err.message || 'Dosya yüklenemedi.', 'error')
    } finally {
      uploadingFiles.value = false
    }
  } else {
    try {
      for (const file of files) {
        const base64Data = await readFileAsBase64(file)
        pendingFiles.value.push({
          tempId: `${Date.now()}-${Math.random()}`,
          file_name: file.name,
          mime_type: file.type || 'application/octet-stream',
          file_size: file.size,
          base64Data,
        })
      }
    } catch (err) {
      showToast(err.message || 'Dosya hazırlanamadı.', 'error')
    }
  }
}

function removePendingFile(tempId) {
  pendingFiles.value = pendingFiles.value.filter((f) => f.tempId !== tempId)
}

async function saveNote() {
  noteError.value = ''
  const title = noteForm.value.title.trim()
  if (!title) {
    noteError.value = 'Lütfen ders notunuz için bir başlık girin.'
    return
  }

  savingNote.value = true
  try {
    const payload = {
      noteDate: noteForm.value.noteDate || getLocalTodayIso(),
      title,
      category: noteForm.value.category || 'Ders Kaydı',
      content: noteForm.value.content,
      durationMinutes: noteForm.value.durationMinutes === '' ? 0 : Number(noteForm.value.durationMinutes),
    }

    if (editingNoteId.value) {
      const { note } = await api(`/study/notes/${editingNoteId.value}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      const idx = notes.value.findIndex((n) => Number(n.id) === Number(editingNoteId.value))
      if (idx !== -1) notes.value[idx] = note
      notes.value.sort((a, b) => b.note_date.localeCompare(a.note_date) || b.id - a.id)
      resetNoteForm()
      showNoteModal.value = false
      showToast('Ders notunuz güncellendi.')
    } else {
      const { note } = await api('/study/notes', {
        method: 'POST',
        body: JSON.stringify(payload),
      })

      if (pendingFiles.value.length > 0) {
        for (const pf of pendingFiles.value) {
          const { file: savedFile } = await api(`/study/notes/${note.id}/files`, {
            method: 'POST',
            body: JSON.stringify({
              fileName: pf.file_name,
              mimeType: pf.mime_type,
              base64Data: pf.base64Data,
            }),
          })
          note.files.push(savedFile)
        }
      }

      notes.value.unshift(note)
      notes.value.sort((a, b) => b.note_date.localeCompare(a.note_date) || b.id - a.id)
      resetNoteForm()
      showNoteModal.value = false
      showToast('Ders notunuz arşive kaydedildi.')
    }
  } catch (err) {
    noteError.value = err.message || 'Not kaydedilemedi.'
  } finally {
    savingNote.value = false
  }
}

async function deleteNoteById(id) {
  const ok = await confirmDialog({
    title: 'Ders Notunu Sil',
    message: 'Bu ders notunu ve ekli tüm dosyalarını kalıcı olarak silmek istediğinize emin misiniz?',
    confirmText: 'Evet, Sil',
    danger: true,
  })
  if (!ok) return
  try {
    await api(`/study/notes/${id}`, { method: 'DELETE' })
    notes.value = notes.value.filter((n) => Number(n.id) !== Number(id))
    if (Number(editingNoteId.value) === Number(id)) {
      resetNoteForm()
      showNoteModal.value = false
    }
    showToast('Ders notu silindi.')
  } catch (err) {
    showToast(err.message || 'Not silinemedi.', 'error')
  }
}

function base64ToBlob(base64, mimeType) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mimeType })
}

async function openOrDownloadFile(fileMeta, download = false) {
  if (openingFileId.value) return
  openingFileId.value = fileMeta.id
  try {
    const { file } = await api(`/study/files/${fileMeta.id}`)
    const blob = base64ToBlob(file.base64Data, file.mime_type)
    const url = URL.createObjectURL(blob)

    if (download || (!file.mime_type.includes('pdf') && !file.mime_type.startsWith('image/'))) {
      const a = document.createElement('a')
      a.href = url
      a.download = file.file_name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    }
  } catch (err) {
    showToast(err.message || 'Dosya açılamadı.', 'error')
  } finally {
    openingFileId.value = null
  }
}

async function deleteFileAttachment(fileId) {
  const ok = await confirmDialog({
    title: 'Dosya Ekini Kaldır',
    message: 'Bu ekli dosyayı ders notundan kalıcı olarak kaldırmak istiyor musunuz?',
    confirmText: 'Kaldır',
    danger: true,
  })
  if (!ok) return
  try {
    await api(`/study/files/${fileId}`, { method: 'DELETE' })
    const target = notes.value.find((n) => Number(n.id) === Number(editingNoteId.value))
    if (target && Array.isArray(target.files)) {
      target.files = target.files.filter((f) => Number(f.id) !== Number(fileId))
    }
    showToast('Dosya eki kaldırıldı.')
  } catch (err) {
    showToast(err.message || 'Dosya silinemedi.', 'error')
  }
}

async function fetchNotes() {
  loadingNotes.value = true
  try {
    const data = await api('/study/notes')
    notes.value = data.notes || []
  } catch (err) {
    showToast(err.message || 'Notlar yüklenemedi.', 'error')
  } finally {
    loadingNotes.value = false
  }
}

function handleKeydown(e) {
  if (e.key === 'Escape' && showNoteModal.value) {
    closeNoteModal()
  }
}

onMounted(async () => {
  window.addEventListener('keydown', handleKeydown)
  await Promise.all([fetchNotes(), studyTimer.fetchSummary()])
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  if (toastTimer) clearTimeout(toastTimer)
})
</script>

<template>
  <div class="page notes-page">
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

    <div class="container notes-content">
      <!-- EDITORIAL HEADER -->
      <header class="notes-header">
        <div class="notes-title-col">
          <p class="notes-kicker">KİŞİSEL ÇALIŞMA DEFTERİ &amp; ARŞİV</p>
          <h1>Ders Notlarım</h1>
          <p class="notes-sub">
            İzlediğiniz kurs kayıtlarını, gramer özetlerini ve PDF materyallerinizi tarih sırasıyla arşivleyin.
          </p>
        </div>

        <div class="notes-header-right">
          <div v-if="notes.length > 0" class="archive-summary-strip">
            <span class="as-metric">
              <strong>{{ notes.length }}</strong> not
            </span>
            <span class="as-sep">·</span>
            <span class="as-metric">
              <strong>{{ totalFilesCount }}</strong> dosya
            </span>
            <template v-if="totalNoteMinutes > 0">
              <span class="as-sep">·</span>
              <span class="as-metric">
                <strong>{{ formatDuration(totalNoteMinutes) }}</strong> kayıt
              </span>
            </template>
          </div>

          <button type="button" class="btn btn-primary new-note-cta" @click="openCreateNoteModal">
            <AppIcon name="plus" :size="15" />
            <span>Yeni Not Ekle</span>
          </button>
        </div>
      </header>

      <!-- FULL-WIDTH FILTER BAR -->
      <section class="archive-toolbar glass-card" aria-label="Not Filtreleri">
        <div class="tb-search">
          <AppIcon name="search" :size="15" class="tb-search-ic" />
          <input
            v-model="filterSearch"
            type="search"
            class="form-input tb-search-input"
            placeholder="Not başlığı, içerik veya ekli dosya adında ara..."
          />
        </div>

        <div class="tb-controls">
          <div class="tb-cat">
            <AppSelect
              v-model="filterCategory"
              :options="categoryFilterOptions"
              size="sm"
              aria-label="Kategori Filtresi"
            />
          </div>

          <div class="tb-date-wrap">
            <input
              v-model="filterDate"
              type="date"
              class="form-input tb-date-input"
              aria-label="Tarihe göre filtrele"
            />
          </div>

          <div class="tb-sort">
            <AppSelect
              v-model="sortOrder"
              :options="sortOptions"
              size="sm"
              aria-label="Sıralama"
            />
          </div>

          <button
            v-if="hasActiveFilters"
            type="button"
            class="btn btn-ghost btn-sm"
            @click="clearFilters"
          >
            <AppIcon name="x" :size="13" />
            <span>Temizle</span>
          </button>
        </div>
      </section>

      <!-- FULL-PAGE UNIFIED ARCHIVE GRID -->
      <main class="archive-canvas">
        <div v-if="loadingNotes" class="archive-state glass-card">
          <p class="state-muted">Ders notları arşivi yükleniyor...</p>
        </div>

        <div v-else-if="filteredNotes.length === 0" class="archive-state glass-card">
          <div class="state-icon">
            <AppIcon name="file-text" :size="24" />
          </div>
          <h3>{{ hasActiveFilters ? 'Filtrelerle eşleşen not bulunamadı' : 'Ders notu arşiviniz henüz boş' }}</h3>
          <p class="state-muted">
            {{
              hasActiveFilters
                ? 'Farklı bir arama kelimesi, kategori veya tarih seçerek tekrar deneyebilirsiniz.'
                : 'İlk ders kaydınızı, gramer özetinizi veya PDF materyalinizi ekleyerek kişisel çalışma arşivinizi oluşturun.'
            }}
          </p>
          <div class="state-actions">
            <button v-if="hasActiveFilters" type="button" class="btn btn-ghost" @click="clearFilters">
              Filtreleri Temizle
            </button>
            <button type="button" class="btn btn-primary" @click="openCreateNoteModal">
              <AppIcon name="plus" :size="15" />
              <span>Yeni Not Ekle</span>
            </button>
          </div>
        </div>

        <div v-else class="notes-grid">
          <article
            v-for="item in filteredNotes"
            :key="item.id"
            class="note-card glass-card"
            tabindex="0"
            @click="openEditNoteModal(item)"
            @keydown.enter="openEditNoteModal(item)"
          >
            <div class="nc-top">
              <div class="nc-top-left">
                <span class="nc-date-chip">
                  <AppIcon name="calendar" :size="12" />
                  <span>{{ formatCardDate(item.note_date) }}</span>
                </span>
                <span class="nc-cat">{{ item.category }}</span>
              </div>

              <button
                type="button"
                class="nc-del-btn"
                title="Notu sil"
                aria-label="Notu sil"
                @click.stop="deleteNoteById(item.id)"
              >
                <AppIcon name="trash" :size="13" />
              </button>
            </div>

            <div class="nc-body">
              <h3 class="nc-title">{{ item.title }}</h3>
              <p class="nc-excerpt">
                {{ item.content ? item.content : 'Yazılı içerik eklenmemiş — detay veya dosya eklerini görmek için tıklayın.' }}
              </p>
            </div>

            <div v-if="item.files?.length" class="nc-files-preview">
              <button
                v-for="file in item.files.slice(0, 2)"
                :key="file.id"
                type="button"
                class="nc-file-chip"
                :title="`${file.file_name} dosyasını aç`"
                @click.stop="openOrDownloadFile(file, false)"
              >
                <span class="nc-file-ext">{{ fileBadgeLabel(file.mime_type) }}</span>
                <span class="nc-file-name">{{ file.file_name }}</span>
              </button>
              <span v-if="item.files.length > 2" class="nc-file-more">+{{ item.files.length - 2 }}</span>
            </div>

            <div class="nc-foot">
              <div class="nc-foot-meta">
                <span v-if="item.duration_minutes" class="nc-meta-item">
                  <AppIcon name="clock" :size="12" />
                  <span>{{ formatDuration(item.duration_minutes) }}</span>
                </span>
                <span v-if="item.files?.length" class="nc-meta-item">
                  <AppIcon name="paperclip" :size="12" />
                  <span>{{ item.files.length }} dosya</span>
                </span>
                <span v-if="!item.duration_minutes && !item.files?.length" class="nc-meta-item muted">
                  <AppIcon name="file-text" :size="12" />
                  <span>Metin notu</span>
                </span>
              </div>
              <span class="nc-open-cue">
                <span>İncele</span>
                <AppIcon name="arrow-right" :size="13" />
              </span>
            </div>
          </article>
        </div>
      </main>
    </div>

    <!-- OVERLAY MODAL: NEW NOTE & EDIT NOTE -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showNoteModal" class="note-modal-overlay" @click.self="closeNoteModal">
          <div class="note-modal-frame">
            <div class="note-modal" role="dialog" aria-modal="true" :aria-label="editingNoteId ? 'Ders Notunu Düzenle' : 'Yeni Ders Notu'">
              <div class="nm-head">
                <div>
                  <p class="nm-kicker">{{ editingNoteId ? 'KAYITLI DERS NOTU' : 'YENİ NOT SAYFASI' }}</p>
                  <h2>{{ editingNoteId ? 'Ders Notunu Görüntüle ve Düzenle' : 'Yeni Ders / Etüt Notu' }}</h2>
                </div>

                <div class="nm-head-actions">
                  <button
                    v-if="editingNoteId"
                    type="button"
                    class="btn btn-ghost btn-sm nm-delete-btn"
                    @click="deleteNoteById(editingNoteId)"
                  >
                    <AppIcon name="trash" :size="14" />
                    <span>Sil</span>
                  </button>
                  <button
                    type="button"
                    class="nm-close-btn"
                    aria-label="Pencereyi kapat"
                    @click="closeNoteModal"
                  >
                    <AppIcon name="x" :size="18" />
                  </button>
                </div>
              </div>

              <form @submit.prevent="saveNote" class="nm-form">
                <div class="nm-meta-grid">
                  <div class="form-group">
                    <label for="note-date">Tarih</label>
                    <input id="note-date" v-model="noteForm.noteDate" type="date" class="form-input" />
                  </div>

                  <div class="form-group">
                    <label>Kategori</label>
                    <AppSelect v-model="noteForm.category" :options="categorySelectOptions" />
                  </div>

                  <div class="form-group">
                    <div class="label-inline">
                      <label for="note-dur">Süre (dk)</label>
                      <button
                        v-if="studyTimer.elapsedWholeMinutes > 0 || studyTimer.summary.todayMinutes > 0"
                        type="button"
                        class="inline-sync-btn"
                        @click="applyTimerToNote"
                      >
                        Sayaçtan al
                      </button>
                    </div>
                    <input
                      id="note-dur"
                      v-model="noteForm.durationMinutes"
                      type="number"
                      min="0"
                      max="600"
                      class="form-input"
                      placeholder="45"
                    />
                  </div>
                </div>

                <div class="form-group">
                  <label for="note-title">Başlık / İzlenen Ders Kaydı *</label>
                  <input
                    id="note-title"
                    v-model="noteForm.title"
                    type="text"
                    maxlength="200"
                    class="form-input nm-title-input"
                    placeholder="Örn: YÖKDİL Fen — Bağlaçlar 4. Ders Kaydı"
                    required
                  />
                </div>

                <div class="form-group">
                  <div class="label-inline">
                    <label for="note-content">Ders Notları</label>
                    <span class="char-counter">{{ noteForm.content.length }} karakter</span>
                  </div>
                  <textarea
                    id="note-content"
                    v-model="noteForm.content"
                    rows="9"
                    maxlength="15000"
                    class="form-input nm-textarea"
                    placeholder="Ders özetini, önemli bağlaçları, soru çözüm stratejilerini veya videoda kaldığınız dakikayı buraya not alabilirsiniz..."
                  ></textarea>
                </div>

                <!-- PDF & FILE ATTACHMENTS -->
                <div class="attachments-box">
                  <div class="att-head">
                    <div>
                      <div class="att-title-row">
                        <AppIcon name="paperclip" :size="14" />
                        <span>PDF &amp; Dosya Ekleri</span>
                      </div>
                      <p class="att-sub">PDF, görsel (JPG/PNG/WebP), TXT veya Word · Maks. 3 MB (en fazla 5 dosya)</p>
                    </div>

                    <input
                      ref="fileInputRef"
                      type="file"
                      :accept="ACCEPTED_FILES"
                      multiple
                      class="sr-only"
                      @change="handleFileSelection"
                    />

                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      :disabled="uploadingFiles"
                      @click="triggerFilePicker"
                    >
                      <AppIcon name="upload" :size="14" />
                      <span>{{ uploadingFiles ? 'Yükleniyor...' : 'Dosya Ekle' }}</span>
                    </button>
                  </div>

                  <div v-if="editingNoteId && editingNoteFiles.length > 0" class="att-list">
                    <div v-for="file in editingNoteFiles" :key="file.id" class="att-row">
                      <span class="att-ext">{{ fileBadgeLabel(file.mime_type) }}</span>
                      <div class="att-info">
                        <span class="att-name">{{ file.file_name }}</span>
                        <span class="att-size">{{ formatBytes(file.file_size) }}</span>
                      </div>
                      <div class="att-actions">
                        <button
                          type="button"
                          class="att-btn"
                          :disabled="openingFileId === file.id"
                          title="Yeni sekmede aç"
                          @click="openOrDownloadFile(file, false)"
                        >
                          <AppIcon name="external-link" :size="14" />
                        </button>
                        <button
                          type="button"
                          class="att-btn"
                          :disabled="openingFileId === file.id"
                          title="İndir"
                          @click="openOrDownloadFile(file, true)"
                        >
                          <AppIcon name="download" :size="14" />
                        </button>
                        <button
                          type="button"
                          class="att-btn att-del"
                          title="Dosyayı kaldır"
                          @click="deleteFileAttachment(file.id)"
                        >
                          <AppIcon name="trash" :size="14" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div v-else-if="!editingNoteId && pendingFiles.length > 0" class="att-list">
                    <div v-for="pf in pendingFiles" :key="pf.tempId" class="att-row">
                      <span class="att-ext">{{ fileBadgeLabel(pf.mime_type) }}</span>
                      <div class="att-info">
                        <span class="att-name">{{ pf.file_name }}</span>
                        <span class="att-size">{{ formatBytes(pf.file_size) }} · Kaydedildiğinde eklenecek</span>
                      </div>
                      <div class="att-actions">
                        <button
                          type="button"
                          class="att-btn att-del"
                          title="Listeden çıkar"
                          @click="removePendingFile(pf.tempId)"
                        >
                          <AppIcon name="x" :size="14" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <p v-else class="att-empty">
                    Bu nota henüz PDF veya dosya eklenmedi. Ders slaytlarını veya test PDF'lerini iliştirebilirsiniz.
                  </p>
                </div>

                <p v-if="noteError" class="error-msg" role="alert">{{ noteError }}</p>

                <div class="nm-footer">
                  <button type="button" class="btn btn-ghost" @click="closeNoteModal">
                    Vazgeç
                  </button>
                  <button type="submit" class="btn btn-primary" :disabled="savingNote || uploadingFiles">
                    <AppIcon name="check" :size="15" />
                    <span>
                      {{ savingNote ? 'Kaydediliyor...' : editingNoteId ? 'Değişiklikleri Kaydet' : 'Notu Arşive Kaydet' }}
                    </span>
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
.notes-content {
  padding: 2.25rem 1.5rem 5.5rem;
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

.notes-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1.25rem;
  margin-bottom: 1.5rem;
  flex-wrap: wrap;
}

.notes-kicker {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--text-muted);
  margin-bottom: 0.3rem;
}

.notes-header h1 {
  font-size: clamp(1.65rem, 2.5vw, 2.05rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  margin-bottom: 0.25rem;
}

.notes-sub {
  font-size: 0.9rem;
  color: var(--text-secondary);
  max-width: 560px;
}

.notes-header-right {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.archive-summary-strip {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.9rem;
  border-radius: 10px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.as-metric strong {
  font-family: var(--font-mono);
  color: var(--text-primary);
}

.as-sep {
  opacity: 0.45;
}

.new-note-cta {
  white-space: nowrap;
}

/* FULL-WIDTH FILTER BAR */
.archive-toolbar {
  padding: 0.85rem 1rem;
  margin-bottom: 2rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.tb-search {
  position: relative;
  flex: 1;
  min-width: 240px;
  display: flex;
  align-items: center;
}

.tb-search-ic {
  position: absolute;
  left: 0.85rem;
  color: var(--text-muted);
  pointer-events: none;
}

.tb-search-input {
  width: 100%;
  padding-left: 2.35rem !important;
  height: 38px;
}

.tb-controls {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.tb-cat {
  min-width: 175px;
}

.tb-sort {
  min-width: 122px;
}

.tb-date-input {
  height: 38px;
  padding: 0.35rem 0.75rem;
  font-size: 0.84rem;
}

/* FULL-PAGE ARCHIVE */
.archive-state {
  padding: 4rem 2rem;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.state-icon {
  width: 54px;
  height: 54px;
  border-radius: 14px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 0.25rem;
}

.archive-state h3 {
  font-size: 1.15rem;
  font-weight: 700;
}

.state-muted {
  color: var(--text-secondary);
  font-size: 0.9rem;
  max-width: 480px;
  line-height: 1.55;
}

.state-actions {
  display: flex;
  gap: 0.65rem;
  margin-top: 0.5rem;
  flex-wrap: wrap;
  justify-content: center;
}

.notes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 1.15rem;
}

.note-card {
  padding: 1.4rem 1.5rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  min-height: 220px;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.note-card:hover,
.note-card:focus-visible {
  transform: translateY(-2px);
  border-color: var(--border-strong);
  outline: none;
}

.nc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.nc-top-left {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.nc-date-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: var(--font-mono);
  font-size: 0.71rem;
  font-weight: 700;
  color: #f6f4ee;
  background: #162922;
  padding: 0.24rem 0.58rem;
  border-radius: 7px;
}

[data-theme="dark"] .nc-date-chip {
  color: #f4f1ea;
  background: #233830;
  border: 1px solid rgba(214, 200, 174, 0.2);
}

.nc-cat {
  font-family: var(--font-mono);
  font-size: 0.69rem;
  font-weight: 600;
  padding: 0.24rem 0.55rem;
  border-radius: 7px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.nc-body {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  flex: 1;
}

.nc-del-btn {
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.note-card:hover .nc-del-btn,
.nc-del-btn:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .nc-del-btn {
    opacity: 0.8;
  }
}

.nc-del-btn:hover {
  color: var(--error);
  background: rgba(220, 38, 38, 0.1);
}

.nc-title {
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
}

.nc-excerpt {
  font-size: 0.86rem;
  color: var(--text-secondary);
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: pre-line;
}

.nc-files-preview {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
  padding-top: 0.2rem;
}

.nc-file-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  max-width: 100%;
  padding: 0.25rem 0.55rem 0.25rem 0.32rem;
  border-radius: 7px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  color: var(--text-primary);
  font-size: 0.74rem;
  transition: border-color 0.15s ease;
}

.nc-file-chip:hover {
  border-color: var(--text-primary);
}

.nc-file-ext {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  font-weight: 700;
  padding: 0.12rem 0.34rem;
  border-radius: 4px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  flex-shrink: 0;
}

.nc-file-name {
  max-width: 155px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nc-file-more {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
}

.nc-foot {
  margin-top: auto;
  padding-top: 0.8rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}

.nc-foot-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.nc-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.nc-meta-item.muted {
  color: var(--text-muted);
  font-weight: 500;
}

.nc-open-cue {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-secondary);
  transition: color 0.15s ease;
}

.note-card:hover .nc-open-cue {
  color: var(--text-primary);
}

/* OVERLAY NOTE EDITOR MODAL */
.note-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2100;
  background: rgba(6, 9, 15, 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.note-modal-frame {
  width: 100%;
  max-width: 780px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow: 0 32px 80px -16px rgba(0, 0, 0, 0.62);
  max-height: 92vh;
  display: flex;
}

[data-theme="light"] .note-modal-frame {
  background: rgba(255, 255, 255, 0.82);
  border-color: rgba(15, 23, 42, 0.12);
  box-shadow: 0 32px 72px -16px rgba(15, 23, 42, 0.28);
}

.note-modal {
  width: 100%;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 1.75rem 2rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.nm-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}

.nm-kicker {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.2rem;
}

.nm-head h2 {
  font-size: 1.28rem;
  font-weight: 800;
}

.nm-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.nm-delete-btn:hover {
  color: var(--error);
  border-color: rgba(220, 38, 38, 0.35);
}

.nm-close-btn {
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

.nm-close-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}

.nm-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.nm-meta-grid {
  display: grid;
  grid-template-columns: 165px minmax(180px, 1fr) 150px;
  gap: 0.85rem;
}

.label-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.inline-sync-btn {
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.inline-sync-btn:hover {
  color: var(--text-primary);
}

.char-counter {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--text-muted);
}

.nm-title-input {
  font-weight: 600;
}

.nm-textarea {
  resize: vertical;
  min-height: 195px;
  line-height: 1.65;
  font-size: 0.92rem;
}

/* ATTACHMENTS */
.attachments-box {
  padding: 1.05rem 1.15rem;
  border-radius: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.att-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.att-title-row {
  display: flex;
  align-items: center;
  gap: 0.42rem;
  font-size: 0.86rem;
  font-weight: 700;
  color: var(--text-primary);
}

.att-sub {
  font-size: 0.76rem;
  color: var(--text-muted);
  margin-top: 0.15rem;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.att-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.att-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.75rem;
  border-radius: 9px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}

.att-ext {
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 700;
  padding: 0.22rem 0.48rem;
  border-radius: 5px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  color: var(--text-primary);
  flex-shrink: 0;
}

.att-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.08rem;
}

.att-name {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.att-size {
  font-family: var(--font-mono);
  font-size: 0.71rem;
  color: var(--text-muted);
}

.att-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.att-btn {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.att-btn:hover {
  color: var(--text-primary);
  border-color: var(--border);
  background: var(--bg-primary);
}

.att-del:hover {
  color: var(--error);
  border-color: rgba(220, 38, 38, 0.35);
}

.att-empty {
  font-size: 0.82rem;
  color: var(--text-muted);
}

.error-msg {
  padding: 0.7rem 0.9rem;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--error);
  color: var(--text-primary);
  font-size: 0.84rem;
}

.nm-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  padding-top: 0.9rem;
  border-top: 1px solid var(--border);
}

@media (max-width: 768px) {
  .notes-content {
    padding: 1.5rem 1rem 5.5rem;
  }

  .notes-header-right {
    width: 100%;
    justify-content: space-between;
  }

  .archive-toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .tb-controls {
    width: 100%;
  }

  .tb-cat,
  .tb-sort,
  .tb-date-wrap {
    flex: 1;
    min-width: 130px;
  }

  .tb-date-input {
    width: 100%;
  }

  .notes-grid {
    grid-template-columns: 1fr;
  }

  .note-modal-overlay {
    padding: 0.65rem;
  }

  .note-modal {
    padding: 1.25rem;
  }

  .nm-meta-grid {
    grid-template-columns: 1fr;
  }

  .nm-footer {
    flex-direction: column-reverse;
  }

  .nm-footer .btn {
    width: 100%;
  }
}
</style>
