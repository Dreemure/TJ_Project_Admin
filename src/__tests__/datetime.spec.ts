/**
 * 时间工具单元测试 —— **这是本次 dayjs 改造的回归防线**。
 *
 * 为什么值得专门写一整份测试：这些函数的返回值直接渲染在页面上，
 * "手写 `padStart` → dayjs"这类替换最容易出的错**不是崩溃，而是格式悄悄变了**
 * （`YYYY.MM.DD` 变成 `YYYY-MM-DD`、`HH:mm:ss` 少了补零），
 * 界面看着正常、没人报错，但老后台用户的既定习惯被改掉了。
 *
 * 所以这里的断言分两类：
 *   1. **逐字锁格式**：每个函数的输出与改造前的老实现（`padStart` 版本）完全一致；
 *   2. **边界与兜底**：空值 / 非法值必须给出既定兜底，绝不产出 `Invalid Date` 或 `NaN`。
 *
 * ⚠️ 改这个文件里的期望值 = 改页面显示效果，属于产品决策，不是重构。
 */
import { describe, expect, it } from 'vite-plus/test'

import {
  DATE_FORMAT,
  dayjs,
  endOfDayDefault,
  formatDate,
  formatDateTime,
  formatDurationParts,
  formatSeconds,
  formatTime,
  formatTimeOrdinary,
  formatYear,
  isBeforeDaysAgo,
  isBeforeNow,
  lastFullHour,
  parse,
  rangeDefaultTime,
  rangeToSeconds,
} from '../utils/datetime'

describe('parse（安全解析）', () => {
  it('接受字符串 / 时间戳 / Date', () => {
    expect(parse('2026-10-12 14:03:45')?.isValid()).toBe(true)
    expect(parse(dayjs('2026-10-12 14:03:45').valueOf())?.isValid()).toBe(true)
    expect(parse(new Date(2026, 9, 12, 14, 3, 45))?.isValid()).toBe(true)
  })

  it('空值 / 非法值 / 非日期类型一律返回 null（页面用 ?? 兜底）', () => {
    expect(parse('')).toBeNull()
    expect(parse('not-a-date')).toBeNull()
    expect(parse(null)).toBeNull()
    expect(parse(undefined)).toBeNull()
    // 对象不能做字符串化（会得到 [object Object]），必须直接判非日期类型
    expect(parse({})).toBeNull()
    expect(parse([])).toBeNull()
  })
})

describe('formatTimeOrdinary（老后台表格时间列：点分隔）', () => {
  it('输出 `YYYY.MM.DD HH:mm:ss` —— 与改造前的老实现逐字一致', () => {
    expect(formatTimeOrdinary('2026-10-12 14:03:45')).toBe('2026.10.12 14:03:45')
    expect(formatTimeOrdinary('2026-01-02 00:00:00')).toBe('2026.01.02 00:00:00')
  })

  it('月份 / 日 / 时分秒都补零（老实现是 padStart，这里必须一样）', () => {
    expect(formatTimeOrdinary('2026-01-02 03:04:05')).toBe('2026.01.02 03:04:05')
  })

  it('解析不了返回 null，绝不产出 Invalid Date', () => {
    expect(formatTimeOrdinary('')).toBeNull()
    expect(formatTimeOrdinary('not-a-date')).toBeNull()
    expect(formatTimeOrdinary(null)).toBeNull()
    expect(formatTimeOrdinary(undefined)).toBeNull()
  })
})

describe('formatDateTime / formatDate', () => {
  it('formatDateTime 输出 `YYYY-MM-DD HH:mm:ss`（横杠，详情页用）', () => {
    expect(formatDateTime('2026-10-12 14:03:45')).toBe('2026-10-12 14:03:45')
    expect(formatDateTime('')).toBeNull()
  })

  it('formatDate 只保留日期部分 `YYYY-MM-DD`', () => {
    expect(formatDate('2026-10-12 14:03:45')).toBe('2026-10-12')
    expect(formatDate(null)).toBeNull()
  })

  it('formatYear = 今天，格式 `YYYY-MM-DD`（订单列表的默认下单时间用它）', () => {
    expect(formatYear()).toBe(dayjs().format('YYYY-MM-DD'))
    expect(formatYear()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('formatTime（el-table formatter）', () => {
  it('返回 string —— formatter 的类型不接受 null', () => {
    expect(formatTime({ updateTime: '2026-10-12 14:03:45' }, { property: 'updateTime' })).toBe(
      '2026.10.12 14:03:45',
    )
    expect(formatTime({}, { property: 'updateTime' })).toBe('')
    expect(formatTime({ updateTime: 'bad' }, { property: 'updateTime' })).toBe('')
  })
})

describe('formatSeconds（秒 → HH:mm:ss，媒资时长列）', () => {
  it('与老实现的 padStart 版本输出一致', () => {
    expect(formatSeconds(3661)).toBe('01:01:01')
    expect(formatSeconds(0)).toBe('00:00:00')
    expect(formatSeconds(59)).toBe('00:00:59')
    expect(formatSeconds(3600)).toBe('01:00:00')
    expect(formatSeconds(86399)).toBe('23:59:59')
  })

  it('超过 24 小时不回绕成 00:xx:xx（HH 继续往上加）', () => {
    // 这里踩过一个真实的坑：`dayjs.duration(86400,'seconds').format('HH:mm:ss')` 是 **`00:00:00`**
    // （duration 的 HH 是一天内的钟点，24 小时会进位成 1 天），而老实现是
    // `Math.floor(total/3600)` 直接拼，给 `24:00:00`。`formatSeconds` 里对 ≥24 小时单独走了分支。
    expect(formatSeconds(86400)).toBe('24:00:00')
    expect(formatSeconds(90061)).toBe('25:01:01')
  })

  it('空值 / NaN / 负数一律 `00:00:00`，不出现空串或 NaN', () => {
    expect(formatSeconds(null)).toBe('00:00:00')
    expect(formatSeconds(undefined)).toBe('00:00:00')
    expect(formatSeconds(Number.NaN)).toBe('00:00:00')
    expect(formatSeconds(-5)).toBe('00:00:00')
  })
})

describe('formatDurationParts（秒 → H:mm:ss / mm:ss）', () => {
  it('不足一小时省略小时位', () => {
    expect(formatDurationParts(200)).toBe('3:20')
    expect(formatDurationParts(59)).toBe('0:59')
  })

  it('满一小时给 H:mm:ss', () => {
    expect(formatDurationParts(3661)).toBe('1:01:01')
  })

  it('空值兜底成 0:00', () => {
    expect(formatDurationParts(null)).toBe('0:00')
    expect(formatDurationParts(Number.NaN)).toBe('0:00')
  })
})

describe('isBeforeNow / isBeforeDaysAgo（时间比较）', () => {
  it('isBeforeNow 对过去为 true、对未来为 false', () => {
    expect(isBeforeNow(dayjs().subtract(1, 'hour'))).toBe(true)
    expect(isBeforeNow(dayjs().add(1, 'hour'))).toBe(false)
  })

  it('isBeforeNow 对不可解析的值返回 false（视作"未过期"，与改造前 NaN 比较的行为一致）', () => {
    expect(isBeforeNow(null)).toBe(false)
    expect(isBeforeNow('')).toBe(false)
    expect(isBeforeNow('bad')).toBe(false)
    expect(isBeforeNow(undefined)).toBe(false)
  })

  it('isBeforeDaysAgo 保留老项目 `Date.now() - days*86400000` 的口径', () => {
    expect(isBeforeDaysAgo(dayjs().subtract(2, 'day'), 1)).toBe(true)
    expect(isBeforeDaysAgo(dayjs().add(1, 'day'), 1)).toBe(false)
    // ⚠️ 老口径下"25 小时前"就算过期（而不是"早于今天"）——这条断言就是把这个行为钉住
    expect(isBeforeDaysAgo(dayjs().subtract(25, 'hour'), 1)).toBe(true)
    expect(isBeforeDaysAgo(dayjs().subtract(1, 'hour'), 1)).toBe(false)
  })
})

describe('lastFullHour（工作台「更新时间」= 上一个整点）', () => {
  it('分钟秒归零，且落在一个小时以内', () => {
    const value = lastFullHour()
    expect(value.minute()).toBe(0)
    expect(value.second()).toBe(0)
    expect(value.millisecond()).toBe(0)
    // "上一个整点"最多比现在早 59 分 59 秒 → 用分钟衡量上限是 119（当前分钟 + 60）
    expect(dayjs().diff(value, 'minute')).toBeLessThanOrEqual(dayjs().minute() + 60)
    expect(dayjs().diff(value, 'hour')).toBeGreaterThanOrEqual(0)
  })
})

describe('endOfDayDefault / rangeDefaultTime（时间选择器默认时刻）', () => {
  it('默认时刻固定为 23:59:59（老项目用 2000-03-01 只取时分秒）', () => {
    const end = dayjs(endOfDayDefault())
    expect(end.hour()).toBe(23)
    expect(end.minute()).toBe(59)
    expect(end.second()).toBe(59)
  })

  it('rangeDefaultTime 第二项就是 23:59:59', () => {
    const [, end] = rangeDefaultTime()
    expect(dayjs(end).hour()).toBe(23)
    expect(dayjs(end).minute()).toBe(59)
  })
})

describe('rangeToSeconds（报表筛选区间 → 秒级时间戳）', () => {
  it('begin 取当天 00:00:00、end 取 23:59:59', () => {
    const result = rangeToSeconds(['2026-10-12', '2026-10-13'])
    expect(result).toEqual({
      begin: dayjs('2026-10-12').startOf('day').unix(),
      end: dayjs('2026-10-13').endOf('day').unix(),
    })
  })

  it('区间不完整或不可解析时返回 null', () => {
    expect(rangeToSeconds(null)).toBeNull()
    expect(rangeToSeconds(['2026-10-12', ''])).toBeNull()
  })
})

describe('DATE_FORMAT 常量表', () => {
  it('取值是页面既定的那几种，改动会影响全站显示', () => {
    expect(DATE_FORMAT.dateTimeDot).toBe('YYYY.MM.DD HH:mm:ss')
    expect(DATE_FORMAT.dateTime).toBe('YYYY-MM-DD HH:mm:ss')
    expect(DATE_FORMAT.date).toBe('YYYY-MM-DD')
  })
})

describe('dayjs 插件与语言包（模块副作用）', () => {
  it('duration 插件已 extend —— 否则 dayjs.duration 在运行时才是 undefined', () => {
    expect(typeof dayjs.duration).toBe('function')
    expect(dayjs.duration(60, 'seconds').asMinutes()).toBe(1)
  })

  it('语言包是 zh-cn', () => {
    expect(dayjs.locale()).toBe('zh-cn')
  })
})
