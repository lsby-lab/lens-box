import { 语料定义, 选项定义, type 消息, type 节奏选项, type 话轮 } from './turns.js'

export type { 消息, 节奏选项 } from './turns.js'

export type 分布 = { 样本数: number; 中位数: number | null }
export type 频率 = { 次数: number; 分母: number; 比例: number | null }
export type 接话 = {
  对话序号: number
  话轮序号: number
  前轮字数: number
  回应字数: number
  回应消息数: number
  前轮含问号: boolean
  回应问号组数: number
  间隔毫秒: number | null
}
export type 变化分布 = { 回应变短: number; 回应等长: number; 回应变长: number }
export type 联动观察 = { 对方变短: 变化分布; 对方等长: 变化分布; 对方变长: 变化分布; 可比次数: number }
export type 节奏观察 = {
  消息数: number
  话轮数: number
  轮长: 分布
  连发: 频率
  最多连发条数: number
  连发间隔毫秒: 分布
  问号结尾: 频率
  每轮问号组数: number
  多问号组: 频率
  回应长度比: 分布
  接话间隔毫秒: 分布
  短回应: 频率
  前轮含问号时的短回应: 频率
  前轮无问号时的短回应: 频率
  长度联动: 联动观察
  接话明细: 接话[]
}

function 分布统计(样本: number[]): 分布 {
  let 样本数 = 样本.length
  if (样本数 === 0) return { 样本数, 中位数: null }
  样本.sort((a, b) => a - b)
  let 左 = 样本[Math.floor((样本数 - 1) / 2)]
  let 右 = 样本[Math.floor(样本数 / 2)]
  if (左 === undefined || 右 === undefined) throw new Error('缺少中位数所需的样本')
  return { 样本数, 中位数: 左 + (右 - 左) / 2 }
}

function 频率统计(各次: boolean[]): 频率 {
  let 次数 = 各次.filter((命中) => 命中).length
  let 分母 = 各次.length
  return { 次数, 分母, 比例: 分母 === 0 ? null : 次数 / 分母 }
}

function 空行(): 变化分布 {
  return { 回应变短: 0, 回应等长: 0, 回应变长: 0 }
}

function 观察联动(明细: 接话[]): 联动观察 {
  let 表: 联动观察 = { 对方变短: 空行(), 对方等长: 空行(), 对方变长: 空行(), 可比次数: 0 }
  for (let [序号, 本次] of 明细.entries()) {
    let 上次 = 明细[序号 - 1]
    if (上次 === undefined || 本次.对话序号 !== 上次.对话序号) continue
    let 差 = 本次.前轮字数 - 上次.前轮字数
    let 行 = 差 < 0 ? 表.对方变短 : 差 === 0 ? 表.对方等长 : 表.对方变长
    if (本次.回应字数 < 上次.回应字数) 行.回应变短++
    else if (本次.回应字数 > 上次.回应字数) 行.回应变长++
    else 行.回应等长++
    表.可比次数++
  }
  return 表
}

/**
 * 对话节奏保存同一对说话人在各段对话中的话轮顺序、长度、问号和间隔统计。
 * 按回应方向配对相邻话轮，并比较同段中相邻两次接话的长度变化。
 */
export class 对话节奏 {
  readonly #对话: 话轮[][]
  readonly #短回应上限: number

  public constructor(各段: readonly (readonly 消息[])[], 选项: 节奏选项 = {}) {
    this.#短回应上限 = 选项定义.parse(选项).短回应上限
    this.#对话 = 语料定义.parse(各段)
    let 双方 = new Set(this.#对话.flatMap((段) => 段.map((轮) => 轮.说话人)))
    if (双方.size !== 2) throw new Error('语料须包含两名不同的说话人')
  }

  public 观察(回应者: string): 节奏观察 {
    let 各轮: 话轮[] = []
    let 接话明细: 接话[] = []
    for (let [对话序号, 段] of this.#对话.entries()) {
      for (let [话轮序号, 轮] of 段.entries()) {
        if (轮.说话人 !== 回应者) continue
        各轮.push(轮)
        let 前 = 段[话轮序号 - 1]
        if (前 === undefined) continue
        接话明细.push({
          对话序号,
          话轮序号,
          前轮字数: 前.字数,
          回应字数: 轮.字数,
          回应消息数: 轮.消息数,
          前轮含问号: 前.问号组数 > 0,
          回应问号组数: 轮.问号组数,
          间隔毫秒: 轮.接话间隔,
        })
      }
    }
    if (各轮.length === 0) throw new Error('语料中没有该回应者')
    let 短回应 = (明细: 接话[]): 频率 => 频率统计(明细.map((项) => 项.回应字数 <= this.#短回应上限))
    return {
      消息数: 各轮.reduce((总数, 轮) => 总数 + 轮.消息数, 0),
      话轮数: 各轮.length,
      轮长: 分布统计(各轮.map((轮) => 轮.字数)),
      连发: 频率统计(各轮.map((轮) => 轮.消息数 > 1)),
      最多连发条数: 各轮.reduce((最多, 轮) => Math.max(最多, 轮.消息数), 0),
      连发间隔毫秒: 分布统计(各轮.flatMap((轮) => 轮.轮内间隔)),
      问号结尾: 频率统计(各轮.map((轮) => 轮.问号结尾)),
      每轮问号组数: 各轮.reduce((总数, 轮) => 总数 + 轮.问号组数, 0) / 各轮.length,
      多问号组: 频率统计(各轮.map((轮) => 轮.问号组数 >= 2)),
      回应长度比: 分布统计(接话明细.map((项) => 项.回应字数 / 项.前轮字数)),
      接话间隔毫秒: 分布统计(接话明细.flatMap((项) => (项.间隔毫秒 === null ? [] : [项.间隔毫秒]))),
      短回应: 短回应(接话明细),
      前轮含问号时的短回应: 短回应(接话明细.filter((项) => 项.前轮含问号)),
      前轮无问号时的短回应: 短回应(接话明细.filter((项) => 项.前轮含问号 === false)),
      长度联动: 观察联动(接话明细),
      接话明细,
    }
  }
}
