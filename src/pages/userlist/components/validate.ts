/**
 * 用户管理（学员 / 教师 / 后台用户）三个页面共用的表单校验。
 *
 * 为什么抽出来：老项目 `utils/validate.js` 里 `validatePhone` / `validateuserPhone` /
 * `validatestudentsPhone` 是三个只有文案不同的函数，`validateContacts` / `validateContent`
 * 也是同一套正则换个字符集。搬过来没必要在三个页面复制六份。
 */
import type { FormItemRule } from 'element-plus'

import { checkCellPhone } from '@/api/user'

/**
 * 手机号正则：与 `pages/login/index.vue` 的 `PHONE_REGEX` 完全同一份（老项目 `verifyPone`）。
 *
 * ⚠️ 后端 `RegexConstants.PHONE_PATTERN` 口径更窄（不含 16x 段、`14` 只认 4579、`19` 只认 89），
 * 前端按老口径先放行，真到不了后端的号段由后端报"手机号格式错误"，前端不重复拦截。
 */
export const PHONE_REGEX =
  /^(13[0-9]|14[01456879]|15[0-35-9]|16[2567]|17[0-8]|18[0-9]|19[0-35-9])\d{8}$/

/**
 * 教师名称：只允许中英文。
 *
 * 保留老项目 `[^\a-\z\A-\Z\u4E00-\u9FA5]$` 的语义（去掉了没有意义的 `\a` 转义与有状态的 `g`）。
 * 注意这条正则带 `$`，实际只校验**最后一个字符**——老项目就是这个口径，迁移不改校验强度，
 * 否则历史数据（例如"张三1"）在编辑时会突然过不了校验。
 */
export const NAME_INVALID_PATTERN = /[^a-zA-Z\u4E00-\u9FA5]$/

/** 岗位：允许中英文与数字（老项目 `validateContent`） */
export const JOB_INVALID_PATTERN = /[^a-zA-Z0-9\u4E00-\u9FA5]$/

/** `FormItemRule['validator']` 的非空别名（element-plus 对 async-validator 的封装） */
type Validator = NonNullable<FormItemRule['validator']>

/**
 * 把校验器拿到的值收敛成字符串。
 *
 * async-validator 的 `value` 是 `any`，这里就地收窄，避免 `any` 扩散进业务代码（lint 也禁止 `any`）。
 */
function toText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (value == null) return ''
  // 只接受能安全字符串化的原始类型：对象/数组直接按空串处理，
  // 否则会出现 `[object Object]` 这种"看着像数据、其实是垃圾"的校验输入
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

/** 手机号校验器工厂：空值 / 格式错误两类文案由调用方给（三个模块文案不同，老项目也不统一） */
export function createPhoneValidator(messages: { empty: string; invalid: string }): Validator {
  return (_rule, value, callback) => {
    const phone = toText(value)
    if (!phone) {
      callback(new Error(messages.empty))
      return
    }
    if (!PHONE_REGEX.test(phone)) {
      callback(new Error(messages.invalid))
      return
    }
    callback()
  }
}

/**
 * 手机号是否已被占用（失焦时预校验）。
 *
 * 与老项目的差异：老项目 `checkPhone` 判断 `res.data.exists === true`，
 * 新后端 `GET /user/v2/users/checkCellphone` 返回的是 **true = 号码可用**，判断要反过来。
 * 接口不可用时**不拦截**（后端没启动是常态，不能因此让表单彻底提交不了）。
 *
 * @param message 已占用时的提示文案（三个模块文案不同）
 * @param isUnchanged 编辑场景：手机号与详情里的原值相同就跳过查重，否则必然命中"自己"
 */
export function createPhoneTakenValidator(
  message: string,
  isUnchanged?: (phone: string) => boolean,
): Validator {
  return (_rule, value, callback) => {
    const phone = toText(value)
    // 格式不对就交给 `createPhoneValidator` 报错，这里不重复提示
    if (!PHONE_REGEX.test(phone)) return
    if (isUnchanged?.(phone)) return
    void checkCellPhone(phone)
      .then((res) => {
        if (res?.data === false) callback(new Error(message))
      })
      .catch(() => {
        // 拦截器已提示网络/权限问题，校验本身放行
      })
  }
}

/** 名称 / 岗位这类文本校验器工厂：`empty` 必给，`invalid` + `invalidPattern` 成对给 */
export function createTextValidator(options: {
  empty: string
  invalid?: string
  invalidPattern?: RegExp
}): Validator {
  return (_rule, value, callback) => {
    const text = toText(value)
    if (!text) {
      callback(new Error(options.empty))
      return
    }
    const { invalid, invalidPattern } = options
    if (invalid && invalidPattern && invalidPattern.test(text)) {
      callback(new Error(invalid))
      return
    }
    callback()
  }
}
