import { z } from 'zod'

export let 非空文本 = z
  .string()
  .min(1)
  .refine((值) => 值.trim() === 值, '文本两端不能有空白')

export let 日期 = z
  .string()
  .date()
  .refine((值) => 值.startsWith('0000') === false, '年份从 0001 开始')

let 基本信息 = { 编号: 非空文本, 记录日: 日期, 依据: 非空文本 }
let 新阶段 = { ...基本信息, 生效日: 日期, 说法: 非空文本 }
let 修订 = { ...基本信息, 修订自: 非空文本 }
let 分歧 = z
  .array(非空文本)
  .min(2)
  .refine((项) => new Set(项).size === 项.length, '分歧说法不能重复')
let 条件表 = z
  .array(z.object({ 条件: 非空文本, 说法: 非空文本 }).strict())
  .min(2)
  .refine((项) => new Set(项.map((行) => 行.条件)).size === 项.length, '条件不能重复')

export let 记录定义 = z.discriminatedUnion('类型', [
  z.object({ 类型: z.literal('初记'), ...新阶段 }).strict(),
  z.object({ 类型: z.literal('变更'), ...新阶段 }).strict(),
  z.object({ 类型: z.literal('纠误'), ...修订, 说法: 非空文本 }).strict(),
  z.object({ 类型: z.literal('分歧'), ...修订, 各方说法: 分歧 }).strict(),
  z.object({ 类型: z.literal('分情况'), ...修订, 分项: 条件表 }).strict(),
])

export type 记录 = z.infer<typeof 记录定义>
export let 查询定义 = z.object({ 事件日: 日期, 截至: 日期, 条件: 非空文本.optional() }).strict()
export type 查询 = z.infer<typeof 查询定义>
