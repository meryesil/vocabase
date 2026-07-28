<script setup>
import { ref, onMounted } from 'vue'
import { RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import AnimatedBackground from '@/components/AnimatedBackground.vue'

const auth = useAuthStore()
const theme = ref(localStorage.getItem('theme') || 'dark')

function setTheme(newTheme) {
  theme.value = newTheme
  localStorage.setItem('theme', newTheme)
  document.documentElement.setAttribute('data-theme', newTheme)
}

onMounted(() => {
  document.documentElement.setAttribute('data-theme', theme.value)
})
</script>

<template>
  <AnimatedBackground />
  
  <div v-if="!auth.isLoggedIn" class="floating-theme-switch" title="Temayı Değiştir">
    <button class="theme-opt" :class="{ active: theme === 'light' }" @click="setTheme('light')" title="Açık Tema">
      <span>☀️</span> Açık
    </button>
    <button class="theme-opt" :class="{ active: theme === 'dark' }" @click="setTheme('dark')" title="Koyu Tema">
      <span>🌙</span> Koyu
    </button>
  </div>

  <RouterView v-slot="{ Component }">
    <Transition name="fade" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>
</template>

<style>
.floating-theme-switch {
  position: fixed;
  top: 24px;
  right: 24px;
  z-index: 99999;
  display: flex;
  align-items: center;
  gap: 4px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  padding: 5px;
  border-radius: 999px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.floating-theme-switch:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 36px rgba(129, 140, 248, 0.3);
  border-color: var(--accent);
}

.theme-opt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.25s ease;
}

.theme-opt:hover {
  color: var(--text-primary);
}

.theme-opt.active {
  background: linear-gradient(135deg, #6366f1, #818cf8);
  color: #ffffff !important;
  box-shadow: 0 4px 16px rgba(99, 102, 241, 0.4);
}

@media (max-width: 480px) {
  .floating-theme-switch {
    top: 16px;
    right: 16px;
    transform: scale(0.9);
    transform-origin: top right;
  }
}
</style>
