/**
 * 格式化工具单元测试。
 *
 * 这些函数直接决定表格里显示给运营的数字：**金额单位是分**、时间是后端 `yyyy-MM-dd HH:mm:ss`，
 * 一旦换算写错，界面上是"看起来正常但差 100 倍"的错误，最难被发现 —— 所以必须锁住。
 */
import { describe, expect, it } from 'vite-plus/test'

import {
  decimalsReplenish,
  formatDateTime,
  formatSeconds,
  formatTime,
  formatTimeOrdinary,
  inputNum,
  numLetter,
  removeHTMLTag,
  validateTextLength,
} from '../utils/format'
import { fenToYuan, sameId } from '../api/types'

describe('decimalsReplenish（分 → 元）', () => {
  it('按分换算成两位小数', () => {
    expect(decimalsReplenish(12345)).toBe('123.45')
    expect(decimalsReplenish(100)).toBe('1.00')
    expect(decimalsReplenish(1)).toBe('0.01')
  })

  it('空值 / 非数字兜底成 0.00', () => {
    expect(decimalsReplenish(null)).toBe('0.00')
    expect(decimalsReplenish(undefined)).toBe('0.00')
    expect(decimalsReplenish(Number.NaN)).toBe('0.00')
  })
})

describe('fenToYuan', () => {
  it('与 decimalsReplenish 口径一致', () => {
    expect(fenToYuan(199900)).toBe('1999.00')
    expect(fenToYuan(null)).toBe('0.00')
  })
})

describe('formatTimeOrdinary / formatDateTime', () => {
  it('把后端时间串格式化成老项目同款（点分隔）', () => {
    expect(formatTimeOrdinary('2026-10-12 14:03:45')).toBe('2026.10.12 14:03:45')
    expect(formatDateTime('2026-10-12 14:03:45')).toBe('2026-10-12 14:03:45')
  })

  it('解析不了返回 null（页面用 ?? 兜底），绝不产出 Invalid Date', () => {
    expect(formatTimeOrdinary('')).toBeNull()
    expect(formatTimeOrdinary('not-a-date')).toBeNull()
    expect(formatTimeOrdinary(null)).toBeNull()
  })
})

describe('formatTime（el-table formatter）', () => {
  it('返回值必须是 string（null 过不了 formatter 的类型）', () => {
    expect(formatTime({ updateTime: '2026-10-12 14:03:45' }, { property: 'updateTime' })).toBe(
      '2026.10.12 14:03:45',
    )
    expect(formatTime({}, { property: 'updateTime' })).toBe('')
  })
})

describe('validateTextLength（中文按 1、英文按 0.5）', () => {
  it('超出上限时截断并给出当前长度', () => {
    // '中文abc'：中(1)+文(1)+a(0.5)+b(0.5)=3 刚好达到上限，所以 a 与 b 都能留下
    const result = validateTextLength('中文abc', 3)
    expect(result.numVal).toBe(3)
    expect(result.val).toBe('中文ab')
  })

  it('未超限时原样返回', () => {
    expect(validateTextLength('ab', 10)).toEqual({ numVal: 1, val: 'ab' })
  })

  it('四个中文超出上限 3 时只留前 3 个字', () => {
    expect(validateTextLength('天机学堂', 3)).toEqual({ numVal: 3, val: '天机学' })
  })
})

describe('其它小工具', () => {
  it('inputNum 只保留数字', () => {
    expect(inputNum('0a12b')).toBe('12')
  })

  it('numLetter 1 → A', () => {
    expect(numLetter(1)).toBe('A')
    expect(numLetter(2)).toBe('B')
  })

  it('removeHTMLTag 去掉标签与 &nbsp;', () => {
    expect(removeHTMLTag('<p>你好&nbsp;世界</p>')).toBe('你好 世界')
  })

  it('formatSeconds 输出 HH:mm:ss', () => {
    expect(formatSeconds(3661)).toBe('01:01:01')
    expect(formatSeconds(null)).toBe('00:00:00')
  })
})

describe('sameId（雪花号是字符串、小 id 是数字）', () => {
  it('string / number 混用也能正确比较', () => {
    expect(sameId(42, '42')).toBe(true)
    expect(sameId('1587999779978223618', '1587999779978223618')).toBe(true)
    expect(sameId('1587999779978223618', '1587999779978223600')).toBe(false)
    expect(sameId(null, 1)).toBe(false)
  })
})
