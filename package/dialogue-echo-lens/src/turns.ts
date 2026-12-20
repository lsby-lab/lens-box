import { z } from 'zod'

let 文字定义 = z.string().refine((文) => /[\uD800-\uDFFF]/u.test(文) === false, '文本含有不完整的字符')
export let 标签 = 文字定义.refine((值) => 值.length > 0 && 值.trim() === 值, '两端不能有空白')
let 偏移 = z.number().int().nonnegative()
let 发言定义 = z
  .object({
    说话人: 标签,
    正文: 文字定义.refine((文) => 文.trim().length > 0, '正文不能为空'),
    排除: z.array(z.tuple([偏移, 偏移])).optional(),
  })
  .strict()

export type 发言 = z.infer<typeof 发言定义>
export type 位置 = { 消息序号: number; 起点: number; 终点: number }
type 片段 = { 消息序号: number; 起点: number; 文字: string }
export type 话轮 = { 说话人: string; 片段: 片段[] }

function 保留片段({ 正文, 排除 }: 发言, 消息序号: number): 片段[] {
  let 结果: 片段[] = []
  let 起点 = 0
  function 保留至(终点: number): void {
    let 文字 = 正文.slice(起点, 终点)
    if (文字.trim().length > 0) 结果.push({ 消息序号, 起点, 文字 })
  }
  function 切断字符(位置: number): boolean {
    return /[\uD800-\uDBFF]/u.test(正文.charAt(位置 - 1)) && /[\uDC00-\uDFFF]/u.test(正文.charAt(位置))
  }
  for (let [左, 右] of 排除 ?? []) {
    if (左 < 起点 || 左 >= 右 || 右 > 正文.length || 切断字符(左) || 切断字符(右)) {
      throw new RangeError('排除区间须有序、非空、互不重叠，且在正文的字符边界内')
    }
    保留至(左)
    起点 = 右
  }
  保留至(正文.length)
  return 结果
}

export let 语料定义 = z
  .array(z.array(发言定义).min(1))
  .min(1)
  .transform((段) => 段.map(划分话轮))

function 划分话轮(发言序列: readonly 发言[]): 话轮[] {
  let 结果: 话轮[] = []
  for (let [序号, 项] of 发言序列.entries()) {
    let 上一轮 = 结果.at(-1)
    let 片段 = 保留片段(项, 序号)
    if (上一轮?.说话人 === 项.说话人) 上一轮.片段.push(...片段)
    else 结果.push({ 说话人: 项.说话人, 片段 })
  }
  return 结果
}

export function 命中位置(轮: 话轮, 表达: string): 位置[] {
  let 结果: 位置[] = []
  for (let { 消息序号, 文字, 起点 } of 轮.片段) {
    for (let i = 文字.indexOf(表达); i >= 0; i = 文字.indexOf(表达, i + 1)) {
      结果.push({ 消息序号, 起点: 起点 + i, 终点: 起点 + i + 表达.length })
    }
  }
  return 结果
}
