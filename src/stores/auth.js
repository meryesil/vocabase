import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api/client.js'
import { useVocabularyStore } from '@/stores/vocabulary.js'
import { useStudyTimerStore } from '@/stores/studyTimer.js'
import { normalizeExamGoal } from '@/utils/examSchedule.js'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const token = ref(localStorage.getItem('vocabase_token'))
  const loading = ref(false)
  const error = ref(null)

  let fetchMePromise = null

  const isLoggedIn = computed(() => !!token.value && !!user.value)
  const needsOnboarding = computed(() => isLoggedIn.value && !normalizeExamGoal(user.value?.exam_goal))

  function clearError() {
    error.value = null
  }

  async function fetchMe() {
    if (!token.value) return null
    if (fetchMePromise) return fetchMePromise

    fetchMePromise = api('/auth/me')
      .then(({ user: me }) => {
        user.value = me
        return me
      })
      .catch(() => {
        logout()
        return null
      })
      .finally(() => {
        fetchMePromise = null
      })

    return fetchMePromise
  }

  async function register(email, password, displayName) {
    loading.value = true
    error.value = null
    try {
      const data = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          displayName: displayName.trim(),
        }),
      })
      token.value = data.token
      user.value = data.user
      localStorage.setItem('vocabase_token', data.token)
      return true
    } catch (e) {
      error.value = e.message
      return false
    } finally {
      loading.value = false
    }
  }

  async function login(email, password) {
    loading.value = true
    error.value = null
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      })
      token.value = data.token
      user.value = data.user
      localStorage.setItem('vocabase_token', data.token)
      return true
    } catch (e) {
      error.value = e.message
      return false
    } finally {
      loading.value = false
    }
  }

  async function updateProfile(updates) {
    const { user: updated } = await api('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
    user.value = updated
  }

  async function changePassword(currentPassword, newPassword) {
    return api('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    })
  }

  async function changeEmail(newEmail, currentPassword) {
    const data = await api('/auth/change-email', {
      method: 'POST',
      body: JSON.stringify({ newEmail, currentPassword }),
    })
    if (data.token) {
      token.value = data.token
      localStorage.setItem('vocabase_token', data.token)
    }
    if (data.user) {
      user.value = data.user
    }
    return data.user
  }

  async function deleteAccount(currentPassword) {
    await api('/auth/me', {
      method: 'DELETE',
      body: JSON.stringify({ currentPassword }),
    })
    logout()
  }

  function logout() {
    token.value = null
    user.value = null
    error.value = null
    localStorage.removeItem('vocabase_token')
    const vocab = useVocabularyStore()
    vocab.reset()
    const studyTimer = useStudyTimerStore()
    studyTimer.resetAll()
  }

  return {
    user,
    token,
    loading,
    error,
    isLoggedIn,
    needsOnboarding,
    clearError,
    register,
    login,
    logout,
    updateProfile,
    changePassword,
    changeEmail,
    deleteAccount,
    fetchMe,
  }
})
