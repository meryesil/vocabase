<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import AppIcon from '@/components/AppIcon.vue'

const props = defineProps({
  modelValue: {
    type: [String, Number, null],
    default: '',
  },
  options: {
    type: Array,
    default: () => [],
  },
  placeholder: {
    type: String,
    default: 'Seçiniz',
  },
  size: {
    type: String,
    default: 'md', // 'md' | 'sm'
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  id: {
    type: String,
    default: '',
  },
  ariaLabel: {
    type: String,
    default: '',
  },
  minWidth: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['update:modelValue'])

const isOpen = ref(false)
const triggerRef = ref(null)
const menuRef = ref(null)
const activeIndex = ref(-1)
const menuStyle = ref({})

const normalizedOptions = computed(() =>
  props.options.map((opt) => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: opt, label: String(opt), meta: '', color: '' }
    }
    return {
      value: opt.value,
      label: opt.label ?? String(opt.value ?? ''),
      meta: opt.meta || '',
      color: opt.color || '',
    }
  })
)

const selectedOption = computed(() =>
  normalizedOptions.value.find((opt) => String(opt.value) === String(props.modelValue)) || null
)

function updatePosition() {
  if (!triggerRef.value) return
  const rect = triggerRef.value.getBoundingClientRect()
  const viewportH = window.innerHeight
  const viewportW = window.innerWidth
  const estimatedHeight = Math.min(normalizedOptions.value.length * 38 + 14, 280)
  const spaceBelow = viewportH - rect.bottom - 12
  const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight + 16
  const width = Math.min(Math.max(rect.width, 180), Math.max(160, viewportW - 16))
  const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8))

  menuStyle.value = {
    position: 'fixed',
    left: `${left}px`,
    width: `${width}px`,
    ...(openUpward
      ? { bottom: `${viewportH - rect.top + 6}px` }
      : { top: `${rect.bottom + 6}px` }),
  }
}

function openMenu() {
  if (props.disabled) return
  updatePosition()
  const currentIdx = normalizedOptions.value.findIndex((o) => String(o.value) === String(props.modelValue))
  activeIndex.value = currentIdx >= 0 ? currentIdx : 0
  isOpen.value = true
  nextTick(() => {
    updatePosition()
    scrollActiveIntoView()
  })
}

function closeMenu() {
  isOpen.value = false
  activeIndex.value = -1
}

function toggleMenu() {
  if (isOpen.value) {
    closeMenu()
  } else {
    openMenu()
  }
}

function selectOption(opt) {
  emit('update:modelValue', opt.value)
  closeMenu()
  triggerRef.value?.focus({ preventScroll: true })
}

function scrollActiveIntoView() {
  if (!menuRef.value || activeIndex.value < 0) return
  const container = menuRef.value.querySelector('.app-select-scroll')
  const el = menuRef.value.querySelector(`[data-opt-idx="${activeIndex.value}"]`)
  if (!container || !el) return
  const elTop = el.offsetTop
  const elBottom = elTop + el.offsetHeight
  if (elTop < container.scrollTop) {
    container.scrollTop = elTop
  } else if (elBottom > container.scrollTop + container.clientHeight) {
    container.scrollTop = elBottom - container.clientHeight
  }
}

function handleKeydown(e) {
  if (props.disabled) return
  if (e.key === 'Escape') {
    if (isOpen.value) {
      e.preventDefault()
      closeMenu()
    }
    return
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (!isOpen.value) {
      openMenu()
      return
    }
    activeIndex.value = (activeIndex.value + 1) % Math.max(1, normalizedOptions.value.length)
    scrollActiveIntoView()
    return
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (!isOpen.value) {
      openMenu()
      return
    }
    activeIndex.value =
      (activeIndex.value - 1 + normalizedOptions.value.length) % Math.max(1, normalizedOptions.value.length)
    scrollActiveIntoView()
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    if (isOpen.value && activeIndex.value >= 0 && normalizedOptions.value[activeIndex.value]) {
      e.preventDefault()
      selectOption(normalizedOptions.value[activeIndex.value])
    } else if (!isOpen.value) {
      e.preventDefault()
      openMenu()
    }
  }
}

function handleOutsideClick(e) {
  if (!isOpen.value) return
  if (triggerRef.value?.contains(e.target) || menuRef.value?.contains(e.target)) return
  closeMenu()
}

function handleWindowScroll(e) {
  if (!isOpen.value) return
  if (menuRef.value && menuRef.value.contains(e.target)) return
  updatePosition()
}

watch(isOpen, (val) => {
  if (val) {
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', handleWindowScroll, true)
  } else {
    window.removeEventListener('resize', updatePosition)
    window.removeEventListener('scroll', handleWindowScroll, true)
  }
})

onMounted(() => {
  document.addEventListener('mousedown', handleOutsideClick)
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleOutsideClick)
  window.removeEventListener('resize', updatePosition)
  window.removeEventListener('scroll', handleWindowScroll, true)
})
</script>

<template>
  <div class="app-select-wrap" :style="minWidth ? { minWidth } : undefined">
    <button
      :id="id || undefined"
      ref="triggerRef"
      type="button"
      class="app-select-trigger"
      :class="[`size-${size}`, { open: isOpen, placeholder: !selectedOption }]"
      :disabled="disabled"
      :aria-expanded="isOpen"
      :aria-label="ariaLabel || undefined"
      aria-haspopup="listbox"
      @click="toggleMenu"
      @keydown="handleKeydown"
    >
      <span class="trigger-label-group">
        <span
          v-if="selectedOption?.color"
          class="opt-dot"
          :style="{ background: selectedOption.color }"
        ></span>
        <span class="trigger-text">{{ selectedOption ? selectedOption.label : placeholder }}</span>
      </span>
      <AppIcon name="chevron-down" :size="15" class="trigger-chevron" :class="{ rotated: isOpen }" />
    </button>

    <Teleport to="body">
      <Transition name="dropdown-pop">
        <div
          v-if="isOpen"
          ref="menuRef"
          class="app-select-menu"
          :style="menuStyle"
          role="listbox"
        >
          <div class="app-select-scroll">
            <button
              v-for="(opt, idx) in normalizedOptions"
              :key="`${opt.value}-${idx}`"
              :data-opt-idx="idx"
              type="button"
              role="option"
              class="app-select-option"
              :class="{
                selected: String(opt.value) === String(modelValue),
                highlighted: idx === activeIndex,
              }"
              :aria-selected="String(opt.value) === String(modelValue)"
              @mouseenter="activeIndex = idx"
              @click="selectOption(opt)"
            >
              <span class="opt-left">
                <span v-if="opt.color" class="opt-dot" :style="{ background: opt.color }"></span>
                <span class="opt-label">{{ opt.label }}</span>
                <span v-if="opt.meta" class="opt-meta">{{ opt.meta }}</span>
              </span>
              <AppIcon
                v-if="String(opt.value) === String(modelValue)"
                name="check"
                :size="14"
                class="opt-check"
              />
            </button>
            <div v-if="normalizedOptions.length === 0" class="app-select-empty">
              Seçenek bulunamadı
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.app-select-wrap {
  position: relative;
  display: inline-flex;
  width: 100%;
}

.app-select-trigger {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  background: var(--input-bg);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-weight: 500;
  text-align: left;
  box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}

.app-select-trigger.size-md {
  padding: 0.7rem 0.9rem;
  font-size: 0.92rem;
}

.app-select-trigger.size-sm {
  padding: 0.5rem 0.82rem;
  font-size: 0.85rem;
}

.app-select-trigger:hover:not(:disabled) {
  border-color: var(--border-strong);
  background: var(--bg-elevated);
}

.app-select-trigger.open {
  border-color: var(--text-primary);
  background: var(--bg-elevated);
  box-shadow: 0 0 0 3px rgba(148, 163, 184, 0.16);
}

.app-select-trigger.placeholder {
  color: var(--text-muted);
}

.app-select-trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.trigger-label-group {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  overflow: hidden;
}

.trigger-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.trigger-chevron {
  color: var(--text-muted);
  flex-shrink: 0;
  transition: transform 0.18s ease, color 0.16s ease;
}

.trigger-chevron.rotated {
  transform: rotate(180deg);
  color: var(--text-primary);
}

.opt-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
</style>

<style>
.app-select-menu {
  z-index: 9500;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  padding: 5px;
  box-shadow:
    0 18px 42px -12px rgba(0, 0, 0, 0.45),
    0 4px 12px -2px rgba(0, 0, 0, 0.22);
}

[data-theme="light"] .app-select-menu {
  box-shadow:
    0 18px 40px -12px rgba(15, 23, 42, 0.16),
    0 4px 12px -2px rgba(15, 23, 42, 0.08);
}

.app-select-scroll {
  max-height: 270px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.app-select-option {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.52rem 0.72rem;
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 0.86rem;
  font-weight: 500;
  text-align: left;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.app-select-option.highlighted {
  background: var(--bg-primary);
  color: var(--text-primary);
}

.app-select-option.selected {
  color: var(--text-primary);
  font-weight: 600;
  background: var(--bg-primary);
}

.opt-left {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  flex: 1;
}

.opt-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.opt-meta {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--text-muted);
  margin-left: auto;
  flex-shrink: 0;
}

.opt-check {
  color: var(--text-primary);
  flex-shrink: 0;
}

.app-select-empty {
  padding: 0.85rem;
  text-align: center;
  font-size: 0.84rem;
  color: var(--text-muted);
}

.dropdown-pop-enter-active,
.dropdown-pop-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}

.dropdown-pop-enter-from,
.dropdown-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.985);
}
</style>
