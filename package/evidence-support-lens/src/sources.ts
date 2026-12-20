import { z } from 'zod'

export let 标识 = z
  .string()
  .min(1)
  .refine((值) => 值.trim() === 值, '标识两端不能有空白')
let 引用 = z
  .array(标识)
  .min(1)
  .refine((项) => new Set(项).size === 项.length, '引用列表不可重复')
let 材料定义 = z.discriminatedUnion('类型', [
  z.object({ 类型: z.literal('原始'), 编号: 标识, 场合: 标识 }).strict(),
  z.object({ 类型: z.literal('转引'), 编号: 标识, 引用 }).strict(),
  z.object({ 类型: z.literal('待查'), 编号: 标识 }).strict(),
])
export type 材料 = z.infer<typeof 材料定义>
export type 来源明细 = { 原始来源: string[]; 观察场合: string[]; 待查来源: string[] }

/**
 * 来源图表示一组材料之间可追溯的引用关系。
 * 它区分有观察场合的原始记录和出处待查的材料，沿无环引用链合并重复来源。
 */
export class 来源图 {
  private readonly 场合表 = new Map<string, string>()
  private readonly 源头 = new Map<string, Set<string>>()

  public constructor(各项: readonly 材料[]) {
    let 引用者 = new Map<string, string[]>()
    let 剩余 = new Map<string, number>()
    let 就绪: string[] = []
    for (let 项 of z.array(材料定义).min(1).parse(各项)) {
      if (this.源头.has(项.编号)) throw new Error('材料编号重复')
      switch (项.类型) {
        case '原始':
          this.场合表.set(项.编号, 项.场合)
          this.源头.set(项.编号, new Set([项.编号]))
          就绪.push(项.编号)
          break
        case '待查':
          this.源头.set(项.编号, new Set([项.编号]))
          就绪.push(项.编号)
          break
        case '转引':
          this.源头.set(项.编号, new Set())
          剩余.set(项.编号, 项.引用.length)
          for (let 父 of 项.引用) {
            let 后续 = 引用者.get(父) ?? []
            后续.push(项.编号)
            引用者.set(父, 后续)
          }
          break
      }
    }
    for (let 父 of 引用者.keys()) {
      if (this.源头.has(父) === false) throw new Error('引用了不存在的材料，未知出处请显式标为待查')
    }
    // 先合并全部上游来源，再把这一项交给下一层。无需递归展开每条路径。
    for (let 编号 of 就绪) {
      let 来源 = this.查找(编号)
      for (let 下游 of 引用者.get(编号) ?? []) {
        let 待合并 = 剩余.get(下游)
        if (待合并 === undefined) throw new Error('下游材料缺少引用计数')
        let 目标 = this.查找(下游)
        for (let 源 of 来源) 目标.add(源)
        剩余.set(下游, 待合并 - 1)
        if (待合并 === 1) 就绪.push(下游)
      }
    }
    if (就绪.length !== this.源头.size) throw new Error('存在循环引用')
  }

  private 查找(编号: string): Set<string> {
    let 来源 = this.源头.get(编号)
    if (来源 === undefined) throw new Error('材料不在来源图中')
    return 来源
  }

  public 追溯(编号: string): 来源明细 {
    let 原始来源: string[] = []
    let 待查来源: string[] = []
    let 场合集合 = new Set<string>()
    for (let 源 of [...this.查找(标识.parse(编号))].sort()) {
      let 场合 = this.场合表.get(源)
      if (场合 === undefined) 待查来源.push(源)
      else {
        原始来源.push(源)
        场合集合.add(场合)
      }
    }
    return { 原始来源, 观察场合: [...场合集合].sort(), 待查来源 }
  }
}
