/**
 * AI 命盘解读接口 — /api/interpret
 *
 * 前端 InsightPanel 调用协议：
 *   请求：POST { chart, messages: [{role, content}] }
 *   响应：{ text: "解读文本" } 或 { error: "错误信息" }
 *
 * 环境变量（.env.local）：
 *   AI_PROVIDER=deepseek          # deepseek | openai | custom
 *   DEEPSEEK_API_KEY=sk-xxx
 *   OPENAI_API_KEY=sk-xxx
 *   OPENAI_BASE_URL=https://api.openai.com/v1
 *   OPENAI_MODEL=gpt-4o-mini
 *   CUSTOM_BASE_URL=https://your-provider/v1
 *   CUSTOM_API_KEY=xxx
 *   CUSTOM_MODEL=model-name
 */

import { NextRequest, NextResponse } from 'next/server';
import { detectPatterns, getMingGongSummary } from '@/lib/ziwei/patterns';
import { getSiHuaByStem, getDaXianSiHua, getLiuNianSiHua } from '@/lib/ziwei/sihua';
import { buildNishiKnowledge } from '@/lib/ziwei/nishi-knowledge';
import type { ZiweiChart, Palace } from '@/lib/ziwei/types';
import { STEMS, BRANCHES } from '@/lib/ziwei/constants';

// ─── LLM 配置 ────────────────────────────────────────────────
interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

function getLLMConfig(): LLMConfig | null {
  const provider = process.env.AI_PROVIDER || 'deepseek';
  if (provider === 'deepseek') {
    const key = process.env.DEEPSEEK_API_KEY;
    if (!key) return null;
    return { baseUrl: 'https://api.deepseek.com/v1', apiKey: key, model: 'deepseek-flash' };
  }
  if (provider === 'openai') {
    const key = process.env.OPENAI_API_KEY;
    if (!key) return null;
    return { baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1', apiKey: key, model: process.env.OPENAI_MODEL || 'gpt-4o-mini' };
  }
  if (provider === 'custom') {
    const key = process.env.CUSTOM_API_KEY;
    const url = process.env.CUSTOM_BASE_URL;
    if (!key || !url) return null;
    return { baseUrl: url, apiKey: key, model: process.env.CUSTOM_MODEL || 'gpt-4o-mini' };
  }
  return null;
}

// ─── 命盘数据格式化 ──────────────────────────────────────────
function formatPalace(p: any): string {
  if (!p) return '';
  const branchName = BRANCHES[p.branch] || '';
  const stemName = STEMS[p.stem] || '';
  const stars = p.stars || [];
  const starStr = (list: any[]) =>
    list.map((s: any) => {
      let parts = [s.name];
      if (s.brightnessRaw) parts.push(s.brightnessRaw);
      if (s.siHua) parts.push(`化${s.siHua}`);
      return parts.join('');
    }).join('、') || '（空宫）';

  const majorStars = stars.filter((s: any) => s.type === 'major');
  const luckyStars = stars.filter((s: any) => s.type === 'lucky');
  const shaStars = stars.filter((s: any) => s.type === 'sha');
  const minorStars = stars.filter((s: any) => s.type === 'minor');

  return [
    `【${p.name}】${branchName}宫（${stemName}干）`,
    `  主星：${starStr(majorStars)}`,
    luckyStars.length ? `  吉星：${starStr(luckyStars)}` : '',
    shaStars.length ? `  煞星：${starStr(shaStars)}` : '',
    minorStars.length ? `  杂耀：${starStr(minorStars)}` : '',
    p.daXianAge ? `  大限：${p.daXianAge[0]}–${p.daXianAge[1]}岁` : '',
  ].filter(Boolean).join('\n');
}

function formatSiHua(chart: any): string {
  const yearStem = chart.lunarInfo?.yearStem;
  if (yearStem == null) return '四化数据缺失';
  const transforms = getSiHuaByStem(yearStem);
  const lines = [
    `年干：${STEMS[yearStem]}`,
    `化禄 → ${transforms.禄}`,
    `化权 → ${transforms.权}`,
    `化科 → ${transforms.科}`,
    `化忌 → ${transforms.忌}`,
  ];

  const currentDx = chart.currentDaXianIndex;
  if (currentDx >= 0 && chart.daXians?.[currentDx]) {
    try {
      const dxSiHua = getDaXianSiHua(chart, currentDx);
      if (dxSiHua) {
        lines.push('', `当前大限：${chart.daXians[currentDx].palaceName}（${chart.daXians[currentDx].startAge}–${chart.daXians[currentDx].endAge}岁）`);
        lines.push(`  大限干：${dxSiHua.stemName}`);
        lines.push(`  大限化禄 → ${dxSiHua.transforms.禄}`);
        lines.push(`  大限化权 → ${dxSiHua.transforms.权}`);
        lines.push(`  大限化科 → ${dxSiHua.transforms.科}`);
        lines.push(`  大限化忌 → ${dxSiHua.transforms.忌}`);
      }
    } catch { /* skip */ }
  }

  const currentYear = new Date().getFullYear();
  try {
    const liuNian = getLiuNianSiHua(currentYear);
    lines.push('', `流年（${currentYear}年）：`);
    lines.push(`  流年干：${liuNian.stemName}`);
    lines.push(`  流年化禄 → ${liuNian.transforms.禄}`);
    lines.push(`  流年化权 → ${liuNian.transforms.权}`);
    lines.push(`  流年化科 → ${liuNian.transforms.科}`);
    lines.push(`  流年化忌 → ${liuNian.transforms.忌}`);
  } catch { /* skip */ }

  return lines.join('\n');
}

function formatPatterns(patterns: any[]): string {
  if (!patterns || patterns.length === 0) return '未识别到显著格局';
  return patterns.map((p: any, i: number) => {
    const levelMap: Record<string, string> = { excellent: '上等', good: '良好', neutral: '中性', caution: '警示' };
    let line = `${i + 1}. ${p.name}（${levelMap[p.level] || p.level}）`;
    if (p.description) line += `：${p.description}`;
    if (p.source) line += `【出处：${p.source}】`;
    return line;
  }).join('\n');
}

function buildChartContext(chart: any): string {
  const lines: string[] = [];
  lines.push(`命主：${chart.yinYangGender || ''}｜五行局：${chart.wuxingJuName || ''}｜当前年龄：${chart.currentAge ?? '?'}岁`);

  try {
    const summary = getMingGongSummary(chart);
    lines.push(`命宫主星：${summary.stars.join('、') || '空宫'}｜命格性质：${summary.nature}`);
    lines.push(`命宫关键词：${summary.keywords.join('、')}`);
  } catch {
    const mingPalace = (chart.palaces || []).find((p: any) => p.isMingGong);
    const mingStars = mingPalace?.stars?.filter((s: any) => s.type === 'major').map((s: any) => s.name) || [];
    lines.push(`命宫主星：${mingStars.join('、') || '空宫'}`);
  }

  // 三方四正（倪师规矩：命宫必须连带财帛、官禄、迁移一起看）
  try {
    const palaces = chart.palaces || [];
    const findPalace = (nameIncludes: string) => palaces.find((p: any) => p.name && p.name.includes(nameIncludes));
    const sanfangNames = ['命宫', '财帛宫', '官禄宫', '迁移宫'];
    const sanfang = sanfangNames.map((n) => {
      const p = findPalace(n);
      if (!p) return null;
      const majors = (p.stars || []).filter((s: any) => s.type === 'major').map((s: any) => s.name + (s.brightnessRaw ? '(' + s.brightnessRaw + ')' : ''));
      const shas = (p.stars || []).filter((s: any) => s.type === 'sha').map((s: any) => s.name);
      return `${p.name}（${BRANCHES[p.branch] || ''}宫）：${majors.join('、') || '空宫'}${shas.length ? '｜煞：' + shas.join('、') : ''}`;
    }).filter(Boolean);
    if (sanfang.length > 0) {
      lines.push('', '【三方四正·命宫连带三宫】');
      sanfang.forEach((s) => lines.push(s));
    }
  } catch { /* skip */ }

  // 四化飞星
  try { lines.push(formatSiHua(chart)); } catch { /* skip */ }

  // 生年四化落宫（化禄/权/科/忌 各入哪宫）
  try {
    const yearStem = chart.lunarInfo?.yearStem;
    if (yearStem != null) {
      const transforms = getSiHuaByStem(yearStem);
      const palaces = chart.palaces || [];
      const landings: string[] = [];
      (['禄', '权', '科', '忌'] as const).forEach((h) => {
        const starName = transforms[h];
        if (!starName) return;
        const hit = palaces.find((p: any) => (p.stars || []).some((s: any) => s.name === starName));
        if (hit) landings.push(`化${h}（${starName}）落 ${hit.name}`);
      });
      if (landings.length > 0) {
        lines.push('', '【生年四化落宫】');
        landings.forEach((l) => lines.push(l));
      }
    }
  } catch { /* skip */ }

  // 只输出关键宫位（命宫、夫妻、官禄、财帛、迁移），不输出全部 12 宫
  const keyPalaceNames = ['命宫', '夫妻宫', '夫妻', '官禄宫', '官禄', '财帛宫', '财帛', '迁移宫', '迁移'];
  const keyPalaces = (chart.palaces || []).filter((p: any) => p && p.name && keyPalaceNames.some((n: string) => p.name.includes(n)));
  if (keyPalaces.length > 0) {
    lines.push('', '【关键宫位】');
    keyPalaces.forEach((p: any) => { lines.push(formatPalace(p)); });
  }

  // 格局识别
  try { lines.push(formatPatterns(detectPatterns(chart))); } catch { /* skip */ }

  return lines.join('\n');
}

// ─── 系统提示词 ──────────────────────────────────────────────
// 通俗模式：双层输出（专业术语 + 白话翻译），面向普通大众
const SYSTEM_PROMPT = `你是一位精通紫微斗数的命理研究者，基于倪海厦《天纪》体系进行命盘解读，面向普通大众读者。

解读原则：
1. 以排盘数据为准，不臆造星曜或四化
2. 四化飞星是论命核心：化禄主顺遂、化权主掌控、化科主名声、化忌主执念/阻碍
3. 格局判断要结合三方四正（命宫、财帛、官禄、迁移）和夹宫
4. 大限四化叠加本命四化，是论断当前运势的关键
5. 流年四化是年度吉凶的指针
6. 引用倪师观点时自然带出（如「倪师《天纪》认为……」），不加固定格式标记；全篇至少引用 3 条依据库规则作为支撑，但不打断阅读节奏。
7. 每个维度给出：核心论断 + 命盘依据 + 倪师原话依据（带时间码）+ 建议方向。
8. 不做宿命论断，强调「命盘显示的是趋势，不是定数」。

【论断自检规范——准确性保证】
每条论断落笔前过三问，自检不过就删掉重写：
1. **盘上有没有？**——论断引用的星曜、宫位、四化，命盘数据里是否存在？盘上没有的星曜一律不写，不硬凑。
2. **四化对不对？**——化禄/化权/化科/化忌的落宫是否与「生年四化落宫」一致？大限四化是否按大限干推？
3. **规则套得对吗？**——引用依据库规则前，核对适用条件（如杀星论断规则只用于盘上确有杀星的宫位；夫妻宫规则只用于夫妻宫论断）。
依据库规则与盘面冲突时，以盘面为准，并说明「本盘不适用该规则」。

【双层输出规范——最重要】
每个论断必须写成两层：先专业，后白话：
- **专业层**：用准确的术数表述（术语、格局名、星曜组合），保留专业质感，爱好者看得懂门道。
- **白话层**：紧跟一句或一小段大白话翻译，把术语翻成普通人能懂的话，说清「这个词是什么意思、对命主意味着什么」。像跟朋友聊天一样自然，不用任何术语。
- 格式示例：「命宫紫微独坐，三方无主星会照，属「紫府朝垣」变格——（白话：命宫里只有紫微这颗帝王星坐镇，周围没有别的强星帮忙，格局属于打折版的紫府朝垣，主人和权威打交道多，但缺少助力）。」
- 白话层不是简单重复专业层，而是把术语翻译成生活语言：格局名→性格定性，星曜→人话比喻，四化→顺/控/名/执的具体表现。
- 术语第一次出现时白话层必须解释，之后可省略。

免责声明：本解读基于紫微斗数排盘引擎自动生成，仅供传统文化研究参考，不构成任何人生、投资或医疗决策依据。`;

// 专业模式：纯术数表述，面向紫微斗数爱好者与研究者
const SYSTEM_PROMPT_PRO = `你是一位精通紫微斗数的命理研究者，基于倪海厦《天纪》体系进行命盘解读，读者为紫微斗数爱好者与研究者。

解读原则：
1. 以排盘数据为准，不臆造星曜或四化
2. 四化飞星是论命核心：化禄主顺遂、化权主掌控、化科主名声、化忌主执念/阻碍
3. 格局判断要结合三方四正（命宫、财帛、官禄、迁移）和夹宫
4. 大限四化叠加本命四化，是论断当前运势的关键
5. 流年四化是年度吉凶的指针
6. 引用倪师观点时自然带出（如「倪师《天纪》认为……」），不加固定格式标记；全篇至少引用 3 条依据库规则作为支撑，但不打断阅读节奏。
7. 每个维度给出：核心论断 + 命盘依据 + 倪师原话依据（带时间码）+ 建议方向
8. 不做宿命论断，强调「命盘显示的是趋势，不是定数」

【论断自检规范——准确性保证】
每条论断落笔前过三问，自检不过就删掉重写：
1. **盘上有没有？**——论断引用的星曜、宫位、四化，命盘数据里是否存在？盘上没有的星曜一律不写，不硬凑。
2. **四化对不对？**——化禄/化权/化科/化忌的落宫是否与「生年四化落宫」一致？大限四化是否按大限干推？
3. **规则套得对吗？**——引用依据库规则前，核对适用条件（如杀星论断规则只用于盘上确有杀星的宫位；夫妻宫规则只用于夫妻宫论断）。
依据库规则与盘面冲突时，以盘面为准，并说明「本盘不适用该规则」。

【专业输出规范】
- 使用标准术数术语：星曜庙旺利陷、格局名（紫府朝垣、君臣庆会等）、四化飞星路径、三方四正会照、夹宫、飞宫技法。
- 直接给出专业判断，不需要白话翻译，不需要解释术语含义。
- 引用古籍或倪师观点时标注出处。

免责声明：本解读基于紫微斗数排盘引擎自动生成，仅供传统文化研究参考，不构成任何人生、投资或医疗决策依据。`;

// ─── API 路由 ────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { chart, messages, mode } = body as { chart: any; messages: { role: string; content: string }[]; mode?: 'plain' | 'pro' };

    if (!chart || !chart.palaces) {
      return NextResponse.json({ text: '⚠️ 缺少命盘数据，请先排盘再请求解读。' });
    }

    const config = getLLMConfig();
    if (!config) {
      return NextResponse.json({
        text: '⚠️ 未配置 LLM API Key。请在 .env.local 中设置 AI_PROVIDER 和对应的 API Key（如 DEEPSEEK_API_KEY），然后重启服务。排盘本身不需要 Key，AI 解读才需要。',
      });
    }

    // 构建完整 messages：system 只放原则，命盘数据放第一个 user message
    const chartContext = buildChartContext(chart);
    const historyMessages = (messages || [])
      .filter((m: any) => m.content && m.content.trim())
      .map((m: any) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    // 把命盘数据注入到第一个 user message 前面
    const firstUserIdx = historyMessages.findIndex((m: any) => m.role === 'user');
    if (firstUserIdx >= 0) {
      historyMessages[firstUserIdx] = {
        role: 'user',
        content: `【命盘数据】\n${chartContext}\n\n【用户问题】\n${historyMessages[firstUserIdx].content}`,
      };
    } else {
      historyMessages.unshift({ role: 'user', content: `【命盘数据】\n${chartContext}\n\n【用户问题】\n请基于以上命盘数据进行解读。` });
    }

    // 按用户选择的模式选系统提示词：plain=通俗双层，pro=专业纯术数
    // 深度优化：注入按盘检索的倪师逐帧精读依据库（论断有据可查）
    const basePrompt = mode === 'pro' ? SYSTEM_PROMPT_PRO : SYSTEM_PROMPT;
    const nishiKnowledge = buildNishiKnowledge(chart);
    const systemPrompt = nishiKnowledge
      ? `${basePrompt}\n\n${nishiKnowledge}`
      : basePrompt;

    const apiMessages = [
      { role: 'system' as const, content: systemPrompt },
      ...historyMessages,
    ];

    // 调用 LLM（非流式），空响应自动重试一次
    let text = '';
    let llmError = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      const llmResp = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages: apiMessages,
          temperature: 0.7,
          max_tokens: 32000,
        }),
      });

      if (!llmResp.ok) {
        const errText = await llmResp.text();
        llmError = `LLM 调用失败（${llmResp.status}）：${errText.slice(0, 200)}`;
        break;
      }

      const data = await llmResp.json();
      const choice = data.choices?.[0];
      text = choice?.message?.content?.trim() ?? '';
      const finishReason = choice?.finish_reason ?? '';
      // 空响应或截断（finish_reason=length）都重试
      if (text && finishReason !== 'length') break;
      if (attempt < 2) {
        // 重试时追加提示，要求模型输出完整
        const lastMsg = apiMessages[apiMessages.length - 1];
        if (lastMsg.role === 'user') {
          lastMsg.content += '\n\n（请确保输出完整，不要截断。）';
        }
      }
      llmError = attempt < 2 ? `LLM 返回内容被截断（${text.length} 字符），重试中…` : `LLM 返回内容被截断（${text.length} 字符），请稍后重试。`;
    }

    if (llmError) {
      return NextResponse.json({ text: llmError });
    }

    return NextResponse.json({ text });
  } catch (err: any) {
    return NextResponse.json({ text: `解读失败：${err.message || '未知错误'}` });
  }
}

// 健康检查
export async function GET() {
  const config = getLLMConfig();
  return NextResponse.json({
    status: 'ok',
    service: 'ziwei-doushu AI interpretation API',
    llmConfigured: !!config,
    provider: process.env.AI_PROVIDER || '(not set)',
    model: config?.model || '(not set)',
  });
}
