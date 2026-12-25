import { ref } from 'vue'
import { defineStore } from 'pinia'
import { api } from '@/api/client.js'

export const useVocabularyStore = defineStore('vocabulary', () => {
  const sections = ref([])
  const words = ref([])
  const allWords = ref([])
  const starterPacks = ref([])
  const stats = ref(null)
  const loading = ref(false)

  async function fetchSections() {
    loading.value = true
    try {
      const data = await api('/sections')
      sections.value = data.sections
    } finally {
      loading.value = false
    }
  }

  async function fetchStarterPacks() {
    const data = await api('/sections/starter-packs')
    starterPacks.value = data.starterPacks
  }

  async function importPack(packId) {
    loading.value = true
    try {
      const { section } = await api('/sections/import-pack', {
        method: 'POST',
        body: JSON.stringify({ packId }),
      })
      sections.value.unshift(section)
      await fetchStats()
      return section
    } finally {
      loading.value = false
    }
  }

  async function createSection(payload) {
    const { section } = await api('/sections', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    sections.value.unshift(section)
    return section
  }

  async function updateSection(id, payload) {
    const { section } = await api(`/sections/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    const idx = sections.value.findIndex((s) => Number(s.id) === Number(id))
    if (idx !== -1) {
      sections.value[idx] = { ...sections.value[idx], ...section }
    }
    return section
  }

  async function deleteSection(id) {
    await api(`/sections/${id}`, { method: 'DELETE' })
    sections.value = sections.value.filter((s) => Number(s.id) !== Number(id))
    words.value = words.value.filter((w) => Number(w.section_id) !== Number(id))
    allWords.value = allWords.value.filter((w) => Number(w.section_id) !== Number(id))
    await fetchStats()
  }

  async function fetchWords(sectionId) {
    loading.value = true
    try {
      const data = await api(`/words/section/${sectionId}`)
      words.value = data.words
    } finally {
      loading.value = false
    }
  }

  async function fetchAllWords() {
    loading.value = true
    try {
      const data = await api('/words/all')
      allWords.value = data.words
    } finally {
      loading.value = false
    }
  }

  async function addWord(payload) {
    const { word } = await api('/words', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    words.value.unshift(word)
    const section = sections.value.find((s) => Number(s.id) === Number(payload.sectionId))
    if (section) section.word_count = (section.word_count || 0) + 1
    await Promise.all([fetchAllWords(), fetchStats()])
    return word
  }

  async function updateWord(id, payload) {
    const { word } = await api(`/words/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    const idx = words.value.findIndex((w) => Number(w.id) === Number(id))
    if (idx !== -1) words.value[idx] = { ...words.value[idx], ...word }
    const allIdx = allWords.value.findIndex((w) => Number(w.id) === Number(id))
    if (allIdx !== -1) allWords.value[allIdx] = { ...allWords.value[allIdx], ...word }
    return word
  }

  async function toggleFavorite(id) {
    const res = await api(`/words/${id}/favorite`, { method: 'PATCH' })
    const w = words.value.find((item) => Number(item.id) === Number(id))
    if (w) w.is_favorite = res.is_favorite
    const aw = allWords.value.find((item) => Number(item.id) === Number(id))
    if (aw) aw.is_favorite = res.is_favorite
    return res.is_favorite
  }

  async function batchImport(sectionId, wordsList) {
    const res = await api('/words/batch-import', {
      method: 'POST',
      body: JSON.stringify({ sectionId, words: wordsList }),
    })
    await Promise.all([fetchSections(), fetchAllWords(), fetchStats()])
    if (words.value.length && Number(words.value[0]?.section_id) === Number(sectionId)) {
      await fetchWords(sectionId)
    }
    return res
  }

  async function deleteWord(id) {
    const word =
      words.value.find((w) => Number(w.id) === Number(id)) ||
      allWords.value.find((w) => Number(w.id) === Number(id))
    await api(`/words/${id}`, { method: 'DELETE' })
    words.value = words.value.filter((w) => Number(w.id) !== Number(id))
    allWords.value = allWords.value.filter((w) => Number(w.id) !== Number(id))
    if (word) {
      const section = sections.value.find((s) => Number(s.id) === Number(word.section_id))
      if (section) section.word_count = Math.max(0, (section.word_count || 1) - 1)
    }
    await fetchStats()
  }

  async function markAsLearned(id) {
    const res = await api(`/words/${id}/learn`, { method: 'POST' })
    words.value = words.value.filter((w) => Number(w.id) !== Number(id))
    await Promise.all([fetchSections(), fetchAllWords(), fetchStats()])
    return res
  }

  async function markAsUnlearned(id, targetSectionId) {
    const res = await api(`/words/${id}/unlearn`, {
      method: 'POST',
      body: JSON.stringify({ targetSectionId }),
    })
    words.value = words.value.filter((w) => Number(w.id) !== Number(id))
    await Promise.all([fetchSections(), fetchAllWords(), fetchStats()])
    return res
  }

  async function moveWord(id, targetSectionId) {
    const res = await api(`/words/${id}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ targetSectionId }),
    })
    words.value = words.value.filter((w) => Number(w.id) !== Number(id))
    await Promise.all([fetchSections(), fetchAllWords(), fetchStats()])
    return res
  }

  async function fetchStats() {
    const data = await api('/quiz/stats')
    stats.value = data.stats
  }

  function reset() {
    sections.value = []
    words.value = []
    allWords.value = []
    starterPacks.value = []
    stats.value = null
    loading.value = false
  }

  return {
    sections,
    words,
    allWords,
    starterPacks,
    stats,
    loading,
    fetchSections,
    fetchStarterPacks,
    importPack,
    createSection,
    updateSection,
    deleteSection,
    fetchWords,
    fetchAllWords,
    addWord,
    updateWord,
    toggleFavorite,
    batchImport,
    deleteWord,
    markAsLearned,
    markAsUnlearned,
    moveWord,
    fetchStats,
    reset,
  }
})
