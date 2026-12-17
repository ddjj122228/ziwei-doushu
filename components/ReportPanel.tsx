'use client';
import { useState, useMemo } from 'react';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { buildStudyReport, buildPalaceReport, buildPremiumReport, type StudyReport } from '@/lib/ziwei/report';
import { useTheme } from '@/components/ThemeProvider';

interface ReportPanelProps {
  chart: ZiweiChart;
}

/** 模拟支付：记录已解锁档位（上线前替换为微信支付回调） */
const TIER_KEY = 'ziwei_report_unlocked';

type TierId = 'single' | 'full' | 'premium';
const TIERS: { id: TierId; name: string; price: string; desc: string }[] = [
  { id: 'single', name: '单宫研习报告', price: '¥39.9', desc: '选择一个宫位：主星、对宫借星、传统释义与研习要点' },
  { id: 'full', name: '全盘研习手册', price: '¥99', desc: '命盘总览＋十二宫结构＋四化与格局依据＋研习提示' },
  { id: 'premium', name: '研习手册＋学习会员', price: '¥199', desc: '全盘手册＋入门七讲＋30 天课程助教' },
];

export default function ReportPanel({ chart }: ReportPanelProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [activeTier, setActiveTier] = useState<TierId>('full');
  const [unlocked, setUnlocked] = useState<Set<TierId>>(() => {
    try {
      const raw = localStorage.getItem(TIER_KEY);
      return new Set<TierId>(raw ? (JSON.parse(raw) as TierId[]) : []);
    } catch {
      return new Set();
    }
  });
  const [paying, setPaying] = useState(false);

  const report: StudyReport = useMemo(() => {
    if (activeTier === 'single') return buildPalaceReport(chart, '命宫');
    if (activeTier === 'premium') return buildPremiumReport(chart);
    return buildStudyReport(chart);
  }, [activeTier, chart]);

  const isUnlocked = unlocked.has(activeTier);
  const previewSections = report.sections.slice(0, isUnlocked ? report.sections.length : 2);

  const handlePay = () => {
    setPaying(true);
    // 模拟支付流程：真实上线时此处应调用微信支付，并在支付回调确认到账后才解锁
    setTimeout(() => {
      const next = new Set(unlocked);
      next.add(activeTier);
      setUnlocked(next);
      try { localStorage.setItem(TIER_KEY, JSON.stringify([...next])); } catch { /* ignore */ }
      setPaying(false);
    }, 1200);
  };

  const goldText = isDark ? '#d4a843' : '#7a5008';
  const labelClr = isDark ? 'rgba(180,200,225,0.9)' : 'rgba(120,80,10,0.55)';
  const inputBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,252,240,0.8)';
  const inputBorder = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(200,160,60,0.25)';
  const panelBg = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(255,250,235,0.7)';
  const panelBorder = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(200,160,60,0.2)';
  const muted = isDark ? 'rgba(180,200,225,0.55)' : 'rgba(120,90,40,0.5)';

  return (
    <div style={{
      background: isDark ? 'rgba(8,16,40,0.85)' : 'rgba(255,255,255,0.92)',
      border: `1px solid ${panelBorder}`,
      borderRadius: '20px',
      padding: '24px',
    }}>
      {/* 头部 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
        <h3 style={{ color: goldText, fontSize: '13px', letterSpacing: '0.3em', fontWeight: 600 }}>研习报告</h3>
        <span style={{ fontSize: '10px', color: muted }}>传统文化研习材料</span>
      </div>

      {/* 档位选择 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '18px' }}>
        {TIERS.map(t => {
          const active = activeTier === t.id;
          const owned = unlocked.has(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTier(t.id)}
              style={{
                padding: '10px 8px',
                borderRadius: '12px',
                border: `1px solid ${active ? 'rgba(180,120,20,0.55)' : inputBorder}`,
                background: active ? 'rgba(180,120,20,0.08)' : inputBg,
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.2s',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 600, color: active ? goldText : labelClr }}>{t.name}</div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: active ? goldText : 'rgba(120,80,10,0.8)', margin: '3px 0' }}>{t.price}</div>
              <div style={{ fontSize: '9px', color: muted, lineHeight: 1.5 }}>{t.desc}</div>
              {owned && <div style={{ fontSize: '9px', color: 'rgba(34,139,34,0.8)', marginTop: '4px' }}>已解锁 ✓</div>}
            </button>
          );
        })}
      </div>

      {/* 报告正文 */}
      <div style={{ background: panelBg, border: `1px solid ${panelBorder}`, borderRadius: '14px', padding: '16px', minHeight: '200px' }}>
        {previewSections.map(sec => (
          <div key={sec.id} style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: goldText, marginBottom: '8px', letterSpacing: '0.1em' }}>{sec.title}</div>
            <pre style={{
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'inherit',
              fontSize: '12px',
              lineHeight: 1.9,
              color: isDark ? 'rgba(220,230,245,0.9)' : 'rgba(60,40,10,0.85)',
              margin: 0,
            }}>{sec.body}</pre>
          </div>
        ))}

        {/* 付费墙 */}
        {!isUnlocked && (
          <div style={{
            borderTop: `1px dashed ${inputBorder}`,
            paddingTop: '16px',
            textAlign: 'center',
          }}>
            <div style={{ fontSize: '11px', color: muted, marginBottom: '10px' }}>
              已展示试读部分（{previewSections.length}／{report.sections.length} 节）。解锁后查看完整研习内容。
            </div>
            <button
              type="button"
              onClick={handlePay}
              disabled={paying}
              style={{
                padding: '11px 32px',
                borderRadius: '12px',
                border: 'none',
                fontSize: '13px',
                fontWeight: 600,
                letterSpacing: '0.1em',
                cursor: paying ? 'not-allowed' : 'pointer',
                background: paying ? 'rgba(180,120,20,0.2)' : (isDark
                  ? 'linear-gradient(135deg, rgba(180,130,40,0.9), rgba(240,200,80,0.9))'
                  : 'linear-gradient(135deg, #9a6210, #c88020)'),
                color: paying ? goldText : (isDark ? '#08080a' : '#fff8e8'),
              }}
            >
              {paying ? '支付处理中…' : `解锁完整报告 · ${TIERS.find(t => t.id === activeTier)?.price}`}
            </button>
            <div style={{ fontSize: '9px', color: muted, marginTop: '8px' }}>
              模拟支付（本地演示）——上线时由微信支付回调确认到账后解锁
            </div>
          </div>
        )}
      </div>

      {/* 免责声明 */}
      <div style={{ fontSize: '9px', color: muted, marginTop: '12px', lineHeight: 1.7 }}>
        本报告为紫微斗数传统文化研习材料，仅讲解盘面结构与传统释义，不预测个人命运，不构成健康、婚恋、投资或职业决策建议；传统术数结论未经现代科学验证，请理性阅读。
      </div>
    </div>
  );
}
