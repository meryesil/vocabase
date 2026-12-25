<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import AppSelect from '@/components/AppSelect.vue'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  mode: {
    type: String,
    default: 'create', // 'create' | 'edit'
  },
  initialData: {
    type: Object,
    default: () => ({}),
  },
  saving: {
    type: Boolean,
    default: false,
  },
  errorMessage: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close', 'submit'])

const wordTypes = [
  'Genel',
  'Bağlaç (Zıtlık)',
  'Bağlaç (Neden-Sonuç)',
  'Bağlaç (Ekleme)',
  'Bağlaç (Koşul)',
  'Bağlaç (Conjunction)',
  'Fiil (Verb)',
  'Phrasal Verb / Fiil',
  'İsim (Noun)',
  'Sıfat (Adjective)',
  'Zarf (Adverb)',
  'Edat (Preposition)',
  'Edat (Zaman / Yer / Yön)',
  'Deyim / Kalıp (Idiom)',
]

const difficultyOptions = [
  { value: 1, label: 'Temel', desc: 'A2–B1' },
  { value: 2, label: 'Orta Akademik', desc: 'B2' },
  { value: 3, label: 'İleri YÖKDİL / YDS', desc: 'C1' },
]

const form = ref({
  english: '',
  turkish: '',
  wordType: 'Genel',
  difficulty: 2,
  synonyms: '',
  example: '',
  notes: '',
})

watch(
  () => [props.open, props.initialData],
  ([isOpen]) => {
    if (!isOpen) return
    const d = props.initialData || {}
    form.value = {
      english: d.english || '',
      turkish: d.turkish || '',
      wordType: d.wordType || d.word_type || 'Genel',
      difficulty: Number(d.difficulty) || 2,
      synonyms: d.synonyms || '',
      example: d.example || '',
      notes: d.notes || '',
    }
  },
  { immediate: true }
)

function handleKeydown(e) {
  if (e.key === 'Escape' && props.open && !props.saving) {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})

function handleSubmit() {
  emit('submit', { ...form.value })
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="we-overlay" @click.self="!saving && emit('close')">
        <div class="we-frame" role="dialog" aria-modal="true">
          <div class="we-dialog">
            <header class="we-header">
              <div>
                <p class="we-kicker">{{ mode === 'edit' ? 'KELİME KARTI DÜZENLEME' : 'YENİ KELİME KAYDI' }}</p>
                <h2>{{ mode === 'edit' ? 'Kelimeyi Güncelle' : 'Deftere Kelime Ekle' }}</h2>
              </div>
              <button
                type="button"
                class="we-close"
                aria-label="Kapat"
                :disabled="saving"
                @click="emit('close')"
              >
                <AppIcon name="x" :size="17" />
              </button>
            </header>

            <!-- Live Lexicon Card Preview -->
            <div class="we-preview">
              <div class="we-preview-top">
                <span class="we-preview-tag">{{ form.wordType || 'Genel' }}</span>
                <div class="we-preview-dots" :title="`Zorluk: ${form.difficulty}/3`">
                  <span v-for="n in 3" :key="n" class="pv-dot" :class="{ filled: n <= form.difficulty }"></span>
                </div>
              </div>
              <div class="we-preview-main">
                <span class="we-preview-en" :class="{ placeholder: !form.english.trim() }">
                  {{ form.english.trim() || 'nevertheless' }}
                </span>
                <span class="we-preview-sep">—</span>
                <span class="we-preview-tr" :class="{ placeholder: !form.turkish.trim() }">
                  {{ form.turkish.trim() || 'buna rağmen, yine de' }}
                </span>
              </div>
              <p v-if="form.example.trim()" class="we-preview-ex">"{{ form.example.trim() }}"</p>
            </div>

            <form @submit.prevent="handleSubmit" class="we-form" novalidate>
              <div class="we-grid-2">
                <div class="form-group">
                  <label for="we-en">İngilizce Kelime / Kalıp *</label>
                  <input
                    id="we-en"
                    v-model="form.english"
                    class="form-input we-en-input"
                    placeholder="Örn: nevertheless"
                    autocomplete="off"
                    required
                  />
                </div>
                <div class="form-group">
                  <label for="we-tr">Türkçe Karşılık *</label>
                  <input
                    id="we-tr"
                    v-model="form.turkish"
                    class="form-input"
                    placeholder="Örn: buna rağmen, yine de"
                    autocomplete="off"
                    required
                  />
                </div>
              </div>

              <div class="we-grid-2">
                <div class="form-group">
                  <label for="we-type">Kelime Türü</label>
                  <AppSelect
                    id="we-type"
                    v-model="form.wordType"
                    :options="wordTypes"
                    aria-label="Kelime Türü"
                  />
                </div>

                <div class="form-group">
                  <label>Zorluk Düzeyi</label>
                  <div class="we-diff-seg" role="radiogroup" aria-label="Zorluk Düzeyi">
                    <button
                      v-for="opt in difficultyOptions"
                      :key="opt.value"
                      type="button"
                      class="we-diff-btn"
                      :class="{ active: form.difficulty === opt.value }"
                      @click="form.difficulty = opt.value"
                    >
                      <span class="wd-label">{{ opt.label }}</span>
                      <span class="wd-code">{{ opt.desc }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div class="we-divider">
                <span>Sınav Bağlamı (Opsiyonel)</span>
              </div>

              <div class="we-grid-2">
                <div class="form-group">
                  <label for="we-syn">Eş Anlamlılar</label>
                  <input
                    id="we-syn"
                    v-model="form.synonyms"
                    class="form-input"
                    placeholder="Örn: however, yet, nonetheless"
                  />
                </div>
                <div class="form-group">
                  <label for="we-notes">Kullanım Notu</label>
                  <input
                    id="we-notes"
                    v-model="form.notes"
                    class="form-input"
                    placeholder="Örn: Zıtlık bağlacı, noktalı virgül sonrası"
                  />
                </div>
              </div>

              <div class="form-group">
                <div class="label-row">
                  <label for="we-ex">Örnek Cümle</label>
                  <span class="field-tip">Yazım ve cloze testinde boşluk olarak sorulur</span>
                </div>
                <textarea
                  id="we-ex"
                  v-model="form.example"
                  class="form-input we-textarea"
                  rows="2"
                  placeholder="Örn: The sample was small; nevertheless, the findings were statistically significant."
                ></textarea>
              </div>

              <p v-if="errorMessage" class="error-msg" role="alert">{{ errorMessage }}</p>

              <footer class="we-footer">
                <span class="esc-hint"><kbd>ESC</kbd> ile kapat</span>
                <div class="we-footer-actions">
                  <button type="button" class="btn btn-ghost" :disabled="saving" @click="emit('close')">
                    Vazgeç
                  </button>
                  <button type="submit" class="btn btn-primary" :disabled="saving">
                    <AppIcon v-if="!saving" name="check" :size="15" />
                    <span>{{ saving ? 'Kaydediliyor...' : mode === 'edit' ? 'Değişiklikleri Kaydet' : 'Kelimeyi Kaydet' }}</span>
                  </button>
                </div>
              </footer>
            </form>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.we-overlay {
  position: fixed;
  inset: 0;
  z-index: 2200;
  background: rgba(6, 9, 15, 0.68);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.we-frame {
  width: 100%;
  max-width: 680px;
  padding: 6px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow:
    0 28px 70px -16px rgba(0, 0, 0, 0.6),
    0 4px 12px rgba(0, 0, 0, 0.25);
  max-height: 92vh;
  display: flex;
}

[data-theme="light"] .we-frame {
  background: rgba(255, 255, 255, 0.78);
  border-color: rgba(15, 23, 42, 0.12);
  box-shadow:
    0 28px 64px -16px rgba(15, 23, 42, 0.24),
    0 4px 12px rgba(15, 23, 42, 0.08);
}

.we-dialog {
  width: 100%;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 15px;
  padding: 1.75rem 1.85rem;
  overflow-y: auto;
}

.we-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.we-kicker {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 0.25rem;
}

.we-header h2 {
  font-size: 1.35rem;
  font-weight: 800;
}

.we-close {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}

.we-close:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
  background: var(--bg-primary);
}

/* Live Lexicon Card Preview */
.we-preview {
  padding: 1rem 1.2rem;
  border-radius: 11px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
  margin-bottom: 1.35rem;
}

.we-preview-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.45rem;
}

.we-preview-tag {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--text-secondary);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  padding: 0.16rem 0.52rem;
  border-radius: 5px;
}

.we-preview-dots {
  display: flex;
  gap: 4px;
}

.pv-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--border-strong);
}

.pv-dot.filled {
  background: var(--success);
}

.we-preview-main {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.we-preview-en {
  font-family: var(--font-serif);
  font-size: 1.45rem;
  font-weight: 600;
  color: var(--text-primary);
  letter-spacing: -0.01em;
}

.we-preview-sep {
  color: var(--text-muted);
}

.we-preview-tr {
  font-size: 0.96rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.we-preview-en.placeholder,
.we-preview-tr.placeholder {
  opacity: 0.42;
}

.we-preview-ex {
  margin-top: 0.45rem;
  font-size: 0.84rem;
  font-style: italic;
  color: var(--text-secondary);
  line-height: 1.5;
}

.we-form {
  display: flex;
  flex-direction: column;
  gap: 1.05rem;
}

.we-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}

.we-en-input {
  font-weight: 600;
}

.we-diff-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  background: var(--bg-primary);
  border: 1px solid var(--border);
}

.we-diff-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 0.36rem 0.25rem;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  transition: all 0.15s ease;
}

.we-diff-btn:hover {
  color: var(--text-primary);
}

.we-diff-btn.active {
  background: var(--bg-elevated);
  color: var(--text-primary);
  border: 1px solid var(--border-strong);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
}

.wd-label {
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.2;
}

.wd-code {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  color: var(--text-muted);
}

.we-divider {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.2rem;
}

.we-divider::before,
.we-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--border);
}

.we-divider span {
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.label-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.field-tip {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.we-textarea {
  resize: vertical;
  min-height: 68px;
}

.we-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding-top: 1rem;
  margin-top: 0.25rem;
  border-top: 1px solid var(--border);
  flex-wrap: wrap;
}

.esc-hint {
  font-size: 0.76rem;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.esc-hint kbd {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  padding: 0.14rem 0.42rem;
  border-radius: 5px;
  border: 1px solid var(--border-strong);
  background: var(--bg-primary);
  color: var(--text-secondary);
}

.we-footer-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

@media (max-width: 640px) {
  .we-dialog {
    padding: 1.35rem 1.2rem;
  }

  .we-grid-2 {
    grid-template-columns: 1fr;
  }

  .esc-hint {
    display: none;
  }

  .we-footer-actions {
    width: 100%;
  }

  .we-footer-actions .btn {
    flex: 1;
  }
}
</style>
