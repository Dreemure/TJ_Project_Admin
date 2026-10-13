<script setup lang="ts">
/**
 * 优惠券详情（只读）。
 *
 * 对应老项目 `tj-admin/src/pages/marketing/details.vue`：两块内容 ——
 * 优惠券基本信息（名称/使用范围/类型/领用期限/使用期限）与优惠券推广方式（推广方式/发放数量/每人限领）。
 * 老项目把 `formatRule` 的结果挂在 `res.data.rule` 上，这里直接在模板里调 `formatCouponRule`。
 *
 * 老项目 `res.data.cateInfos` 是没接口填充的死数据，不迁移。
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useRequest } from 'vue-hooks-plus'

import {
  formatCouponRule,
  getObtainWayLabel,
  queryCouponById,
  type CouponDetailVO,
} from '@/api/marketing'
import { unwrapData } from '@/api/types'
import SkeletonBlock from '@/components/SkeletonBlock.vue'
import { formatDateTime } from '@/utils/datetime'

definePage({ meta: { title: '详情' } })

const route = useRoute()
const router = useRouter()

/**
 * 详情 id 从 query 里取（老项目是路径参数 `/marketing/details/:id`）。
 * 一律当字符串：雪花号超过 JS 安全整数，`Number(id)` 会精度丢失。
 */
const couponId = computed<string>(() => (typeof route.query.id === 'string' ? route.query.id : ''))

const { data, loading } = useRequest(() => queryCouponById(couponId.value), {
  // id 缺失时（例如手敲 URL）不发请求，直接走空状态
  ready: computed(() => couponId.value !== ''),
  formatResult: unwrapData<CouponDetailVO>,
})

const detail = computed<CouponDetailVO | undefined>(() => data.value)
const scopes = computed(() => detail.value?.scopes ?? [])

/** 领用期限：老项目两段用 `--` 连接，缺失就是 `--` */
const issueRange = computed<string>(() => {
  const item = detail.value
  if (!item?.issueBeginTime || !item.issueEndTime) return '--'
  return `${formatDateTime(item.issueBeginTime) ?? '--'} -- ${formatDateTime(item.issueEndTime) ?? '--'}`
})

/** 使用期限：固定时间段优先，否则固定天数，都没有则 `--` */
const termRange = computed<string>(() => {
  const item = detail.value
  if (item?.termBeginTime && item.termEndTime) {
    return `${formatDateTime(item.termBeginTime) ?? '--'} -- ${formatDateTime(item.termEndTime) ?? '--'}`
  }
  if (item?.termDays) return `${item.termDays}天`
  return '--'
})

function handleBack(): void {
  void router.push('/marketing')
}
</script>

<template>
  <div>
    <div class="page-card">
      <!-- 加载中给骨架（3 行基本信息 + 3 行推广方式），而不是"空白卡片 + v-loading 遮罩" -->
      <SkeletonBlock v-if="loading && !detail" variant="descriptions" :rows="6" :column-count="1" />

      <template v-else-if="detail">
        <h3 class="ft-16 ft-wt-600 marg-bt-15">优惠券基本信息</h3>
        <div class="detail-row">
          <span class="detail-label">优惠券名称</span>
          <span>{{ detail.name || '--' }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">使用范围</span>
          <span v-if="scopes.length === 0">不限定范围</span>
          <span v-else class="fx-wp">
            <el-tag v-for="item in scopes" :key="item.id" class="marg-rt-10 marg-bt-10">
              {{ item.name }}
            </el-tag>
          </span>
        </div>
        <div class="detail-row">
          <span class="detail-label">优惠券类型</span>
          <span>{{ formatCouponRule(detail) || '--' }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">领用期限</span>
          <span>{{ issueRange }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">使用期限</span>
          <span>{{ termRange }}</span>
        </div>

        <h3 class="ft-16 ft-wt-600 marg-bt-15">优惠券推广方式</h3>
        <div class="detail-row">
          <span class="detail-label">推广方式</span>
          <span>{{ getObtainWayLabel(detail.obtainWay) }}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">发放数量</span>
          <span>{{ detail.totalNum ?? 0 }}张</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">每人限领</span>
          <span>{{ detail.userLimit ?? 0 }}张</span>
        </div>
      </template>
      <!-- id 缺失或后端不可用：给空状态，不白屏 -->
      <el-empty v-else description="暂无优惠券详情" />
    </div>

    <div class="page-card fx-ct">
      <el-button type="primary" @click="handleBack">返回</el-button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.detail-row {
  display: flex;
  margin-bottom: 16px;
  font-size: 14px;
  line-height: 28px;
}

.detail-label {
  flex: 0 0 100px;
  color: var(--color-font2);
}
</style>
