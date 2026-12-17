import type { ZiweiChart, Palace } from './types';
import { BRANCHES, STEMS, SHICHEN } from './constants';

export interface ReportSection {
  id: string;
  title: string;
  body: string;
}

export interface StudyReport {
  sections: ReportSection[];
  generatedAt: string;
}

/** 防御性取主星名列表 */
function majorStarNames(p: Palace | undefined | null): string[] {
  return (p?.stars || [])
    .filter((s: any) => s.type === 'major')
    .map((s: any) => {
      let name = s.name;
      if (s.brightnessRaw) name += `（${s.brightnessRaw}）`;
      if (s.siHua) name += `化${s.siHua}`;
      return name;
    });
}

/** 构建全盘研习报告（99 元档内容） */
export function buildStudyReport(chart: any): StudyReport {
  const lines: ReportSection[] = [];

  // ── 1. 命盘结构总览 ──
  const overview: string[] = [];
  overview.push(`出生信息：${chart.yinYangGender || '未注明'}｜五行局：${chart.wuxingJuName || '未注明'}`);
  overview.push(`命主星：${chart.mingZhu || '未注明'}｜身主星：${chart.shenZhu || '未注明'}`);
  const mingPalace = (chart.palaces || []).find((p: any) => p.isMingGong);
  overview.push(`命宫主星：${majorStarNames(mingPalace).join('、') || '空宫'}`);
  if (chart.currentAge != null) overview.push(`当前年龄：${chart.currentAge} 岁`);
  lines.push({ id: 'overview', title: '一、命盘结构总览', body: overview.join('\n') });

  // ── 2. 十二宫星曜结构 ──
  const palaceLines: string[] = [];
  for (const p of chart.palaces || []) {
    if (!p || !p.name) continue;
    const majors = majorStarNames(p);
    const branchName = BRANCHES[p.branch] || '';
    palaceLines.push(`【${p.name}】${branchName}宫（${STEMS[p.stem] || ''}干）`);
    palaceLines.push(majors.length ? `  主星：${majors.join('、')}` : '  空宫（借对宫论）');
    const lucky = (p.stars || []).filter((s: any) => s.type === 'lucky').map((s: any) => s.name);
    if (lucky.length) palaceLines.push(`  吉曜：${lucky.join('、')}`);
  }
  lines.push({ id: 'palaces', title: '二、十二宫星曜结构', body: palaceLines.join('\n') });

  // ── 3. 四化与格局 ──
  const sihuaLines: string[] = [];
  const yearStem = chart.lunarInfo?.yearStem;
  if (yearStem != null && STEMS[yearStem]) {
    sihuaLines.push(`生年天干：${STEMS[yearStem]}`);
  }
  lines.push({ id: 'sihua', title: '三、四化与格局研习', body: sihuaLines.length ? sihuaLines.join('\n') : '（四化数据未提供）' });

  // ── 4. 研习提示 ──
  lines.push({
    id: 'study',
    title: '四、研习提示',
    body: [
      '· 本报告为紫微斗数传统文化研习材料，讲解盘面结构、星曜与格局的判断依据，不构成对个人命运、健康、婚恋或投资事务的预测与决策建议。',
      '· 传统术数为民俗文化体系，其结论未经现代科学验证，请理性阅读。',
      '· 研习建议：从命宫与三方四正入手，先记熟十四主星与四化的基本含义，再对照本盘逐宫研读。',
      '· 进阶方向：格局的成破条件、大限四化与本命四化的叠加关系，可结合课程内容逐步深入。',
    ].join('\n'),
  });

  return { sections: lines, generatedAt: new Date().toISOString() };
}

/** 构建单宫研习报告（39.9 元档内容） */
export function buildPalaceReport(chart: any, palaceName: string): StudyReport {
  const p = (chart.palaces || []).find((x: any) => x && x.name === palaceName);
  const majors = majorStarNames(p);
  const opposite = p ? (chart.palaces || []).find((o: any) => o && ((o.branch + 6) % 12) === p.branch) : null;
  const oppositeMajors = majorStarNames(opposite);

  const body: string[] = [];
  body.push(`所选宫位：${palaceName}（${p ? BRANCHES[p.branch] + '宫' : ''}）`);
  body.push('');
  body.push('【宫内主星】');
  body.push(majors.length
    ? majors.map(m => `· ${m}`).join('\n')
    : '· 空宫：借对宫主星论，见下');
  body.push('');
  body.push('【对宫（借星）】');
  body.push(oppositeMajors.length
    ? oppositeMajors.map(m => `· ${m}`).join('\n')
    : '· 对宫亦无主星');
  body.push('');
  body.push('【研习要点】');
  body.push(`· 先明确「${palaceName}」在人事十二宫中的对应领域（命宫=自我、夫妻宫=婚姻、官禄宫=事业、财帛宫=财富等）。`);
  body.push('· 观察宫内主星的庙旺利陷与四化标记：庙旺得为强，陷地为弱；化禄主顺遂、化权主掌控、化科主声名、化忌主执念，这些是研习传统释义的基本坐标。');
  body.push('· 结构分析法：先看本宫主星，再看对宫借星，最后合三方四正（本宫、对宫、三合位）综合判断——这是传统论盘的基本路径。');
  body.push('· 本节只讲结构与传统释义，不对个人在该领域的前景作预测。');

  return {
    sections: [{ id: 'palace', title: `${palaceName}·单宫研习`, body: body.join('\n') }],
    generatedAt: new Date().toISOString(),
  };
}

/** 199 元档：全盘报告 + 学习路径说明 */
export function buildPremiumReport(chart: any): StudyReport {
  const base = buildStudyReport(chart);
  base.sections.push({
    id: 'course',
    title: '五、学习内容与助教说明',
    body: [
      '【配套学习内容】',
      '· 紫微入门七讲：十二宫、十四主星、四化飞星、三方四正、格局判定、大限流年、学习方法。',
      '· 星曜知识卡：每颗主星的传统释义、古籍出处与流派差异标注。',
      '· 排盘练习：对照本盘逐宫自测，再核对课程解析。',
      '【AI 课程助教（30 天）】',
      '· 助教回答限于体系释义与出处考据，例如「化禄与化忌在体系中各指什么」「君臣庆会格的成格条件」。',
      '· 助教不提供个人命运预测、健康判断或投资婚恋决策建议。',
    ].join('\n'),
  });
  return base;
}

export { SHICHEN };
