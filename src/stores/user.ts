import { ref } from 'vue'
import { defineStore } from 'pinia'

export const useCounterStore = defineStore(
  'user',
  () => {
    const token = ref('null')

    return { token }
  },
  {
    persist: true,
  },
)
