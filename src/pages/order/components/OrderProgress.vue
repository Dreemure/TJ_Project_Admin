<script setup lang="ts">
/**
 * 订单进度（迁移自 `tj-admin/src/pages/order/components/detailBaseInfo.vue` 的「订单进度」块）。
 *
 * 老项目这一块渲染两样东西：
 *   1. 状态图 `statusArr[status-1].img` + `refundStatusArr[refundStatus-1].msg`
 *      —— 那 11 张 png（`icon-wzf` / `icon-yzf` / … / `icon-sb`）在 `src/assets/` 里**不存在**
 *      （`docs/tj-admin-inventory.md` §6.8），因此这里不渲染图片，改成文案：后端 `message` +
 *      本地退款状态字典，信息量等价且不会出现破图；
 *   2. `el-steps` 每个节点（`name` + `formatTimeOrdinary(time)`）。节点数量由后端给，
 *      老项目写死的 `i === 6 ? 'process' : 'success'` 没有意义（节点通常少于 6 个），
 *      这里改成 `el-timeline`：最后一个节点按"进行中"高亮。
 */
import { computed } from 'vue'

import { refundStatusLabelMap, type OrderProgressNodeVO } from '@/api/order'
import { formatTimeOrdinary } from '@/utils/datetime'

const props = defineProps<{
  status?: number
  refundStatus?: number
  message?: string
  nodes?: OrderProgressNodeVO[]
  loading: boolean
}>()

/** 进度节点：后端没给（未支付订单常常没有）时退化成空数组 */
const nodeList = computed(() => props.nodes ?? [])

/** 退款状态文案：`refundStatus` 为空（没申请过退款）时不显示这一行 */
const refundText = computed(() => {
  if (!props.refundStatus) return ''
  return refundStatusLabelMap[props.refundStatus] ?? ''
})
</script>

<template>
  <div v-loading="loading">
    <div class="ft-16 ft-wt-600 marg-bt-15">订单进度</div>

    <div class="status-line fx-al-ct marg-bt-15">
      <span v-if="message" class="ft-14">{{ message }}</span>
      <el-tag v-if="refundText" class="marg-lf-10" type="warning" disable-transitions>
        {{ refundText }}
      </el-tag>
      <span v-if="!message && !refundText" class="ft-14 ft-cl-des">暂无进度信息</span>
    </div>

    <el-timeline v-if="nodeList.length > 0">
      <el-timeline-item
        v-for="(node, index) in nodeList"
        :key="`${node.name}-${index}`"
        :timestamp="formatTimeOrdinary(node.time) ?? ''"
        :type="index === nodeList.length - 1 ? 'primary' : 'success'"
        :hollow="index !== nodeList.length - 1"
      >
        {{ node.name }}
      </el-timeline-item>
    </el-timeline>
    <el-empty v-else description="暂无进度节点" :image-size="60" />
  </div>
</template>
