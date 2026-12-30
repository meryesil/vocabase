<script setup>
import { onMounted } from 'vue'
import { RouterView } from 'vue-router'
import AnimatedBackground from '@/components/AnimatedBackground.vue'
import FloatingStudyTimer from '@/components/FloatingStudyTimer.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'

onMounted(() => {
  const saved = localStorage.getItem('theme') || 'dark'
  document.documentElement.setAttribute('data-theme', saved)
})
</script>

<template>
  <AnimatedBackground />

  <RouterView v-slot="{ Component }">
    <Transition name="fade" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>

  <FloatingStudyTimer />
  <ConfirmDialog />
</template>
