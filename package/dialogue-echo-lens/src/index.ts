import { 命中位置, 标签, 语料定义, type 位置, type 发言, type 话轮 } from './turns.js'

export type { 位置, 发言 } from './turns.js'

export type 频率 = { 话轮数: number; 命中轮数: number; 比例: number | null }
export type 话轮明细 = {
  对话序号: number
  话轮序号: number
  前轮: '出现' | '未出现' | '不可比'
  前轮位置: 位置[]
  本轮位置: 位置[]
  轮首: boolean
  轮尾: boolean
}
export type 回声观察 = {
  前轮出现: 频率
  前轮未出现: 频率
  无可比前轮: 频率
  比例差: number | null
  整轮排除数: number
  轮首命中数: number
  轮尾命中数: number
  明细: 话轮明细[]
}

function 统计(明细: 话轮明细[], 条件: 话轮明细['前轮']): 频率 {
  let 匹配 = 明细.filter((项) => 项.前轮 === 条件)
  let 命中轮数 = 匹配.filter((项) => 项.本轮位置.length > 0).length
  return { 话轮数: 匹配.length, 命中轮数, 比例: 匹配.length === 0 ? null : 命中轮数 / 匹配.length }
}

/**
 * 双人对话语料由同一对说话人的若干独立对话构成。每段保留话轮顺序和未排除的文字位置。
 * 选择回应者与表达后，可比较对方刚用过和没用过该表达时的复现频率，并定位具体话轮。
 */
export class 双人对话语料 {
  readonly #对话: 话轮[][]
  readonly #双方: Set<string>

  public constructor(各段: readonly (readonly 发言[])[]) {
    this.#对话 = 语料定义.parse(各段)
    this.#双方 = new Set(this.#对话.flatMap((段) => 段.map((轮) => 轮.说话人)))
    if (this.#双方.size !== 2) throw new Error('语料须包含两名不同的说话人')
  }

  public 观察(回应者: string, 表达: string): 回声观察 {
    if (this.#双方.has(回应者) === false) throw new Error('语料中没有该回应者')
    标签.parse(表达)
    let 明细: 话轮明细[] = []
    let 整轮排除数 = 0
    for (let [对话序号, 段] of this.#对话.entries()) {
      for (let [话轮序号, 轮] of 段.entries()) {
        if (轮.说话人 !== 回应者) continue
        let 首 = 轮.片段.at(0)
        let 尾 = 轮.片段.at(-1)
        if (首 === undefined || 尾 === undefined) {
          整轮排除数++
          continue
        }
        let 前轮 = 段[话轮序号 - 1]
        let 前轮位置 = 前轮 === undefined ? [] : 命中位置(前轮, 表达)
        明细.push({
          对话序号,
          话轮序号,
          前轮: 前轮 === undefined || 前轮.片段.length === 0 ? '不可比' : 前轮位置.length > 0 ? '出现' : '未出现',
          前轮位置,
          本轮位置: 命中位置(轮, 表达),
          轮首: 首.文字.trimStart().startsWith(表达),
          轮尾: 尾.文字.trimEnd().endsWith(表达),
        })
      }
    }
    let 前轮出现 = 统计(明细, '出现')
    let 前轮未出现 = 统计(明细, '未出现')
    return {
      前轮出现,
      前轮未出现,
      无可比前轮: 统计(明细, '不可比'),
      比例差: 前轮出现.比例 === null || 前轮未出现.比例 === null ? null : 前轮出现.比例 - 前轮未出现.比例,
      整轮排除数,
      轮首命中数: 明细.filter((项) => 项.轮首).length,
      轮尾命中数: 明细.filter((项) => 项.轮尾).length,
      明细,
    }
  }
}
