import { z } from 'zod'

let 文字 = z.string().refine((值) => /[\uD800-\uDFFF]/u.test(值) === false, '文本含有不完整的字符')
let 名称 = 文字.refine((值) => 值.length > 0 && 值.trim() === 值, '名称不能为空或包含首尾空白')
let 日期 = z
  .string()
  .date()
  .refine((值) => 值.startsWith('0000') === false, '年份从 0001 开始')
let 书目信息 = { 作者: 名称.optional(), 日期: 日期.optional() }
let 文档定义 = z.object({ 编号: 名称, 正文: 文字, ...书目信息 }).strict()
export let 语料定义 = z
  .array(文档定义)
  .min(1)
  .refine((各篇) => new Set(各篇.map((篇) => 篇.编号)).size === 各篇.length, '文档编号重复')

export let 查询定义 = z
  .object({
    引文: 文字.refine((值) => 值.trim().length > 0, '引文不能为空'),
    文档编号: 名称.optional(),
    出现序号: z.number().int().positive().safe().optional(),
    ...书目信息,
  })
  .strict()
  .refine((项) => 项.出现序号 === undefined || 项.文档编号 !== undefined, '指定出现序号时须同时指定文档编号')

export type 文档 = z.infer<typeof 文档定义>
export type 引文查询 = z.infer<typeof 查询定义>
export type 引文位置 = { 文档编号: string; 出现序号: number; 起点: number; 终点: number }
export type 标注字段 = keyof Omit<引文查询, '引文'>
export type 候选 = 引文位置 & { 冲突字段: 标注字段[]; 缺失字段: 标注字段[] }

export function 逐处核对(篇: 文档, 查询: 引文查询): 候选[] {
  let { 引文 } = 查询
  let 各处: 候选[] = []
  // 从命中起点后一个位置重新找，保留互相重叠的引文。
  for (let i = 篇.正文.indexOf(引文); i >= 0; i = 篇.正文.indexOf(引文, i + 1)) {
    let 出现序号 = 各处.length + 1
    let 冲突字段: 标注字段[] = []
    let 缺失字段: 标注字段[] = []
    let 实际 = { 文档编号: 篇.编号, 作者: 篇.作者, 日期: 篇.日期, 出现序号 }
    let 字段表: 标注字段[] = ['文档编号', '作者', '日期', '出现序号']
    for (let 字段 of 字段表) {
      if (查询[字段] === undefined) continue
      if (实际[字段] === undefined) 缺失字段.push(字段)
      else if (查询[字段] !== 实际[字段]) 冲突字段.push(字段)
    }
    各处.push({ 文档编号: 篇.编号, 出现序号, 起点: i, 终点: i + 引文.length, 冲突字段, 缺失字段 })
  }
  return 各处
}
