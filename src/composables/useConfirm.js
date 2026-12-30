import { reactive } from 'vue'

const state = reactive({
  open: false,
  title: '',
  message: '',
  confirmText: 'Onayla',
  cancelText: 'Vazgeç',
  danger: false,
  resolve: null,
})

export function confirmDialog(options) {
  const opts = typeof options === 'string' ? { message: options } : options || {}
  return new Promise((resolve) => {
    if (state.resolve) {
      state.resolve(false)
    }
    state.title = opts.title || 'İşlemi Onaylayın'
    state.message = opts.message || ''
    state.confirmText = opts.confirmText || (opts.danger ? 'Sil' : 'Onayla')
    state.cancelText = opts.cancelText || 'Vazgeç'
    state.danger = Boolean(opts.danger)
    state.resolve = resolve
    state.open = true
  })
}

export function resolveConfirm(result) {
  const fn = state.resolve
  state.open = false
  state.resolve = null
  if (fn) fn(Boolean(result))
}

export function useConfirmState() {
  return state
}
