import { Solar, LunarMonth } from 'lunar-javascript';
import type { ZiweiChart } from './types';
import { SCHOOL_AX } from './school-tables.generated';
import { getYearBranchIndex, getEffectiveLiuYueMonth } from './sihua';
import { CHILDHOOD_DAXIAN_INDEX, getChildhoodDaXianPalace, getChildhoodYears, getDaXianYears, getDaXianIndexForYear, isChildhoodYear, type YunxianView } from './yunxian-context';

// 负月份表示闰月，与历法库一致。运限年份可以超过出生表单的 2050 上限。
export interface Selection { view: YunxianView; year: number; month: number; day: number; hour: number }
export function months(year: number) {
  return Array.from({length:12}, (_,i) => i+1).flatMap(m => LunarMonth.fromYm(year,-m) ? [m,-m] : [m]);
}
export function days(year: number, month: number) {
  return LunarMonth.fromYm(year,month)?.getDayCount() ?? 0;
}
export function normalize(s: Selection): Selection {
  const month = s.month < 0 && !days(s.year,s.month) ? -s.month : s.month;
  return {...s, month, day: Math.min(s.day, days(s.year,month))};
}
export function period(c: ZiweiChart, year: number) {
  return isChildhoodYear(c,year) ? CHILDHOOD_DAXIAN_INDEX : getDaXianIndexForYear(c,year);
}
export function years(c: ZiweiChart, index: number) {
  return index === CHILDHOOD_DAXIAN_INDEX ? getChildhoodYears(c) : getDaXianYears(c,index);
}
export function initial(c: ZiweiChart, now = new Date()): Selection {
  const lunar = Solar.fromYmd(now.getFullYear(),now.getMonth()+1,now.getDate()).getLunar();
  const birth = c.lunarInfo.lunarYear;
  const last = birth + c.daXians[c.daXians.length-1].endAge - 1;
  const year = Math.max(birth,Math.min(last,lunar.getYear()));
  return normalize({view:'mingpan',year,month:lunar.getMonth(),day:lunar.getDay(),hour:Math.floor((now.getHours()+1)/2)%12});
}
const wrap = (n:number) => ((n%12)+12)%12;
export function position(c: ZiweiChart, s: Selection): number | null {
  if (s.view === 'mingpan') return null;
  if (s.view === 'daxian') {
    const i = period(c,s.year);
    return i === CHILDHOOD_DAXIAN_INDEX ? getChildhoodDaXianPalace(c,s.year)?.branch ?? null : c.daXians[i]?.palaceBranch ?? null;
  }
  if (s.view === 'xiaoxian') {
    const start = SCHOOL_AX.XIAOXIAN[c.lunarInfo.yearBranch+1]-1;
    return wrap(start+(s.year-c.lunarInfo.lunarYear)*(c.birthInfo.gender==='male'?1:-1));
  }
  const year = getYearBranchIndex(s.year);
  if (s.view === 'liunian') return year;
  // 出生月份已应用命盘的闰月策略，只对所选日期修正一次。
  const m = getEffectiveLiuYueMonth(Math.abs(s.month),{isLeapMonth:s.month<0,liuriDay:s.day});
  const month = wrap(year-c.lunarInfo.lunarMonth+c.birthInfo.hour+m);
  if (s.view === 'liuyue') return month;
  return wrap(month+s.day-1+(s.view==='liushi'?s.hour:0));
}
