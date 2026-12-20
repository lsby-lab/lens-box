import { 查询定义, 语料定义, 逐处核对, type 候选, type 引文位置, type 引文查询, type 文档 } from './occurrences.js'

export type { 候选, 引文位置, 引文查询, 文档, 标注字段 } from './occurrences.js'

export type 溯源结果 = { 各处: 候选[] } & (
  | { 状态: '唯一匹配' | '消歧成功'; 定位: 引文位置 }
  | { 状态: '未找到' | '来源冲突' | '存在歧义' | '信息不足'; 定位: null }
)

/**
 * 引文语料是一组有唯一编号的文档，保留原文和可选的书目信息。
 * 它在语料内定位引文的每一次出现，逐处核对标注，只在出处确定时给出单一位置。
 */
export class 引文语料 {
  readonly #文档集: 文档[]

  public constructor(文档集: readonly 文档[]) {
    this.#文档集 = 语料定义.parse(文档集)
  }

  public 核查(请求: 引文查询): 溯源结果 {
    let 查询 = 查询定义.parse(请求)
    let 各处 = this.#文档集.flatMap((篇) => 逐处核对(篇, 查询))
    if (各处.length === 0) return { 状态: '未找到', 定位: null, 各处 }

    // 未著录的作者或日期不能排除候选，否则另一处会被误报为唯一出处。
    let 可能 = 各处.filter((项) => 项.冲突字段.length === 0)
    if (可能.length > 1) return { 状态: '存在歧义', 定位: null, 各处 }
    let 唯一 = 可能.at(0)
    if (唯一 === undefined) return { 状态: '来源冲突', 定位: null, 各处 }
    if (唯一.缺失字段.length > 0) return { 状态: '信息不足', 定位: null, 各处 }

    let { 文档编号, 出现序号, 起点, 终点 } = 唯一
    return { 状态: 各处.length === 1 ? '唯一匹配' : '消歧成功', 定位: { 文档编号, 出现序号, 起点, 终点 }, 各处 }
  }
}
