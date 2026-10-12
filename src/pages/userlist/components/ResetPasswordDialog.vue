<script setup lang="ts">
/**
 * 重置密码确认弹窗（学员 / 教师 / 后台用户共用，迁移自老项目三份 `resetpassword.vue`）。
 *
 * 文案逐字保留：`请确认，是否重置 {name} 的密码？` +
 * `重置后，初始密码为 123456 ，请通知{学员|教师|用户}尽快修改密码`。
 * 初始密码不是前端定的，来自后端 `UserConstants.DEFAULT_PASSWORD`，这里只是照着提示。
 */
/** 后端 `PUT /user/v2/users/{id}/password/default` 会把密码重置成这个值 */
const DEFAULT_PASSWORD = '123456'

const visible = defineModel<boolean>({ required: true })

defineProps<{
  /** 被重置的用户名（列表行的 `name`） */
  userName: string
  /** 提示语里的称谓：学员 / 教师 / 用户 */
  subjectLabel: string
  /** 提交态：由父级的重置动作控制 */
  loading?: boolean
}>()

const emit = defineEmits<{ (e: 'confirm'): void }>()
</script>

<template>
  <el-dialog v-model="visible" title="重置密码" width="460px" :show-close="false">
    <p class="dialog-line">
      请确认，是否重置
      <span class="ft-wt-600">{{ userName }}</span>
      的密码？
    </p>
    <p class="dialog-line">
      重置后，初始密码为
      <span class="ft-cl-main">{{ DEFAULT_PASSWORD }}</span>
      ，请通知{{ subjectLabel }}尽快修改密码
    </p>

    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="loading" @click="emit('confirm')">重置</el-button>
    </template>
  </el-dialog>
</template>

<style lang="scss" scoped>
.dialog-line {
  line-height: 2;
  color: var(--color-font1);
}
</style>
