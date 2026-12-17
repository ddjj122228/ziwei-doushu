'use client';
import { motion } from 'framer-motion';
import type { Palace, Star } from '@/lib/ziwei/types';
import { STEMS, BRANCHES } from '@/lib/ziwei/constants';
import clsx from 'clsx';

interface ShierShenDisplay {
  boshi: string;
  jiangQian: string;
  suiQian: string;
}

interface PalaceCellProps {
  palace: Palace;
  shierShen?: ShierShenDisplay;
  onClick?: () => void;
  onStarClick?: (star: Star) => void;
  isSelected?: boolean;
  isSanFang?: boolean;
  isYunxianActive?: boolean;
  delay?: number;
}

// 主星配色（参考文墨天机：各星曜固定色，一眼区分星系）
const MAJOR_STAR_COLORS: Record<string, string> = {
  '紫微': '#B03A5B', // 帝王星 · 紫红
  '天机': '#2E8B74', // 智多星 · 青绿
  '太阳': '#D64545', // 贵气星 · 朱红
  '武曲': '#B8860B', // 财星 · 金黄
  '天府': '#3D5A80', // 库星 · 藏蓝
  '太阴': '#5B7FA6', // 月亮星 · 月蓝
  '贪狼': '#C2557D', // 桃花星 · 桃红
  '巨门': '#3F6B8C', // 口舌星 · 玄青
  '天相': '#4E8D6E', // 印星 · 玉绿
  '天梁': '#8C6A2F', // 荫星 · 褐金
  '七杀': '#A63D40', // 将星 · 暗红
  '破军': '#6B4E8C', // 耗星 · 黛紫
};

export default function PalaceCell({
  palace, onClick, onStarClick, isSelected, isSanFang, isYunxianActive, delay = 0, shierShen,
}: PalaceCellProps) {
  const { branch, stem, name, stars, daXianAge, isCurrentDaXian, isMingGong, isShenGong } = palace;
  const ganzhi = `${STEMS[stem]}${BRANCHES[branch]}`;

  const majorStars = stars.filter(s => s.type === 'major');
  const luckyStars = stars.filter(s => s.type === 'lucky');
  const shaStars = stars.filter(s => s.type === 'sha');
  const minorStars = stars.filter(s => s.type === 'minor');

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, delay, ease: 'easeOut' }}
      onClick={onClick}
      className="relative flex flex-col p-1.5 cursor-pointer transition-all duration-200 h-full"
      style={{
        minHeight: '90px',
        background: isCurrentDaXian
          ? 'rgba(147,51,234,0.08)'
          : isSelected
          ? 'rgba(37,99,235,0.18)'
          : isYunxianActive
          ? 'rgba(99,102,241,0.12)'
          : isSanFang
          ? 'rgba(37,99,235,0.09)'
          : isMingGong
          ? 'rgba(212,168,67,0.04)'
          : 'var(--t-bg)',
        boxShadow: isCurrentDaXian
          ? 'inset 3px 0 0 rgba(147,51,234,0.5)'
          : isSelected
          ? 'inset 0 0 0 1.5px rgba(37,99,235,0.7)'
          : isYunxianActive
          ? 'inset 0 0 0 1.5px rgba(99,102,241,0.6)'
          : isSanFang
          ? 'inset 0 0 0 1px rgba(37,99,235,0.4)'
          : 'none',
      }}
    >
      {/* 大限年龄 */}
      {daXianAge && (
        <div className={clsx(
          'absolute top-1 right-1 text-[9px] font-mono tabular-nums',
          isCurrentDaXian ? 'text-purple-600' : ''
        )}
          style={!isCurrentDaXian ? { color: 'var(--t-faint)', opacity: 0.75 } : undefined}
        >
          {daXianAge[0]}–{daXianAge[1]}
        </div>
      )}

      {/* 宫名行 */}
      <div className="flex items-center gap-1 mb-0.5 pr-8">
        <span className={clsx('text-[11px] font-medium tracking-wide',
          isMingGong ? 'text-amber-600' : isShenGong ? 'text-sky-600' : ''
        )}
          style={!isMingGong && !isShenGong ? { color: 'var(--t-faint)' } : undefined}
        >
          {name}
        </span>
        {isMingGong && (
          <span className="text-[7px] text-amber-500/80 border border-amber-500/30 px-0.5 rounded leading-tight">命</span>
        )}
        {isShenGong && (
          <span className="text-[7px] text-sky-500/80 border border-sky-500/30 px-0.5 rounded leading-tight">身</span>
        )}
      </div>

      {/* 干支 */}
      <div className="text-[10px] font-mono mb-1" style={{ color: 'var(--t-faint)', opacity: 0.85 }}>{ganzhi}</div>

      {/* 主星 */}
      <div className="flex flex-col gap-0.5 flex-1">
        {majorStars.length === 0 && (
          <span className="text-[11px] italic" style={{ color: 'var(--t-faint)', opacity: 0.7 }}>空宫</span>
        )}
        {majorStars.map((star) => {
          return (
            <div
              key={star.name}
              className="flex items-center"
              onClick={e => { e.stopPropagation(); onStarClick?.(star); }}
            >
              <span
                className={clsx(
                  'text-[14px] leading-tight font-bold tracking-tight',
                  star.brightness === 'dim' ? 'opacity-65' : '',
                )}
                style={{ color: MAJOR_STAR_COLORS[star.name] ?? 'var(--t-text)' }}
              >
                {star.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* 吉星 */}
      {luckyStars.length > 0 && (
        <div className="flex flex-wrap gap-x-1 mt-0.5">
          {luckyStars.map(s => (
            <span key={s.name} className="inline-flex items-center text-[10px] text-sky-600/80 leading-tight">
              {s.name}
            </span>
          ))}
        </div>
      )}

      {/* 煞星 */}
      {shaStars.length > 0 && (
        <div className="flex flex-wrap gap-x-1">
          {shaStars.map(s => (
            <span key={s.name} className="text-[10px] text-red-600/70 leading-tight">
              {s.name}
            </span>
          ))}
        </div>
      )}

      {/* 杂曜 */}
      {minorStars.length > 0 && (
        <div className="flex flex-wrap gap-x-1">
          {minorStars.map(s => (
            <span key={s.name} className="text-[10px] leading-tight" style={{ color: 'var(--t-faint)', opacity: 0.85 }}>
              {s.name}{s.brightnessRaw ? `[${s.brightnessRaw}]` : ''}
            </span>
          ))}
        </div>
      )}

      {/* 宫底左下角竖排：博士、将前、岁前；三组数据均由 ChartBoard 按当前视图计算。 */}
      {shierShen && (
        <div
          className="flex flex-col items-start mt-1 pt-0.5 text-[8px] leading-tight"
          style={{ borderTop: '1px dashed var(--t-border)', color: 'var(--t-faint)' }}
        >
          <span data-shier-shen="boshi" className="text-violet-500/70">{shierShen.boshi}</span>
          <span data-shier-shen="jiangQian">{shierShen.jiangQian}</span>
          <span data-shier-shen="suiQian">{shierShen.suiQian}</span>
        </div>
      )}

    </motion.div>
  );
}
