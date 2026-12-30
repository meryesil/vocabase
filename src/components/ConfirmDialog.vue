<script setup>
import { onMounted, onUnmounted } from 'vue'
import { useConfirmState, resolveConfirm } from '@/composables/useConfirm.js'
import AppIcon from '@/components/AppIcon.vue'

const confirmState = useConfirmState()

function handleKeydown(e) {
  if (!confirmState.open) return
  if (e.key === 'Escape') {
    e.preventDefault()
    resolveConfirm(false)
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="confirm-fade">
      <div
        v-if="confirmState.open"
        class="confirm-overlay"
        role="presentation"
        @click.self="resolveConfirm(false)"
      >
        <div class="confirm-frame" role="alertdialog" aria-modal="true" :aria-label="confirmState.title">
          <div class="confirm-box">
            <div class="confirm-head">
              <span class="confirm-icon" :class="{ danger: confirmState.danger }">
                <AppIcon :name="confirmState.danger ? 'trash' : 'alert'" :size="17" />
              </span>
              <div class="confirm-copy">
                <h3>{{ confirmState.title }}</h3>
                <p>{{ confirmState.message }}</p>
              </div>
            </div>

            <div class="confirm-actions">
              <button type="button" class="btn btn-ghost btn-sm" @click="resolveConfirm(false)">
                {{ confirmState.cancelText }}
              </button>
              <button
                type="button"
                class="btn btn-sm"
                :class="confirmState.danger ? 'confirm-btn-danger' : 'btn-primary'"
                @click="resolveConfirm(true)"
              >
                {{ confirmState.confirmText }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 9990;
  background: rgba(6, 9, 15, 0.62);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
}

.confirm-frame {
  width: 100%;
  max-width: 430px;
  padding: 5px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-strong);
  box-shadow: 0 28px 64px -16px rgba(0, 0, 0, 0.55);
}

[data-theme="light"] .confirm-frame {
  background: rgba(255, 255, 255, 0.85);
  border-color: rgba(15, 23, 42, 0.12);
  box-shadow: 0 26px 56px -16px rgba(15, 23, 42, 0.22);
}

.confirm-box {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 1.35rem 1.45rem 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.confirm-head {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
}

.confirm-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: #162922;
  color: #f6f4ee;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.confirm-icon.danger {
  background: rgba(142, 53, 53, 0.12);
  border: 1px solid rgba(142, 53, 53, 0.28);
  color: #8e3535;
}

[data-theme="dark"] .confirm-icon.danger {
  background: rgba(201, 123, 123, 0.14);
  border-color: rgba(201, 123, 123, 0.3);
  color: #dca0a0;
}

.confirm-copy {
  flex: 1;
  min-width: 0;
}

.confirm-copy h3 {
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 0.28rem;
}

.confirm-copy p {
  font-size: 0.86rem;
  color: var(--text-secondary);
  line-height: 1.52;
}

.confirm-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.55rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
}

.confirm-btn-danger {
  background: #8e3535;
  color: #ffffff;
  border: 1px solid #7a2c2c;
  font-weight: 600;
  padding: 0.48rem 0.95rem;
  border-radius: var(--radius-sm);
  transition: background-color 0.15s ease;
}

.confirm-btn-danger:hover {
  background: #772a2a;
}

.confirm-fade-enter-active,
.confirm-fade-leave-active {
  transition: opacity 0.15s ease;
}

.confirm-fade-enter-from,
.confirm-fade-leave-to {
  opacity: 0;
}
</style>
