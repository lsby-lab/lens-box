import { z } from 'zod'
import { 来源图, 标识, type 来源明细 } from './sources.js'

export { 来源图, type 材料, type 来源明细 } from './sources.js'

let 判读定义 = z.object({ 编号: 标识, 立场: z.enum(['支持', '反例', '修订']) }).strict()
export type 判读 = z.infer<typeof 判读定义>
export type 依据 = 判读 & 来源明细
export type 覆盖 = { 材料数: number; 原始来源数: number; 观察场合数: number; 含待查来源的材料数: number }
export type 来源影响 = { 来源: string; 涉及材料: string[]; 仅依赖此来源的材料: string[]; 立场: 判读['立场'][] }
export type 证据观察 = {
  合计: 覆盖
  支持: 覆盖
  反例: 覆盖
  修订: 覆盖
  跨立场来源: string[]
  各来源影响: 来源影响[]
  明细: 依据[]
}

function 汇总(各项: 依据[]): 覆盖 {
  return {
    材料数: 各项.length,
    原始来源数: new Set(各项.flatMap((项) => 项.原始来源)).size,
    观察场合数: new Set(各项.flatMap((项) => 项.观察场合)).size,
    含待查来源的材料数: 各项.filter((项) => 项.待查来源.length > 0).length,
  }
}

/** 一份判读表只讨论一个观点。立场属于使用材料的人，不能沿引用边传给原始记录。 */
export function 观察依据(图: 来源图, 判读表: readonly 判读[]): 证据观察 {
  if (图 instanceof 来源图 === false) throw new TypeError('需要有效的来源图')
  let 已见 = new Set<string>()
  let 明细: 依据[] = []
  let 分布 = new Map<string, 来源影响>()
  for (let 项 of z.array(判读定义).parse(判读表)) {
    if (已见.has(项.编号)) throw new Error('同一材料不能重复判读，请按观点或段落拆分')
    已见.add(项.编号)
    let 追溯 = 图.追溯(项.编号)
    明细.push({ ...项, ...追溯 })
    for (let 来源 of 追溯.原始来源) {
      let 影响: 来源影响 = 分布.get(来源) ?? { 来源, 涉及材料: [], 仅依赖此来源的材料: [], 立场: [] }
      影响.涉及材料.push(项.编号)
      if (追溯.原始来源.length === 1 && 追溯.待查来源.length === 0) 影响.仅依赖此来源的材料.push(项.编号)
      if (影响.立场.includes(项.立场) === false) 影响.立场.push(项.立场)
      分布.set(来源, 影响)
    }
  }
  let 各来源影响 = [...分布.values()]
  return {
    合计: 汇总(明细),
    支持: 汇总(明细.filter((项) => 项.立场 === '支持')),
    反例: 汇总(明细.filter((项) => 项.立场 === '反例')),
    修订: 汇总(明细.filter((项) => 项.立场 === '修订')),
    跨立场来源: 各来源影响.filter((项) => 项.立场.length > 1).map((项) => 项.来源),
    各来源影响,
    明细,
  }
}
