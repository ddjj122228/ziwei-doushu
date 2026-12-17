/**
 * 倪师《天纪》深度知识检索 —— 解读接口的知识注入层。
 *
 * 命盘特征 → 相关集数映射。从 NIHISHI_SUMMARIES（17 集逐帧精读摘要，
 * 每条规则带时间码可回原视频核对）中按盘检索相关集数，注入解读提示词。
 * 论断有据：AI 解读必须引用注入的倪师原话规则，禁止脱离依据自由发挥。
 *
 * 映射依据：docs/tianji-ziwei 分讲目录（每集主题）。
 */

import { NIHISHI_SUMMARIES } from './nishi-knowledge-data';

/** 命盘特征 → 命中的集数（可多选，按相关度排序） */
export function matchEpisodes(chart: any): string[] {
  const hits: string[] = [];
  const add = (pids: string[]) => pids.forEach(p => { if (!hits.includes(p)) hits.push(p); });

  const allStars = (chart.palaces || []).flatMap((p: any) => (p.stars || []).map((s: any) => s.name));
  const starSet = new Set(allStars);
  const has = (names: string[]) => names.filter(n => starSet.has(n));
  const mingPalace = (chart.palaces || []).find((p: any) => p.isMingGong);
  const mingStars = new Set(mingPalace?.stars?.map((s: any) => s.name) || []);
  const fuqiPalace = (chart.palaces || []).find((p: any) => p.name === '夫妻宫');
  const fuqiStars = new Set(fuqiPalace?.stars?.map((s: any) => s.name) || []);

  // 南斗三星／杀破狼 → P07（南斗星系、六杀、总格）、P25（杀破狼）
  if (has(['七杀', '破军', '贪狼']).length > 0) add(['P07', 'P25']);
  // 夫妻宫论断 → P13（夫妻生离死别）、P27（孤鸾）、P29（刑夫剋子）
  if (fuqiStars.size > 0) add(['P13', 'P27', 'P29']);
  // 化忌冲命／忌星 → P17（化忌冲命）、P23（忌冲、六亲不靠）
  const jis = (chart.palaces || []).filter((p: any) => (p.stars || []).some((s: any) => s.siHua === '忌'));
  if (jis.length > 0) add(['P17', 'P23']);
  // 四化星总论 → P03
  add(['P03']);
  // 大限／流年推算 → P07（十年大运）、P37（流月流日）、P25（科权禄三会）
  if ((chart.daXians || []).length > 0) add(['P07', 'P37', 'P25']);
  // 太阳／太阴 → P27（忌冲太阳、太阴陷）、P29（女命太阳陷）、P13（太阴陷化忌）
  if (has(['太阳', '太阴']).length > 0) add(['P27', 'P29', 'P13']);
  // 紫微星系定位 → P05（紫微在子）、P19（紫微在申辰子案例）
  if (has(['紫微']).length > 0) add(['P05', 'P19']);
  // 巨门／禄存 → P07（巨门、禄马交驰）
  if (has(['巨门', '禄存']).length > 0) add(['P07']);
  // 昌曲／辅弼／魁钺／红鸾天喜（副星）→ P07、P21（右弼坐父母宫）
  if (has(['文昌', '文曲', '左辅', '右弼', '天魁', '天钺', '红鸾', '天喜']).length > 0) add(['P07', 'P21']);
  // 日月夹财／羊陀夹命总格 → P07
  if (has(['擎羊', '陀罗']).length > 0) add(['P07']);
  // 女命专题 → P21（女命巨日偏房格）、P27（男命太阴陷／孤鸾）、P29（刑夫剋子）
  if ((chart.birthInfo?.gender === 'female')) add(['P21', 'P27', 'P29']);
  // 面相／手相 → P17（中年丧偶面相）、P29（手相）
  if ((chart as any).faceNote) add(['P17', 'P29']);
  // 空宫／借星 → P11（紫微在卯辰巳午未申，含空宫借星）
  const emptyPalaces = (chart.palaces || []).filter((p: any) => (p.stars || []).length === 0);
  if (emptyPalaces.length > 0) add(['P11']);
  // 阳宅／堪舆 → P48
  if ((chart as any).fengshuiNote) add(['P48']);
  // 十二宫／经脉流注入门 → P01
  add(['P01']);

  // 兜底：命宫主星独坐或三方无主星 → P19（杀破狼个性、紫微案例）
  if (mingStars.size === 1 || mingStars.size === 0) add(['P19']);

  // 最多取 5 集，控制注入量
  return hits.slice(0, 5);
}

/** 检索命盘相关集数的倪师规则，构建注入文本 */
export function buildNishiKnowledge(chart: any): string {
  const pids = matchEpisodes(chart);
  const parts: string[] = [];
  for (const pid of pids) {
    const s = NIHISHI_SUMMARIES[pid];
    if (!s || !s.rules) continue;
    parts.push(`【${pid}·倪师原话规则】\n${s.rules}`);
  }
  if (parts.length === 0) return '';
  return wrapParts(parts);
}

/** 多盘并集检索（合盘：双方命盘命中的集数去重合并，最多 5 集） */
export function buildNishiKnowledgeMulti(charts: any[]): string {
  const hits: string[] = [];
  for (const c of charts) {
    for (const pid of matchEpisodes(c)) {
      if (!hits.includes(pid)) hits.push(pid);
    }
  }
  const parts: string[] = [];
  for (const pid of hits.slice(0, 5)) {
    const s = NIHISHI_SUMMARIES[pid];
    if (!s || !s.rules) continue;
    parts.push(`【${pid}·倪师原话规则】\n${s.rules}`);
  }
  if (parts.length === 0) return '';
  return wrapParts(parts);
}

function wrapParts(list: string[]): string {
  return `【倪师《天纪》逐帧精读·依据库】\n以下规则逐条引自倪师讲课原话，每条带时间码（可回 B 站原视频核对）。解读命盘时：\n1. 论断须引用下方至少 3 条相关规则作为依据，引用时自然带出倪师观点（如「倪师《天纪》认为……」），不加固定格式标记。\n2. 命盘特征与规则不符时（如规则讲杀星、盘上无杀星），不要硬套，直接说明本盘不适用。\n3. 规则是倪师一家之言，解读是趋势参考不是定数。\n\n${list.join('\n\n')}`;
}
