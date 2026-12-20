import { z } from 'zod'
import { 日期, 查询定义, 记录定义, type 查询, type 记录 } from './records.js'

export type { 查询, 记录 } from './records.js'

export type 阶段 = { 生效日: string; 失效日: string | null; 版本链: 记录[] }

export type 回看结果 =
  | { 状态: '无适用记录' }
  | { 状态: '有适用说法'; 说法: string; 阶段: 阶段 }
  | { 状态: '存在分歧'; 各方说法: string[]; 阶段: 阶段 }
  | { 状态: '条件待核'; 分项: { 条件: string; 说法: string }[]; 阶段: 阶段 }

export type 摘要核对 = { 未见当前表述: string[]; 仍见旧表述: string[] }

function 关键表述(项: 记录): string[] {
  switch (项.类型) {
    case '初记':
    case '变更':
    case '纠误':
      return [项.说法]
    case '分歧':
      return 项.各方说法
    case '分情况':
      return 项.分项.flatMap((行) => [行.条件, 行.说法])
  }
}

/**
 * 认识沿革记录同一问题在不同阶段的说法，以及对每个阶段的历次订正。
 * 事实变更划出新阶段，订正只更新所指阶段。可按当时已知的材料回看任一事件日。
 */
export class 认识沿革 {
  private readonly 各阶段 = new Map<string, 记录[]>()

  public constructor(材料: readonly 记录[]) {
    let 阶段索引 = new Map<string, string>()
    let 上次记录日: string | undefined
    for (let 项 of z.array(记录定义).min(1).parse(材料)) {
      if (阶段索引.has(项.编号)) throw new Error('记录编号重复')
      if (上次记录日 !== undefined && 项.记录日 < 上次记录日) throw new Error('请按记录日从早到晚提供材料')
      上次记录日 = 项.记录日
      switch (项.类型) {
        case '初记':
          if (阶段索引.size !== 0) throw new Error('初记只能出现在开头')
          this.各阶段.set(项.生效日, [项])
          阶段索引.set(项.编号, 项.生效日)
          break
        case '变更': {
          let 初始日 = this.各阶段.keys().next().value
          if (初始日 === undefined || 项.生效日 <= 初始日) throw new Error('变更必须晚于初记的生效日')
          if (this.各阶段.has(项.生效日)) throw new Error('同一生效日不能有两个阶段')
          this.各阶段.set(项.生效日, [项])
          阶段索引.set(项.编号, 项.生效日)
          break
        }
        case '纠误':
        case '分歧':
        case '分情况': {
          let 起点 = 阶段索引.get(项.修订自)
          if (起点 === undefined) throw new Error('修订必须指向已有记录')
          let 链 = this.各阶段.get(起点)
          if (链 === undefined || 链.at(-1)?.编号 !== 项.修订自) throw new Error('修订出现分叉，请先明确仍有分歧的说法')
          链.push(项)
          阶段索引.set(项.编号, 起点)
          break
        }
      }
    }
  }

  public 时间线(截至: string): 阶段[] {
    日期.parse(截至)
    let 结果: 阶段[] = []
    for (let [生效日, 链] of [...this.各阶段].sort(([甲], [乙]) => 甲.localeCompare(乙))) {
      let 已知 = 链.filter((项) => 项.记录日 <= 截至)
      // 当时尚未获知的变更也不能提前截断前一阶段。
      if (已知.length === 0) continue
      let 前段 = 结果.at(-1)
      if (前段 !== undefined) 前段.失效日 = 生效日
      结果.push({ 生效日, 失效日: null, 版本链: structuredClone(已知) })
    }
    return 结果
  }

  public 回看(请求: 查询): 回看结果 {
    let { 事件日, 截至, 条件 } = 查询定义.parse(请求)
    let 阶段 = this.时间线(截至).find((段) => 段.生效日 <= 事件日 && (段.失效日 === null || 事件日 < 段.失效日))
    if (阶段 === undefined) return { 状态: '无适用记录' }
    let 项 = 阶段.版本链.at(-1)
    if (项 === undefined) throw new Error('阶段缺少有效版本')
    switch (项.类型) {
      case '初记':
      case '变更':
      case '纠误':
        return { 状态: '有适用说法', 说法: 项.说法, 阶段 }
      case '分歧':
        return { 状态: '存在分歧', 各方说法: 项.各方说法, 阶段 }
      case '分情况': {
        let 行 = 项.分项.find((分项) => 分项.条件 === 条件)
        if (行 === undefined) return { 状态: '条件待核', 分项: 项.分项, 阶段 }
        return { 状态: '有适用说法', 说法: 行.说法, 阶段 }
      }
    }
  }

  /** 对照一个阶段的完整摘要，列出值得复核的字面差异。 */
  public 核对摘要(事件日: string, 截至: string, 摘要: string): 摘要核对 | null {
    z.string().parse(摘要)
    let 结果 = this.回看({ 事件日, 截至 })
    let 链: 记录[]
    switch (结果.状态) {
      case '无适用记录':
        return null
      case '有适用说法':
      case '存在分歧':
      case '条件待核':
        链 = 结果.阶段.版本链
        break
    }
    let 末项 = 链.at(-1)
    if (末项 === undefined) throw new Error('阶段缺少有效版本')
    let 当前 = new Set(关键表述(末项))
    let 历史 = new Set(链.slice(0, -1).flatMap(关键表述))
    return {
      未见当前表述: [...当前].filter((词) => 摘要.includes(词) === false),
      仍见旧表述: [...历史].filter((词) => 当前.has(词) === false && 摘要.includes(词)),
    }
  }
}
