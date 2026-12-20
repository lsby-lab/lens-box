import { z } from 'zod'
import { 格式化时间提示, type 提示方案 } from './format.js'

export type { 提示方案 } from './format.js'

let 发言定义 = z
  .object({
    标识: z
      .string()
      .min(1)
      .refine((值) => 值.trim() === 值, '发言标识两端不能有空白'),
    角色: z.enum(['对方', '助手']),
    时刻毫秒: z.number().int().min(Date.parse('0001-01-01T00:00:00Z')).max(Date.parse('9999-12-31T23:59:59.999Z')),
  })
  .strict()
let 回溯项定义 = z.union([发言定义, z.enum(['非发言', '边界'])])

export type 发言 = z.infer<typeof 发言定义>
export type 回溯项 = z.infer<typeof 回溯项定义>
type 发言时刻 = Pick<发言, '角色' | '时刻毫秒'>
export type 时间观察 = {
  当前毫秒: number
  上一条: (发言时刻 & { 间隔毫秒: number }) | null
  另一方上次: 发言时刻 | null
}

/** 以本轮发言为终点的双人对话时间快照。历史按从新到旧的发言顺序提供。 */
export class 对话时间 {
  private readonly 当前毫秒: number
  private readonly 上一条: 发言时刻 | null = null
  private readonly 另一方上次: 发言时刻 | null = null

  public constructor(当前: 发言, 历史: Iterable<回溯项>) {
    if (typeof 历史 === 'string') throw new TypeError('历史必须是回溯项序列')
    let 本轮 = 发言定义.parse(当前)
    this.当前毫秒 = 本轮.时刻毫秒
    let 已见 = new Map([[本轮.标识, 本轮]])
    let 上限 = this.当前毫秒

    for (let 输入 of 历史) {
      let 项 = 回溯项定义.parse(输入)
      if (typeof 项 === 'string') {
        switch (项) {
          case '非发言':
            continue
          case '边界':
            return
        }
      }
      let { 标识, 角色, 时刻毫秒 } = 项
      let 重复 = 已见.get(标识)
      if (重复 !== undefined) {
        if (重复.角色 !== 角色 || 重复.时刻毫秒 !== 时刻毫秒) throw new Error('同一发言标识对应的角色或时刻不一致')
        continue
      }
      if (时刻毫秒 > 上限) throw new RangeError('历史必须从当前发言起按时间从新到旧回溯')
      上限 = 时刻毫秒
      已见.set(标识, 项)

      if (this.上一条 === null) {
        this.上一条 = { 角色, 时刻毫秒 }
        continue
      }
      if (角色 !== this.上一条.角色) {
        this.另一方上次 = { 角色, 时刻毫秒 }
        return
      }
    }
  }

  public 观察(): 时间观察 {
    return {
      当前毫秒: this.当前毫秒,
      上一条: this.上一条 === null ? null : { ...this.上一条, 间隔毫秒: this.当前毫秒 - this.上一条.时刻毫秒 },
      另一方上次: this.另一方上次 === null ? null : { ...this.另一方上次 },
    }
  }

  public 提示(时区: string, 方案: 提示方案 = 'C'): string {
    return 格式化时间提示(this.观察(), 时区, 方案)
  }
}
