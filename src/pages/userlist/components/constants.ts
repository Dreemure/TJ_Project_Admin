/**
 * 用户管理三个页面共用的下拉选项。
 *
 * 老项目这些字典在 `utils/commonData.js` 里，本项目不建全局字典文件（避免又长成一个大杂烩），
 * 只在用到它们的页面目录下放一份。
 */

/** 状态筛选 / 状态列：1 = 正常，0 = 禁用（与后端 `UserStatus{0 禁止使用,1 已激活}` 一致） */
export const STATUS_OPTIONS = [
  { label: '正常', value: 1 },
  { label: '禁用', value: 0 },
] as const

/**
 * 性别：0 = 男，1 = 女。
 *
 * ⚠️ 老项目 `commonData.js` 的 `sexData` 写的是 `1 = 男 / 2 = 女`，但它自己的 el-radio 绑的是
 * **数组下标**（`:label="index"`），实际提交的就是 0/1 —— 真正错的是那份字典，不是提交值。
 * 后端 `UserDTO.gender` 是 `@EnumValid({0,1})`，`user_detail.gender` 列注释 `0-男性，1-女性`，
 * 列表里也是 `gender == 0 ? '男' : '女'`，所以这里统一用 0/1，别再照抄 `sexData`。
 */
export const GENDER_OPTIONS = [
  { label: '男', value: 0 },
  { label: '女', value: 1 },
] as const
