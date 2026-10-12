<script setup lang="ts">
/**
 * 查看优惠券兑换码弹层。
 *
 * 对应老项目 `tj-admin/src/pages/marketing/components/RedeemLook.vue`：
 *   - tab 是 `redeemTypeData`（1 未兑换 / 2 已兑换），老项目用 tab 下标（'0'/'1'）反推状态，
 *     这里直接把状态值当 tab name，少一层下标映射；
 *   - 列表只展示 `code`，分页 `page-sizes=[20,40,60,80]`，与老项目一致；
 *   - 老项目那段注释掉的 `codeDownload`（导出 优惠券兑换码.xls）不迁移：
 *     后端只有兑换码分页查询，没有导出接口（docs/tj-admin-inventory.md §6 第 9 条）。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useRequest } from 'vue-hooks-plus'

import { REDEEM_TYPE_OPTIONS, queryExchangeCodePage, type ExchangeCodeVO } from '@/api/marketing'
import { unwrapData, type PageDTO } from '@/api/types'

const props = defineProps<{
  visible: boolean
  /** 优惠券 id：雪花号按字符串透传，不做 Number() 转换 */
  couponId: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

/** el-dialog 需要双向绑定，但 prop 不能直接写 —— 用带 getter/setter 的 computed 转发 */
const visible = computed<boolean>({
  get: () => props.visible,
  set: (value) => emit('update:visible', value),
})

/** 默认停在「未兑换」（status 1） */
const activeTab = ref('1')
const query = reactive<{ pageNo: number; pageSize: number; status: number }>({
  pageNo: 1,
  pageSize: 20,
  status: 1,
})

const { data, loading, refresh } = useRequest(
  () =>
    queryExchangeCodePage({
      couponId: props.couponId,
      status: query.status,
      pageNo: query.pageNo,
      pageSize: query.pageSize,
    }),
  {
    // 没有券 id（或弹层没打开）时不要发请求
    ready: computed(() => props.visible && props.couponId !== ''),
    // 不传 initialData：vue-hooks-plus「formatResult + initialData」重载要求 initialData 是原始响应体，
    // 解包后的分页结构过不了类型检查，用 `?? []` / `?? 0` 兜底即可
    formatResult: unwrapData<PageDTO<ExchangeCodeVO>>,
  },
)

const codes = computed<ExchangeCodeVO[]>(() => data.value?.list ?? [])
const total = computed<number>(() => data.value?.total ?? 0)

// ready 只在 false → true 时自动执行一次；同一个券第二次打开弹层必须手动重取
watch(
  () => [props.visible, props.couponId],
  () => {
    if (!props.visible || props.couponId === '') return
    query.pageNo = 1
    query.status = Number(activeTab.value)
    void refresh()
  },
)

/** 切 tab：tab name 就是兑换码状态值 */
function handleTabChange(name: string | number): void {
  query.status = Number(name)
  query.pageNo = 1
  void refresh()
}

function handlePageChange(page: number): void {
  query.pageNo = page
  void refresh()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNo = 1
  void refresh()
}

function handleClose(): void {
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" title="查看优惠券兑换码" width="640px">
    <el-tabs v-model="activeTab" @tab-change="handleTabChange">
      <el-tab-pane
        v-for="item in REDEEM_TYPE_OPTIONS"
        :key="item.value"
        :label="item.label"
        :name="String(item.value)"
      />
    </el-tabs>

    <div v-loading="loading" class="redeem-box">
      <ul v-if="codes.length > 0">
        <li v-for="item in codes" :key="item.id">{{ item.code }}</li>
      </ul>
      <el-empty v-else description="暂无兑换码" />
    </div>

    <el-pagination
      v-if="total > 0"
      class="marg-tp-15 fx-ct"
      layout="total, sizes, prev, pager, next, jumper"
      :total="total"
      :current-page="query.pageNo"
      :page-size="query.pageSize"
      :page-sizes="[20, 40, 60, 80]"
      @current-change="handlePageChange"
      @size-change="handleSizeChange"
    />

    <template #footer>
      <el-button type="primary" @click="handleClose">我知道了</el-button>
    </template>
  </el-dialog>
</template>

<style scoped lang="scss">
/* 老项目是一列纯文本码，这里限制高度避免码多时弹层无限长 */
.redeem-box {
  min-height: 120px;
  max-height: 320px;
  overflow-y: auto;

  li {
    padding: 4px 0;
    color: var(--color-font1);
  }
}
</style>
