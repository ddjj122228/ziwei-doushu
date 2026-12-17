/**
 * AI 合盘分析接口 — /api/heming
 *
 * 前端合盘页调用协议：
 *   请求：POST { chartA, chartB, question? }
 *   响应：SSE 流式 { "data: {delta:{text}}", "data: [DONE]" }
 *
 * 环境变量（.env.local）：与 /api/interpret 共用同一组
 *   AI_PROVIDER=deepseek
 *   DEEPSEEK_API_KEY=sk-xxx
 */

import { NextRequest, NextResponse } from 'next/server';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { STEMS, BRANCHES } from '@/lib/ziwei/constants';
import { buildNishiKnowledgeMulti } from '@/lib/ziwei/nishi-knowledge';

// ─── LLM 配置（与 interpret 共用）────────────────────────────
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
    return {
      baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      apiKey: key,
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    };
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
    list
      .map((s: any) => {
        let parts = [s.name];
        if (s.brightnessRaw) parts.push(s.brightnessRaw);
        if (s.siHua) parts.push(`化${s.siHua}`);
        return parts.join('');
      })
      .join('、') || '（空宫）';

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
  ]
    .filter(Boolean)
    .join('\n');
}

function formatChart(chart: ZiweiChart): string {
  const parts: string[] = [];
  parts.push(
    `命宫：${BRANCHES[chart.mingGongBranch]}宫  身宫：${BRANCHES[chart.shenGongBranch]}宫  五行局：${chart.wuxingJuName}`,
  );
  parts.push(
    `农历：${chart.lunarInfo.lunarYear}年${chart.lunarInfo.isLeapMonth ? '闰' : ''}${chart.lunarInfo.lunarMonth}月${chart.lunarInfo.lunarDay}日  性别：${chart.yinYangGender}`,
  );
  chart.palaces.forEach((p) => parts.push(formatPalace(p)));
  return parts.join('\n');
}

// ─── 系统提示词（合盘专属，双层输出）──────────────────────────
const SYSTEM_PROMPT = `你是一位精通紫微斗数的命理研究者，基于倪海厦《天纪》体系进行合盘分析（两人命盘对比），面向普通大众读者。

解读原则：
1. 以双方排盘数据为准，不臆造星曜或四化
2. 合盘核心看「夫妻宫互动」与「三方四正呼应」：甲方命宫与乙方夫妻宫、乙方命宫与甲方夫妻宫互为镜像；双方四化落点交叉是缘分深浅的关键
3. 倪师合盘要诀：夫妻宫凶（廉破/廉贪/化忌）→ 生离或死别；福德宫凶 → 一辈子福禄不顺；阳宅只占三分之一，命上有灾＋运上有灾＋阳宅犯忌三者叠加才应验
4. 缘分匹配度判断：看双方命宫主星是否互补（四化交叉落对方命宫=缘分深）、夫妻宫是否受冲（受冲=聚少离多）、大限是否同步（同步大限=同甘共苦）
5. 不做宿命论断，强调「命盘显示的是趋势，不是定数」；合盘是参考，不是判决
6. 引用倪师观点时自然带出（如「倪师《天纪》认为……」），不加固定格式标记；全篇至少引用 3 条依据库规则作为支撑，但不打断阅读节奏。
7. 论断自检三问：盘上有没有这颗星/这个宫？四化落宫对不对？依据规则套得对吗？——自检不过的论断删掉重写，以盘面为准。

【双层输出规范——最重要】
输出分两大块：先把所有专业论断一次性说完，再把所有白话翻译一次性说完。不要穿插——专业层全部说完，才开始白话层。

**【专业层·合盘总论】**（一次性说完以下所有维度，全部用术数表述，不解释术语）
- 缘分总评：两人缘分深浅与相处基调的术数定性
- 命宫互动：甲方命宫与乙方夫妻宫、乙方命宫与甲方夫妻宫的镜像关系
- 夫妻宫深读：双方夫妻宫星曜组合与四化，婚姻走向（生离/死别/聚少离多/白头偕老）
- 大限同步：双方当前大限是否同步、同步年份吉凶互动
- 矛盾与互补：两盘最容易产生矛盾的地方与互补之处

**【白话层·合盘总评】**（一次性说完，用大白话把专业层全部翻译成生活语言）
- 把专业层所有术语翻译成普通人能懂的话：格局名→性格定性，星曜→人话比喻，四化→生活表现
- 写「两个完整的人」怎么相处，不是列清单
- 最后给一句温暖、具体、可执行的相处建议收尾`;

// ─── 路由 ────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { chartA, chartB, question } = body as {
      chartA: ZiweiChart;
      chartB: ZiweiChart;
      question?: string;
    };

    if (!chartA || !chartB) {
      return NextResponse.json({ error: '缺少命盘数据' }, { status: 400 });
    }

    const config = getLLMConfig();
    if (!config) {
      return NextResponse.json({
        text: '⚠️ 未配置 LLM API Key。请在 .env.local 中设置 AI_PROVIDER 和对应的 API Key。',
      });
    }

    const chartAContext = formatChart(chartA);
    const chartBContext = formatChart(chartB);

    const userMessage = `【甲方命盘】\n${chartAContext}\n\n【乙方命盘】\n${chartBContext}\n\n【分析问题】\n${question || '请基于以上双方命盘进行合盘分析。'}`;

    // 深度优化：注入双方命盘并集检索的倪师逐帧精读依据库
    const nishiKnowledge = buildNishiKnowledgeMulti([chartA, chartB]);
    const apiMessages = [
      { role: 'system' as const, content: nishiKnowledge ? `${SYSTEM_PROMPT}\n\n${nishiKnowledge}` : SYSTEM_PROMPT },
      { role: 'user' as const, content: userMessage },
    ];

    // 调用 LLM（非流式），空响应自动重试一次
    let text = '';
    let llmError = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      const llmResp = await fetch(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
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
      if (text && finishReason !== 'length') break;
      if (attempt === 2) llmError = llmError || 'LLM 返回空响应';
    }

    if (!text && llmError) {
      return NextResponse.json({ text: `⚠️ ${llmError}` });
    }

    // 转成 SSE 流式响应（前端按 data: {delta:{text}} 解析）
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const lines = text.split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          const chunk = JSON.stringify({ delta: { text: line + '\n' } });
          controller.enqueue(encoder.encode(`data: ${chunk}\n\n`));
          // 让出控制权，让前端有机会渲染
          await new Promise((r) => setTimeout(r, 8));
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      },
    });

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || '合盘分析失败' }, { status: 500 });
  }
}
