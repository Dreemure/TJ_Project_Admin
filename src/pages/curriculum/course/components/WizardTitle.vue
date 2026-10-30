<script setup lang="ts">
/**
 * 向导小标题 + 内容合规提示。
 *
 * 对齐老项目 `tj-admin/src/pages/curriculum/course/components/Title.vue`：
 * 左边是当前步骤名，右边是国家相关规定提示，文案逐字保留。
 */
import { wizardStepTitle } from '../types'

defineProps<{ active: number }>()
</script>

<template>
  <div class="fx-al-ct marg-bt-15">
    <span class="ft-16 ft-wt-600">{{ wizardStepTitle(active) }}</span>
    <span class="ft-12 ft-cl-2 marg-lf-10">
      请您遵守国家相关规定，切勿上传低俗色情、暴力恐怖、谣言诈骗、侵权盗版等相关内容！
    </span>
  </div>
</template>
