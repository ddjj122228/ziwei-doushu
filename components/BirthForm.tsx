'use client';
import { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { BirthInfo } from '@/lib/ziwei/types';
import { SHICHEN } from '@/lib/ziwei/constants';
import { useTheme } from '@/components/ThemeProvider';
import { PROVINCES } from '@/lib/ziwei/cities';
import { formToBirthInfo, formToTrueSolarTime, validateLunarDate } from '@/lib/ziwei/share';

/** 常用命主（localStorage 持久化） */
interface SavedPerson {
  id: string;
  name: string;
  form: BirthFormState;
  savedAt: number;
}

const SAVED_KEY = 'ziwei-saved-persons';
const MAX_SAVED = 12;

function loadSavedPersons(): SavedPerson[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((p: any) => p && p.form && p.form.year) : [];
  } catch { return []; }
}

function persistSavedPersons(list: SavedPerson[]) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch { /* 隐私模式等场景忽略 */ }
}

export interface BirthFormState {
  name: string;
  year: string;
  month: string;
  day: string;
  /** 公历/农历切换：'solar' 公历输入，'lunar' 农历输入（内部转公历排盘） */
  calendarMode: 'solar' | 'lunar';
  /** 农历闰月标记（仅 calendarMode='lunar' 时有效） */
  isLeapMonth: boolean;
  clockHour: string;
  clockMinute: string;
  /** 十二时辰模式：true=按时辰选，false=精确时分 */
  shichenMode: boolean;
  /** 时辰地支索引 0-11（子=0 … 亥=11），仅 shichenMode=true 时有效 */
  shichenIndex: number;
  unknownTime: boolean;
  province: string;
  city: string;
  longitude: number;
  gender: 'male' | 'female';
}

interface BirthFormProps {
  onSubmit: (info: BirthInfo) => void;
  loading?: boolean;
  initialData?: Partial<BirthFormState>;
  onFormSave?: (data: BirthFormState) => void;
  /** 隐藏内部「立即起盘」按钮（合盘等场景由父级统一触发） */
  hideSubmit?: boolean;
}

const SHICHEN_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

/** 检查日期是否合法 */
function isValidDate(y: number, m: number, d: number): boolean {
  if (!y || !m || !d) return false;
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export default function BirthForm({ onSubmit, loading, initialData, onFormSave, hideSubmit }: BirthFormProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [form, setForm] = useState<BirthFormState>({
    name: initialData?.name ?? '',
    year: initialData?.year ?? '',
    month: initialData?.month ?? '',
    day: initialData?.day ?? '',
    calendarMode: initialData?.calendarMode ?? 'solar',
    isLeapMonth: initialData?.isLeapMonth ?? false,
    clockHour: initialData?.clockHour ?? '8',
    clockMinute: initialData?.clockMinute ?? '0',
    shichenMode: initialData?.shichenMode ?? false,
    shichenIndex: initialData?.shichenIndex ?? 0,
    unknownTime: initialData?.unknownTime ?? false,
    province: initialData?.province ?? '',
    city: initialData?.city ?? '',
    longitude: initialData?.longitude ?? 120,
    gender: initialData?.gender ?? 'male',
  });

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saveToast, setSaveToast] = useState('');

  // ─── 常用命主（localStorage 持久化） ───────────────────────
  const [savedPersons, setSavedPersons] = useState<SavedPerson[]>(() => loadSavedPersons());

  const loadPerson = useCallback((p: SavedPerson) => {
    setForm({ ...p.form });
    setTouched({});
    setSubmitAttempted(false);
    // 排盘场景：点芯片直接起盘（一键复盘）；合盘等 hideSubmit 场景只填表，由父级统一触发
    if (!hideSubmit && p.form.year && p.form.month && p.form.day) {
      const f = p.form;
      const lunarValid = f.calendarMode === 'lunar'
        ? validateLunarDate(parseInt(f.year), parseInt(f.month), f.isLeapMonth, parseInt(f.day))
        : true;
      if (lunarValid) onSubmit(formToBirthInfo(f));
    }
  }, [hideSubmit, onSubmit]);

  const removePerson = useCallback((id: string) => {
    setSavedPersons(prev => {
      const next = prev.filter(p => p.id !== id);
      persistSavedPersons(next);
      return next;
    });
  }, []);

  const saveCurrent = useCallback(() => {
    // 至少填了年月日才允许存
    if (!form.year || !form.month || !form.day) return;
    const name = (form.name || '').trim() || `${form.year}-${form.month}-${form.day}`;
    const timeKey = form.unknownTime ? -1 : (form.shichenMode ? `s${form.shichenIndex}` : `c${form.clockHour}:${form.clockMinute}`);
    const birthKey = `${form.year}|${form.month}|${form.day}|${form.calendarMode}|${form.isLeapMonth ? 1 : 0}|${timeKey}|${form.gender}`;
    // 同名同盘已存过 → 跳过
    if (savedPersons.some(p => p.name === name && p.form && `${p.form.year}|${p.form.month}|${p.form.day}|${p.form.calendarMode}|${p.form.isLeapMonth ? 1 : 0}|${(p.form.unknownTime ? -1 : (p.form.shichenMode ? `s${p.form.shichenIndex}` : `c${p.form.clockHour}:${p.form.clockMinute}`))}|${p.form.gender}` === birthKey)) return;
    const next = [{ id: `p_${Date.now()}`, name, form: { ...form }, savedAt: Date.now() }, ...savedPersons].slice(0, MAX_SAVED);
    setSavedPersons(next);
    persistSavedPersons(next);
    setSaveToast(`已存「${name}」`);
    window.setTimeout(() => setSaveToast(''), 2200);
  }, [form, savedPersons]);

  // 表单状态变化时实时同步给父级（合盘等场景下父级靠这个收集双方数据）
  useEffect(() => {
    onFormSave?.({ ...form });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const cityList = useMemo(() => {
    const prov = PROVINCES.find(p => p.name === form.province);
    return prov ? prov.cities : [];
  }, [form.province]);

  const solarTime = formToTrueSolarTime(form);
  const branch = form.unknownTime ? 0 : solarTime.branch;
  const offsetMin = Math.round(solarTime.totalCorrectionMinutes);
  const shichenInfo = SHICHEN[branch];

  // ─── 校验逻辑 ───────────────────────────────────────────────
  const y = parseInt(form.year) || 0;
  const m = parseInt(form.month) || 0;
  const d = parseInt(form.day) || 0;

  const errors = {
    year: !form.year ? '请选择出生年份'
      : y < 1940 || y > 2030 ? '年份范围：1940–2030'
      : '',
    month: !form.month ? '请选择月份' : '',
    day: !form.day ? '请选择日期'
      : form.year && form.month && !isValidDate(y, m, d) ? (form.calendarMode === 'lunar' ? '阴历日期不合法' : `${m}月没有${d}日`)
      : '',
  };
  const hasError = Object.values(errors).some(Boolean);

  // 农历模式下用 lunar-javascript 校验日期合法性（校验函数在 share.ts）
  const lunarValid = form.calendarMode === 'lunar' && form.year && form.month && form.day
    ? validateLunarDate(parseInt(form.year), parseInt(form.month), form.isLeapMonth, parseInt(form.day))
    : true;

  // ─── 完成度（用于进度条） ────────────────────────────────
  const steps = [
    !!form.year && !!form.month && !!form.day && !errors.year && !errors.month && !errors.day,
    !!form.province && !!form.city,
    form.unknownTime || (!!form.clockHour && !!form.clockMinute),
    true, // 性别有默认值
  ];
  const completedSteps = steps.filter(Boolean).length;

  // ─── Summary chip：全部必填完成后显示 ───────────────────
  const showSummary = steps[0] && steps[2] && !hasError && lunarValid;
  const summaryText = showSummary
    ? [
        form.calendarMode === 'lunar'
          ? `${y}年${form.isLeapMonth ? '闰' : ''}${m}月${d}日（阴历）`
          : `${y}年${m}月${d}日`,
        form.city || (form.province ? form.province : ''),
        form.unknownTime ? '时辰不详' : (form.shichenMode ? `${SHICHEN_NAMES[form.shichenIndex]}时` : `${SHICHEN_NAMES[branch]}时`),
        form.gender === 'male' ? '男' : '女',
      ].filter(Boolean).join(' · ')
    : '';

  const handleProvince = (prov: string) => {
    const provData = PROVINCES.find(p => p.name === prov);
    const firstCity = provData?.cities[0];
    setForm({ ...form, province: prov, city: firstCity?.name || '', longitude: firstCity?.longitude ?? 120 });
  };

  const handleCity = (cityName: string) => {
    const prov = PROVINCES.find(p => p.name === form.province);
    const cityData = prov?.cities.find(c => c.name === cityName);
    setForm({ ...form, city: cityName, longitude: cityData?.longitude ?? 120 });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setTouched({ year: true, month: true, day: true });
    if (hasError || !lunarValid) return;
    onFormSave?.({ ...form });
    // 统一走 lib/ziwei/share.ts 的转换：它负责晚子时换日（23:00–23:59 按次日排盘）。
    // 在这里手拼 BirthInfo 会绕过这条规则，使 /chart 与 /heming 对同一份输入排出相差一天的盘。
    onSubmit(formToBirthInfo(form));
  };

  // ─── 样式变量 ────────────────────────────────────────────
  const bg = isDark ? 'rgba(8,16,40,0.85)' : 'rgba(255,255,255,0.92)';
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(200,160,60,0.2)';
  // 暗色模式标签提亮：从 rgba(74,112,144,1) → rgba(180,200,225,0.9)
  const labelClr = isDark ? 'rgba(180,200,225,0.9)' : 'rgba(120,80,10,0.55)';
  const inputBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,252,240,0.8)';
  const inputBorder = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(200,160,60,0.25)';
  // 输入文字提亮：从 #c8d8f0 → #e8eef8
  const inputClr = isDark ? '#e8eef8' : '#2a1a00';
  const focusBorder = isDark ? 'rgba(212,168,67,0.5)' : 'rgba(180,120,20,0.5)';
  const errorClr = isDark ? '#f87171' : '#dc2626';
  const panelBg = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(255,250,235,0.7)';
  const panelBorder = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(200,160,60,0.2)';
  const goldText = isDark ? '#d4a843' : '#7a5008';
  const summaryBg = isDark ? 'rgba(37,99,235,0.12)' : 'rgba(37,99,235,0.07)';
  const summaryBorder = isDark ? 'rgba(37,99,235,0.35)' : 'rgba(37,99,235,0.25)';
  const summaryClr = isDark ? 'rgba(147,197,253,0.9)' : 'rgba(37,99,235,0.85)';

  const inputStyle = {
    background: inputBg,
    border: `1px solid ${inputBorder}`,
    color: inputClr,
    borderRadius: '14px',
    padding: '10px 14px',
    fontSize: '13px',
    width: '100%',
    outline: 'none',
    transition: 'border-color 0.2s',
  } as React.CSSProperties;

  const errorInputStyle = { ...inputStyle, borderColor: errorClr };

  function FieldError({ msg }: { msg: string }) {
    return (
      <AnimatePresence>
        {msg && (
          <motion.p
            initial={{ opacity: 0, y: -4, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -4, height: 0 }}
            transition={{ duration: 0.18 }}
            style={{ color: errorClr, fontSize: '11px', marginTop: '4px' }}
          >
            ✕ {msg}
          </motion.p>
        )}
      </AnimatePresence>
    );
  }

  const showErr = (field: string) => touched[field] || submitAttempted;

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      style={{ background: bg, border: `1px solid ${border}`, borderRadius: '24px', padding: '28px', backdropFilter: 'blur(20px)' }}
    >
      {/* 标题 */}
      <h3 style={{ color: goldText, fontSize: '12px', letterSpacing: '0.4em', textAlign: 'center', marginBottom: '20px', fontWeight: 500 }}>
        ── 输入生辰八字 ──
      </h3>

      {/* ── 常用命主（localStorage 持久化，点击秒填+秒起盘） ── */}
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        style={{ marginBottom: '16px' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <span style={{ fontSize: '10px', color: labelClr, letterSpacing: '0.1em', whiteSpace: 'nowrap' }}>常用命主</span>
          <div style={{ flex: 1, display: 'flex', gap: '6px', flexWrap: 'wrap', minHeight: '22px', alignItems: 'center' }}>
            {savedPersons.length === 0 ? (
              <span style={{ fontSize: '10px', color: isDark ? 'rgba(165,185,210,0.55)' : 'rgba(140,100,20,0.4)' }}>
                还没有常用命主——填好出生信息后点右侧「＋ 存当前」，下次点一下即可秒起盘
              </span>
            ) : null}
            {savedPersons.map(p => (
              <motion.span
                key={p.id}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                title={`${p.name} · 点击载入并起盘`}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  padding: '4px 10px', borderRadius: '999px', fontSize: '11px',
                  border: `1px solid ${inputBorder}`,
                  background: inputBg, color: inputClr, cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                <span onClick={() => loadPerson(p)}>{p.name}</span>
                <span
                  onClick={(e) => { e.stopPropagation(); removePerson(p.id); }}
                  style={{ fontSize: '9px', color: isDark ? 'rgba(200,150,150,0.8)' : 'rgba(180,80,80,0.7)', lineHeight: 1 }}
                  title="删除"
                >×</span>
              </motion.span>
            ))}
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={saveCurrent}
            disabled={!form.year || !form.month || !form.day}
            style={{
              padding: '4px 10px', borderRadius: '999px', fontSize: '10px',
              border: `1px dashed ${!form.year || !form.month || !form.day ? inputBorder : 'rgba(180,120,20,0.45)'}`,
              background: 'transparent', color: !form.year || !form.month || !form.day ? labelClr : goldText,
              cursor: !form.year || !form.month || !form.day ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap', transition: 'all 0.2s',
            }}
            title="把当前表单存为常用命主（填好出生日期后可用）"
          >
            ＋ 存当前
          </motion.button>
        </div>
        {saveToast && (
          <motion.span
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            style={{ fontSize: '10px', color: goldText, marginTop: '4px', display: 'block' }}
          >
            ✓ {saveToast}
          </motion.span>
        )}
      </motion.div>

      {/* ── 进度条 ── */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '20px' }}>
        {steps.map((done, i) => (
          <motion.div
            key={i}
            animate={{ background: done ? (isDark ? '#d4a843' : '#b07820') : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(200,160,60,0.15)') }}
            transition={{ duration: 0.3 }}
            style={{ flex: 1, height: '2px', borderRadius: '2px' }}
          />
        ))}
      </div>

      {/* ── 姓名 ── */}
      <div style={{ marginBottom: '16px' }}>
        <label style={{ display: 'block', fontSize: '11px', color: labelClr, marginBottom: '6px', letterSpacing: '0.05em' }}>姓名（可选）</label>
        <input
          type="text"
          placeholder="请输入姓名"
          value={form.name}
          onChange={e => setForm({ ...form, name: e.target.value })}
          style={inputStyle}
          onFocus={e => { e.target.style.borderColor = focusBorder; }}
          onBlur={e => { e.target.style.borderColor = inputBorder; }}
        />
      </div>

      {/* ── 出生日期（公历/农历切换） ── */}
      <div style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <label style={{ fontSize: '11px', color: labelClr, letterSpacing: '0.05em' }}>
            出生日期（{form.calendarMode === 'lunar' ? '阴历' : '阳历'}）
          </label>
          <div style={{ display: 'flex', gap: '4px' }}>
            {(['solar', 'lunar'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setForm({ ...form, calendarMode: mode })}
                style={{
                  padding: '3px 10px',
                  fontSize: '10px',
                  borderRadius: '8px',
                  border: `1px solid ${form.calendarMode === mode ? 'rgba(180,120,20,0.5)' : inputBorder}`,
                  background: form.calendarMode === mode ? 'rgba(180,120,20,0.1)' : 'transparent',
                  color: form.calendarMode === mode ? goldText : labelClr,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {mode === 'solar' ? '阳历' : '阴历'}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
          <div>
            <select
              value={form.year}
              onChange={e => { setForm({ ...form, year: e.target.value }); setTouched(t => ({ ...t, year: true })); }}
              style={showErr('year') && errors.year ? errorInputStyle : inputStyle}
              required
            >
              <option value="">年份</option>
              {Array.from({ length: 91 }, (_, i) => 2030 - i).map(yr => (
                <option key={yr} value={String(yr)}>{yr}</option>
              ))}
            </select>
            <FieldError msg={showErr('year') ? errors.year : ''} />
          </div>
          <div>
            <select
              value={form.month}
              onChange={e => { setForm({ ...form, month: e.target.value }); setTouched(t => ({ ...t, month: true })); }}
              style={showErr('month') && errors.month ? errorInputStyle : inputStyle}
              required
            >
              <option value="">月份</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(mo => (
                <option key={mo} value={String(mo)}>{form.calendarMode === 'lunar' ? `${mo} 月` : `${mo} 月`}</option>
              ))}
            </select>
            {form.calendarMode === 'lunar' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.isLeapMonth}
                  onChange={e => setForm({ ...form, isLeapMonth: e.target.checked })}
                  style={{ width: '12px', height: '12px', borderRadius: '3px', cursor: 'pointer' }}
                />
                <span style={{ fontSize: '9px', color: isDark ? 'rgba(165,185,210,0.7)' : 'rgba(140,100,20,0.45)' }}>闰月</span>
              </label>
            )}
            <FieldError msg={showErr('month') ? errors.month : ''} />
          </div>
          <div>
            <select
              value={form.day}
              onChange={e => { setForm({ ...form, day: e.target.value }); setTouched(t => ({ ...t, day: true })); }}
              style={showErr('day') && (errors.day || !lunarValid) ? errorInputStyle : inputStyle}
              required
            >
              <option value="">日期</option>
              {Array.from({ length: form.calendarMode === 'lunar' ? 30 : 31 }, (_, i) => i + 1).map(dy => (
                <option key={dy} value={String(dy)}>{dy} 日</option>
              ))}
            </select>
            <FieldError msg={showErr('day') ? (errors.day || (form.calendarMode === 'lunar' && !lunarValid ? '阴历日期不合法' : '')) : ''} />
          </div>
        </div>
      </div>

      {/* ── 出生地点 ── */}
      <div style={{ marginBottom: '16px' }}>
        <label style={{ display: 'block', fontSize: '11px', color: labelClr, marginBottom: '6px', letterSpacing: '0.05em' }}>出生地点（用于真太阳时校正）</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <select
            value={form.province}
            onChange={e => handleProvince(e.target.value)}
            style={inputStyle}
            onFocus={e => { e.target.style.borderColor = focusBorder; }}
            onBlur={e => { e.target.style.borderColor = inputBorder; }}
          >
            <option value="">省份 / 直辖市</option>
            {PROVINCES.map(p => (
              <option key={p.name} value={p.name}>{p.name}</option>
            ))}
          </select>
          <select
            value={form.city}
            onChange={e => handleCity(e.target.value)}
            disabled={!form.province}
            style={{ ...inputStyle, opacity: form.province ? 1 : 0.45 }}
            onFocus={e => { e.target.style.borderColor = focusBorder; }}
            onBlur={e => { e.target.style.borderColor = inputBorder; }}
          >
            <option value="">{form.province ? '城市' : '先选省份'}</option>
            {cityList.map(c => (
              <option key={c.name} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <AnimatePresence mode="wait">
          {form.province ? (
            <motion.p
              key="location-info"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ fontSize: '10px', color: isDark ? 'rgba(180,210,235,0.85)' : 'rgba(100,70,10,0.5)', marginTop: '5px' }}
            >
              {form.city || '（请选择城市）'} · 经度 {form.longitude.toFixed(1)}°E · 总时差 {offsetMin > 0 ? '+' : ''}{offsetMin} 分钟{solarTime.dateValid ? '（含均时差）' : ''}
            </motion.p>
          ) : (
            <motion.p
              key="location-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ fontSize: '10px', color: isDark ? 'rgba(165,185,210,0.7)' : 'rgba(140,100,20,0.45)', marginTop: '5px' }}
            >
              * 倪海厦批命用真太阳时，建议填写出生地以自动校正时辰
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* ── 出生时间（精确时分 / 十二时辰切换） ── */}
      <div style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <label style={{ fontSize: '11px', color: labelClr, letterSpacing: '0.05em' }}>出生时间（北京时间）</label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer', fontSize: '10px', color: labelClr }}>
            <input
              type="checkbox"
              checked={form.shichenMode}
              onChange={e => setForm({ ...form, shichenMode: e.target.checked })}
              style={{ width: '13px', height: '13px', borderRadius: '4px', cursor: 'pointer' }}
            />
            按十二时辰
          </label>
        </div>
        <div style={{ borderRadius: '14px', padding: '12px', background: panelBg, border: `1px solid ${panelBorder}`, opacity: form.unknownTime ? 0.45 : 1, pointerEvents: form.unknownTime ? 'none' : 'auto', transition: 'opacity 0.2s' }}>
          {form.shichenMode ? (
            /* 十二时辰选择 */
            <div>
              <select
                value={String(form.shichenIndex)}
                onChange={e => setForm({ ...form, shichenIndex: parseInt(e.target.value) })}
                style={inputStyle}
              >
                {SHICHEN.map((sc, i) => (
                  <option key={i} value={String(i)}>
                    {sc.name}（{sc.range}）
                  </option>
                ))}
              </select>
              <div style={{ textAlign: 'center', padding: '6px 0 2px' }}>
                <span style={{ fontSize: '10px', color: isDark ? 'rgba(170,195,220,0.75)' : 'rgba(140,100,20,0.5)' }}>已选时辰 → </span>
                <span style={{ fontSize: '15px', color: goldText, fontWeight: 600, letterSpacing: '0.08em' }}>
                  {SHICHEN[form.shichenIndex].name}
                </span>
                <span style={{ fontSize: '10px', color: isDark ? 'rgba(170,195,220,0.75)' : 'rgba(140,100,20,0.5)', marginLeft: '4px' }}>
                  （{SHICHEN[form.shichenIndex].range}）
                </span>
              </div>
            </div>
          ) : (
            /* 精确时分选择 */
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                <select
                  value={form.clockHour}
                  onChange={e => setForm({ ...form, clockHour: e.target.value })}
                  style={inputStyle}
                >
                  {Array.from({ length: 24 }, (_, i) => i).map(h => (
                    <option key={h} value={String(h)}>{h.toString().padStart(2, '0')} 时</option>
                  ))}
                </select>
                <select
                  value={form.clockMinute}
                  onChange={e => setForm({ ...form, clockMinute: e.target.value })}
                  style={inputStyle}
                >
                  {Array.from({ length: 60 }, (_, i) => i).map(min => (
                    <option key={min} value={String(min)}>{min.toString().padStart(2, '0')} 分</option>
                  ))}
                </select>
              </div>
              {/* 真太阳时结果 */}
              <div style={{ textAlign: 'center', padding: '4px 0' }}>
                {form.calendarMode === 'lunar' ? (
                  <span style={{ fontSize: '10px', color: isDark ? 'rgba(170,195,220,0.75)' : 'rgba(140,100,20,0.5)' }}>
                    阴历输入将自动转为阳历后排盘
                  </span>
                ) : (
                  <>
                    <span style={{ fontSize: '10px', color: isDark ? 'rgba(170,195,220,0.75)' : 'rgba(140,100,20,0.5)' }}>真太阳时 → </span>
                    <span style={{ fontSize: '15px', color: goldText, fontWeight: 600, letterSpacing: '0.08em' }}>
                      {SHICHEN_NAMES[branch]}时
                    </span>
                    {shichenInfo && (
                      <span style={{ fontSize: '10px', color: isDark ? 'rgba(170,195,220,0.75)' : 'rgba(140,100,20,0.5)', marginLeft: '4px' }}>
                        （{shichenInfo.range}）
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '7px', marginTop: '8px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={form.unknownTime}
            onChange={e => setForm({ ...form, unknownTime: e.target.checked })}
            style={{ width: '14px', height: '14px', borderRadius: '4px', cursor: 'pointer' }}
          />
          <span style={{ fontSize: '10px', color: isDark ? 'rgba(165,185,210,0.7)' : 'rgba(140,100,20,0.45)' }}>
            不知道出生时间，以子时（23:00–01:00）起盘
          </span>
        </label>
      </div>

      {/* ── 性别 ── */}
      <div style={{ marginBottom: '20px' }}>
        <label style={{ display: 'block', fontSize: '11px', color: labelClr, marginBottom: '6px', letterSpacing: '0.05em' }}>性别</label>
        <div style={{ display: 'flex', gap: '10px' }}>
          {(['male', 'female'] as const).map(g => {
            const active = form.gender === g;
            const isMale = g === 'male';
            const accent = isMale ? '37,99,235' : '225,29,72';
            return (
              <motion.button
                key={g}
                type="button"
                onClick={() => setForm({ ...form, gender: g })}
                whileTap={{ scale: 0.97 }}
                style={{
                  flex: 1,
                  padding: '11px',
                  borderRadius: '14px',
                  fontSize: '13px',
                  fontWeight: 500,
                  border: `1px solid ${active ? `rgba(${accent},0.6)` : inputBorder}`,
                  background: active ? `rgba(${accent},0.08)` : inputBg,
                  color: active ? `rgba(${accent},0.9)` : (isDark ? 'rgba(190,205,225,0.7)' : 'rgba(100,80,40,0.4)'),
                  transition: 'all 0.2s',
                  cursor: 'pointer',
                }}
              >
                {isMale ? '♂ 男' : '♀ 女'}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* ── 确认信息 Summary Chip ── */}
      <AnimatePresence>
        {showSummary && (
          <motion.div
            initial={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto', marginBottom: 12 }}
            exit={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <div style={{
              background: summaryBg,
              border: `1px solid ${summaryBorder}`,
              borderRadius: '12px',
              padding: '9px 14px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}>
              <span style={{ fontSize: '12px', color: summaryClr }}>✓</span>
              <span style={{ fontSize: '11px', color: summaryClr, letterSpacing: '0.03em', flex: 1 }}>
                {summaryText}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 提交按钮 ── */}
      {!hideSubmit && <motion.button
        type="submit"
        disabled={loading}
        whileHover={loading ? {} : { scale: 1.01 }}
        whileTap={loading ? {} : { scale: 0.98 }}
        style={{
          width: '100%',
          padding: '14px',
          borderRadius: '16px',
          fontSize: '13px',
          fontWeight: 600,
          letterSpacing: '0.15em',
          border: 'none',
          cursor: loading ? 'not-allowed' : 'pointer',
          background: loading
            ? (isDark ? 'rgba(212,168,67,0.15)' : 'rgba(180,120,20,0.15)')
            : (isDark
              ? 'linear-gradient(135deg, rgba(180,130,40,0.9), rgba(240,200,80,0.9))'
              : 'linear-gradient(135deg, #9a6210, #c88020)'),
          color: loading ? (isDark ? 'rgba(212,168,67,0.4)' : 'rgba(120,80,10,0.4)') : (isDark ? '#08080a' : '#fff8e8'),
          boxShadow: loading ? 'none' : (isDark ? '0 4px 20px rgba(212,168,67,0.2)' : '0 4px 16px rgba(140,100,20,0.25)'),
          transition: 'all 0.2s',
        }}
      >
        {loading ? (
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <motion.span
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
              style={{ display: 'inline-block', width: '12px', height: '12px', border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%' }}
            />
            紫微起盘中…
          </span>
        ) : '立即起盘 · 解命运密码'}
      </motion.button>}
    </motion.form>
  );
}
