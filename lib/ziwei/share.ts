import type { BirthFormState } from '@/components/BirthForm';
import type { BirthInfo } from './types';
import { calculateTrueSolarTime, resolveZiweiDayOffset, shiftGregorianDate } from './true-solar-time';
import { Lunar, Solar } from 'lunar-javascript';

function isValidLongitude(longitude: number): boolean {
  return longitude >= -180 && longitude <= 180;
}

/**
 * 校验农历日期合法性。
 * 注意：lunar-javascript 的 Lunar.fromYmd 对不存在的闰月会静默接受
 * （如 2023 年没有闰二月，fromYmd(2023,-2,15) 会按二月处理），
 * 所以必须做公历往返校验：农历→公历→农历，月份/日期不一致即非法。
 */
export function validateLunarDate(year: number, month: number, isLeap: boolean, day: number): boolean {
  try {
    const lm = isLeap ? -month : month;
    const lunar = Lunar.fromYmd(year, lm, day);
    const solar = lunar.getSolar();
    const back = Solar.fromYmd(solar.getYear(), solar.getMonth(), solar.getDay()).getLunar();
    return back.getMonth() === lm && back.getDay() === day && back.getYear() === year;
  } catch {
    return false;
  }
}

/** 农历 → 公历（lunar-javascript），失败返回 null */
export function lunarToSolar(year: number, month: number, isLeap: boolean, day: number): { year: number; month: number; day: number } | null {
  try {
    const lm = isLeap ? -month : month;
    const solar = Lunar.fromYmd(year, lm, day).getSolar();
    return { year: solar.getYear(), month: solar.getMonth(), day: solar.getDay() };
  } catch {
    return null;
  }
}

/** 表单预览和提交共用：北京时间 + 经度修正 + 出生日期对应的均时差。 */
export function formToTrueSolarTime(form: Pick<BirthFormState, 'year' | 'month' | 'day' | 'clockHour' | 'clockMinute' | 'province' | 'longitude'>) {
  return calculateTrueSolarTime({
    year: parseInt(form.year) || 0,
    month: parseInt(form.month) || 0,
    day: parseInt(form.day) || 0,
    clockHour: parseInt(form.clockHour) || 0,
    clockMinute: parseInt(form.clockMinute) || 0,
    longitude: form.province ? form.longitude : undefined,
  });
}

/** BirthFormState → BirthInfo
 *
 * 子时规则（倪海厦体系/三合派标准，以下均按真太阳时）：
 * · 23:00-23:59 = 晚子时，**按次日**排盘（日期 +1）
 * · 00:00-00:59 = 早子时，按本日排盘
 * 这与「时辰支同为子(0)」并不冲突——子时分早晚两段，需要在日期上区分。
 *
 * 农历输入：先转公历再排盘（紫微斗数排盘内核按公历日期运算）。
 * 十二时辰模式：时辰支直接作为 hour，不做真太阳时校正（用户选的是时辰不是钟点）。
 */
export function formToBirthInfo(form: BirthFormState): BirthInfo {
  let y = parseInt(form.year) || 0;
  let m = parseInt(form.month) || 0;
  let d = parseInt(form.day) || 0;
  let hour = 0;

  // 农历输入 → 公历
  if (form.calendarMode === 'lunar') {
    const solar = lunarToSolar(y, m, form.isLeapMonth, d);
    if (solar) {
      y = solar.year;
      m = solar.month;
      d = solar.day;
    }
  }

  // 十二时辰模式：时辰支直接作为 hour（子时按早子时不换日）
  if (form.shichenMode && !form.unknownTime) {
    hour = form.shichenIndex;
  } else if (!form.unknownTime) {
    // 精确时分模式：走真太阳时换算 + 晚子时换日
    const solar = formToTrueSolarTime(form);
    hour = solar.branch;
    const dayOffset = resolveZiweiDayOffset(solar);
    if (dayOffset !== 0 && solar.dateValid) {
      ({ year: y, month: m, day: d } = shiftGregorianDate({ year: y, month: m, day: d }, dayOffset));
    }
  }

  return {
    year: y, month: m, day: d,
    hour,
    gender: form.gender,
    name: form.name || undefined,
    province: form.province || undefined,
    city: form.city || undefined,
    longitude: form.province ? form.longitude : undefined,
  };
}

/** BirthFormState → URLSearchParams（用于分享链接） */
export function formToSearchParams(form: BirthFormState): URLSearchParams {
  const p = new URLSearchParams();
  if (form.name) p.set('n', form.name);
  p.set('y', form.year);
  p.set('m', form.month);
  p.set('d', form.day);
  if (form.calendarMode === 'lunar') p.set('cal', 'lunar');
  if (form.isLeapMonth) p.set('leap', '1');
  if (form.unknownTime) {
    p.set('u', '1');
  } else if (form.shichenMode) {
    p.set('sc', String(form.shichenIndex));
  } else {
    p.set('h', form.clockHour);
    p.set('mi', form.clockMinute);
  }
  if (form.province) p.set('p', form.province);
  if (form.city) p.set('c', form.city);
  if (form.longitude !== 120 && isValidLongitude(form.longitude)) p.set('lo', String(form.longitude));
  p.set('g', form.gender === 'male' ? 'm' : 'f');
  return p;
}

/** URLSearchParams → Partial<BirthFormState>，不完整时返回 null */
export function searchParamsToForm(params: URLSearchParams): Partial<BirthFormState> | null {
  const year = params.get('y');
  const month = params.get('m');
  const day = params.get('d');
  if (!year || !month || !day) return null;
  const rawLongitude = params.get('lo')?.trim();
  const longitude = rawLongitude ? Number(rawLongitude) : 120;
  const shichenMode = params.get('sc') !== null;
  return {
    name: params.get('n') || '',
    year,
    month,
    day,
    calendarMode: params.get('cal') === 'lunar' ? 'lunar' : 'solar',
    isLeapMonth: params.get('leap') === '1',
    unknownTime: params.get('u') === '1',
    shichenMode,
    shichenIndex: shichenMode ? Math.max(0, Math.min(11, parseInt(params.get('sc') || '0') || 0)) : 0,
    clockHour: params.get('h') || '8',
    clockMinute: params.get('mi') || '0',
    province: params.get('p') || '',
    city: params.get('c') || '',
    longitude: isValidLongitude(longitude) ? longitude : 120,
    gender: params.get('g') === 'f' ? 'female' : 'male',
  };
}
