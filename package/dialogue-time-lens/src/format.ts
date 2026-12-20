import { z } from 'zod'
import type { 时间观察 } from './index.js'

let 方案定义 = z.enum(['0', 'A', 'B', 'C'])
export type 提示方案 = z.infer<typeof 方案定义>

function 表示间隔(毫秒: number): string {
  if (毫秒 === 0) return '0秒'
  if (毫秒 < 1000) return '不足1秒'
  let 总秒 = Math.floor(毫秒 / 1000)
  let 小时 = Math.floor(总秒 / 3600)
  let 分 = Math.floor(总秒 / 60) % 60
  let 秒 = 总秒 % 60
  return [小时 > 0 ? `${小时}小时` : '', 分 > 0 ? `${分}分` : '', 秒 > 0 ? `${秒}秒` : ''].join('')
}

type 当地时刻 = { 日期: string; 钟点: string; 秒: string; 偏移: string }

function 转当地时刻(格式: Intl.DateTimeFormat, 毫秒: number): 当地时刻 {
  let 各项 = 格式.formatToParts(毫秒)
  function 取(名称: Intl.DateTimeFormatPartTypes): string {
    let 项 = 各项.find((元素) => 元素.type === 名称)
    if (项 === undefined) throw new Error(`日期格式缺少字段 ${名称}`)
    return 项.value
  }
  let 年 = 取('year').padStart(4, '0')
  if (取('era') !== 'AD' || 年.length > 4) throw new RangeError('当地年份超出 0001 至 9999 的范围')
  return {
    日期: `${年}-${取('month')}-${取('day')}`,
    钟点: `${取('hour')}:${取('minute')}`,
    秒: 取('second'),
    偏移: 取('timeZoneName'),
  }
}

export function 格式化时间提示(观察: 时间观察, 时区: string, 方案: 提示方案): string {
  let 模式 = 方案定义.parse(方案)
  let 格式 = new Intl.DateTimeFormat('en-GB', {
    timeZone: z.string().min(1).parse(时区),
    era: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'longOffset',
  })
  let 当前 = 转当地时刻(格式, 观察.当前毫秒)
  switch (模式) {
    case '0':
      return ''
    case 'A':
      return `当前 ${当前.钟点}`
    case 'B':
    case 'C': {
      let { 上一条, 另一方上次 } = 观察
      let 直前 = 上一条 === null ? null : 转当地时刻(格式, 上一条.时刻毫秒)
      let 较早 = 模式 === 'C' && 另一方上次 !== null ? 转当地时刻(格式, 另一方上次.时刻毫秒) : null
      let 跨偏移 = [直前, 较早].some((时刻) => 时刻 !== null && 时刻.偏移 !== 当前.偏移)
      function 完整(时刻: 当地时刻): string {
        return `${时刻.日期} ${时刻.钟点}:${时刻.秒}${跨偏移 ? ' ' + 时刻.偏移 : ''}`
      }
      let 各段 = [`当前 ${完整(当前)}`]
      if (上一条 !== null && 直前 !== null) {
        各段.push(`上一条 ${上一条.角色} ${完整(直前)}（${表示间隔(上一条.间隔毫秒)}前）`)
      }
      if (另一方上次 !== null && 较早 !== null) 各段.push(`${另一方上次.角色}上次 ${完整(较早)}`)
      return 各段.join('｜')
    }
  }
}
