/**
 * 媒资上传队列的共享类型。
 *
 * 单独一个文件是因为它被页面（`media/index.vue`）和「上传中」表格（`UploadCenter.vue`）同时使用，
 * 而 `<script setup>` 里不能写 `export`，类型只能放在这种普通模块里。
 * 放在 `components/` 下也不会被文件式路由扫成页面（`vite.config.ts` 里排除了 `**\/components/**`）。
 */

/** 队列行状态：`uploading` 传输中 / `saving` 传输完成、正在向后端登记媒资 / `error` 失败 / `canceled` 用户取消 */
export type MediaUploadTaskStatus = 'uploading' | 'saving' | 'error' | 'canceled'

/** 「上传中」列表的一行（纯前端状态，由 el-upload 的 `http-request` 与上传进度回调驱动） */
export interface MediaUploadTask {
  /** el-upload 给每个文件分配的 uid：取消 / 重新上传 / 删除都靠它定位 */
  uid: number
  name: string
  /** 字节数，展示时换算成 MB */
  size: number
  /** 上传进度 0-100 */
  percent: number
  status: MediaUploadTaskStatus
  /** 失败原因（状态列在没有进度条时显示它） */
  error?: string
}
