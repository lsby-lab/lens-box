import { z } from 'zod'

let 文字 = z.string().refine((值) => /[\uD800-\uDFFF]/u.test(值) === false, '文本含有不完整的字符')
let 消息定义 = z
  .object({
    说话人: 文字.refine((值) => 值.length > 0 && 值.trim() === 值, '说话人不能为空或包含首尾空白'),
    正文: 文字.refine((值) => 值.trim().length > 0, '正文不能为空'),
    时刻毫秒: z.number().int().nonnegative().safe().optional(),
  })
  .strict()

export type 消息 = z.infer<typeof 消息定义>
export type 话轮 = {
  说话人: string
  消息数: number
  字数: number
  问号组数: number
  问号结尾: boolean
  轮内间隔: number[]
  接话间隔: number | null
}

function 间隔(前: number | undefined, 后: number | undefined): number | null {
  return 前 === undefined || 后 === undefined ? null : 后 - 前
}

function 分轮(各条: 消息[]): 话轮[] {
  let 结果: 话轮[] = []
  let 上个已知时刻: number | undefined
  let 上条时刻: number | undefined
  for (let { 说话人, 正文, 时刻毫秒 } of 各条) {
    if (时刻毫秒 !== undefined) {
      if (上个已知时刻 !== undefined && 时刻毫秒 < 上个已知时刻) throw new RangeError('同一段对话的时刻不能倒退')
      上个已知时刻 = 时刻毫秒
    }
    let 时差 = 间隔(上条时刻, 时刻毫秒)
    上条时刻 = 时刻毫秒
    let 轮 = 结果.at(-1)
    if (轮 === undefined || 轮.说话人 !== 说话人) {
      轮 = { 说话人, 消息数: 0, 字数: 0, 问号组数: 0, 问号结尾: false, 轮内间隔: [], 接话间隔: 时差 }
      结果.push(轮)
    } else if (时差 !== null) {
      轮.轮内间隔.push(时差)
    }
    轮.消息数++
    轮.字数 += Array.from(正文.replace(/\s/gu, '')).length
    轮.问号组数 += 正文.match(/[?？]+/gu)?.length ?? 0
    轮.问号结尾 = /[?？]$/u.test(正文.trimEnd())
  }
  return 结果
}

export let 语料定义 = z
  .array(z.array(消息定义).min(1))
  .min(1)
  .transform((段) => 段.map(分轮))
export let 选项定义 = z.object({ 短回应上限: z.number().int().positive().safe().default(3) }).strict()
export type 节奏选项 = z.input<typeof 选项定义>
