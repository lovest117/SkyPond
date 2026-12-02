// 此刻此地：把「现在」换算成池塘的四时——季节按四立节气、昼夜按当地日出日落、月相按天文月龄。
// 纯函数，不碰 DOM，不联网；时间一律以「城市当地时刻」表达（调用方先把 UTC 平移到该城市的偏移）。
(function (root) {
  'use strict';

  // 四立节气近似日：立春 2/4、立夏 5/5、立秋 8/7、立冬 11/7。
  const SEASON_STARTS = [[2, 4, 'spring'], [5, 5, 'summer'], [8, 7, 'autumn'], [11, 7, 'winter']];
  const SEASON_NAMES = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  // 二十四节气：按常用日期近似排列，只用于当天文案与轻微色调，不参与切季。
  // 文案取四字以内，和页面「一天一句、十字以内」的节奏一致。
  const SOLAR_TERMS = [
    { m: 1, d: 5, name: '小寒', copy: '围炉听雪' },
    { m: 1, d: 20, name: '大寒', copy: '岁暮藏暖' },
    { m: 2, d: 4, name: '立春', copy: '一池新意' },
    { m: 2, d: 19, name: '雨水', copy: '听雨知春' },
    { m: 3, d: 5, name: '惊蛰', copy: '万物初醒' },
    { m: 3, d: 20, name: '春分', copy: '昼夜平分' },
    { m: 4, d: 5, name: '清明', copy: '一池清朗' },
    { m: 4, d: 20, name: '谷雨', copy: '雨生百谷' },
    { m: 5, d: 5, name: '立夏', copy: '新荷初展' },
    { m: 5, d: 21, name: '小满', copy: '小得盈满' },
    { m: 6, d: 5, name: '芒种', copy: '忙里偷闲' },
    { m: 6, d: 21, name: '夏至', copy: '日长无事' },
    { m: 7, d: 7, name: '小暑', copy: '荷风送凉' },
    { m: 7, d: 23, name: '大暑', copy: '蝉鸣深处' },
    { m: 8, d: 7, name: '立秋', copy: '一叶知秋' },
    { m: 8, d: 23, name: '处暑', copy: '暑气渐收' },
    { m: 9, d: 7, name: '白露', copy: '露白风清' },
    { m: 9, d: 23, name: '秋分', copy: '秋水长天' },
    { m: 10, d: 8, name: '寒露', copy: '露重添衣' },
    { m: 10, d: 23, name: '霜降', copy: '霜染残荷' },
    { m: 11, d: 7, name: '立冬', copy: '水始成冰' },
    { m: 11, d: 22, name: '小雪', copy: '雪落无声' },
    { m: 12, d: 7, name: '大雪', copy: '天地素净' },
    { m: 12, d: 21, name: '冬至', copy: '一阳来复' }
  ];
  // 每日寄语：按日期挑一句，白天点一次换一句，次日回到日期原句。
  const DAILY_QUOTES = [
    '心闲池自静', '看云即看心', '一池容万物', '鱼行水自宽',
    '静处有清欢', '无事小神仙', '半亩纳清风', '坐看云起时',
    '听雨即听心', '水面见天光', '慢一点也好', '今日且观鱼'
  ];
  const SYNODIC_DAYS = 29.530588853;
  const NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14);
  const NOON_DAY_SUNRISE = 360, NOON_DAY_SUNSET = 1080;

  function pad(n) { return String(n).padStart(2, '0'); }

  // local：一个 UTC 字段已被平移到城市当地的 Date。
  function seasonOf(local) {
    const month = local.getUTCMonth() + 1, day = local.getUTCDate();
    let season = 'winter';
    for (const [m, d, id] of SEASON_STARTS) if (month > m || (month === m && day >= d)) season = id;
    return season;
  }

  // 气候带：按纬度划分。北回归线以南是热带（海口 12 月也有 20°C，不该有苦寒冬景）；
  // 长江流域一带是亚热带；华北西北属温带；漠河一线属寒温带。南半球取绝对值共用同一套纬度带。
  function climateZoneOf(latitude) {
    const lat = Math.abs(Number(latitude));
    if (!Number.isFinite(lat)) return 'temperate';
    if (lat <= 23.5) return 'tropical';
    if (lat <= 34) return 'subtropical';
    if (lat <= 48) return 'temperate';
    return 'frigid';
  }

  // 季节判定：南半球月份平移六个月翻转季节；热带全年盛夏（忠于事实，不出冬景）；
  // 寒温带冬季拉长为寒露（10/8）到惊蛰前（3/5）；其余按四立节气。
  function seasonFor(local, latitude) {
    const zone = climateZoneOf(latitude);
    let month = local.getUTCMonth() + 1;
    const day = local.getUTCDate();
    if (Number(latitude) < 0) { month += 6; if (month > 12) month -= 12; }
    if (zone === 'tropical') return 'summer';
    if (zone === 'frigid') {
      const md = month * 100 + day;
      if (md >= 1008 || md < 305) return 'winter';
    }
    let season = 'winter';
    for (const [m, d, id] of SEASON_STARTS) if (month > m || (month === m && day >= d)) season = id;
    return season;
  }

  // 节气显示三态：节气日当天展示完整卡（term）；前一天给出预告（eve）；其余日期隐藏（none）。
  function termDisplay(local) {
    const term = termAt(local), next = nextTermAt(local);
    const mode = term.today ? 'term' : next.daysAway === 1 ? 'eve' : 'none';
    return { mode, term, next };
  }

  function minutesOf(local) { return local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60; }

  function clockOf(local) { return `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`; }

  function dateOf(local) { return `${local.getUTCMonth() + 1}月${local.getUTCDate()}日`; }

  function dateKey(local) {
    return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`;
  }

  // 当前节气取「最近一个已经到来的节气」；1 月 1–4 日仍算上一年的冬至。
  function termAt(local) {
    const month = local.getUTCMonth() + 1, day = local.getUTCDate(), md = month * 100 + day;
    let index = SOLAR_TERMS.length - 1;
    for (let i = 0; i < SOLAR_TERMS.length; i += 1) {
      const t = SOLAR_TERMS[i];
      if (t.m * 100 + t.d <= md) index = i;
      else break;
    }
    const term = SOLAR_TERMS[index];
    return { ...term, index, today: term.m === month && term.d === day };
  }

  function nextTermAt(local) {
    const current = termAt(local);
    const month = local.getUTCMonth() + 1, day = local.getUTCDate();
    const next = SOLAR_TERMS[(current.index + 1) % SOLAR_TERMS.length];
    let year = local.getUTCFullYear();
    let target = Date.UTC(year, next.m - 1, next.d);
    const today = Date.UTC(year, month - 1, day);
    if (target <= today) {
      year += 1;
      target = Date.UTC(year, next.m - 1, next.d);
    }
    return { ...next, year, daysAway: Math.round((target - today) / 86400000) };
  }

  function dayHash(key) {
    let hash = 2166136261;
    for (const ch of String(key)) {
      hash ^= ch.codePointAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  // offset 只由「点击换一句」在当天临时累加；换天时调用方把 offset 归零。
  function dailyQuoteAt(local, offset = 0) {
    const key = dateKey(local);
    const step = Number.isFinite(Number(offset)) ? Math.trunc(Number(offset)) : 0;
    const index = (dayHash(key) + step) % DAILY_QUOTES.length;
    return { key, text: DAILY_QUOTES[(index + DAILY_QUOTES.length) % DAILY_QUOTES.length] };
  }

  // Open-Meteo 的 daily.sunrise/sunset：["2026-11-08T07:12"]（城市当地时间）。
  function clockMinutes(text) {
    const m = /T(\d{2}):(\d{2})/.exec(String(text || ''));
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function sunMinutes(daily) {
    if (!daily) return null;
    const pick = v => (Array.isArray(v) ? v[0] : v);
    const sunrise = clockMinutes(pick(daily.sunrise)), sunset = clockMinutes(pick(daily.sunset));
    return Number.isFinite(sunrise) && Number.isFinite(sunset) ? { sunrise, sunset } : null;
  }

  // 昼：晨曦 = 日出后 90 分钟；晌午 = 直到正午后 60 分钟；斜阳 = 直到日落前 60 分钟；暮色 = 到日落 +20 分钟。
  // 夜间 = 日落 +20 分钟 之后到次日日出前 20 分钟。缺日出日落（极昼极夜、离线）时退回 6:00 / 18:00。
  function phaseOf(minutes, sunrise, sunset) {
    let rise = Number.isFinite(sunrise) ? sunrise : NOON_DAY_SUNRISE;
    let set = Number.isFinite(sunset) ? sunset : NOON_DAY_SUNSET;
    if (!(set > rise)) { rise = NOON_DAY_SUNRISE; set = NOON_DAY_SUNSET; }
    if (minutes < rise - 20 || minutes >= set + 20) return { night: true, phase: null };
    const dawnEnd = Math.min(rise + 90, set - 40);
    const noonEnd = Math.max(dawnEnd + 1, Math.min((rise + set) / 2 + 60, set - 30));
    const duskStart = Math.max(noonEnd + 1, set - 60);
    if (minutes < dawnEnd) return { night: false, phase: 'dawn' };
    if (minutes < noonEnd) return { night: false, phase: 'noon' };
    if (minutes < duskStart) return { night: false, phase: 'slant' };
    return { night: false, phase: 'dusk' };
  }

  // 天文月龄四档：只会给 新月 / 弦月（上下弦合并）/ 满月，「星夜」属于手动彩蛋，自动档不产出。
  function moonPhaseOf(ms) {
    const days = (Number.isFinite(ms) ? ms : Date.now()) - NEW_MOON_REF;
    const age = ((days / 86400000) % SYNODIC_DAYS + SYNODIC_DAYS) % SYNODIC_DAYS;
    if (age < 3.7 || age > 25.8) return 'new';
    if (age < 11.1 || age > 18.4) return 'quarter';
    return 'full';
  }

  root.PondNow = { seasonOf, seasonFor, climateZoneOf, termDisplay, minutesOf, clockOf, dateOf, dateKey, sunMinutes, phaseOf, moonPhaseOf, termAt, nextTermAt, dailyQuoteAt, SOLAR_TERMS, DAILY_QUOTES, SEASON_NAMES, SEASON_STARTS, SYNODIC_DAYS };
})(typeof window !== 'undefined' ? window : globalThis);
