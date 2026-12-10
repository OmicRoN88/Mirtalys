/* ============================================================
   TRAVEL.JS — Логика путешествий (Вестмарш)
   Переписано под новую базу travel-data.js (Pars.xlsx + «Вестмарш.pdf»).
   СЛ события = 8 + сложность региона + сложность тира + бонус события.
   Успех/провал в коде не бросается — решение за Мастером.

   Правки накопительно:
   - свитки: выпадает только круг (Заговор…6 круг); заклинания Мастер
     подбирает вручную (dnd.su / TTG Club). spells-data.js не нужен.
   - в интерфейсе не выводятся: справочные таблицы из desc, строки
     «Когда раскрывается», ведущие номера событий («1.», «2.» и т.д.).
   - чистые описания событий заданы в DESC_OVERRIDES (база не трогаем).
   - исправлен баг безделушек: ключ tblTrinkets нормализуется в TRINKETS,
     количества «Case 1/2/3» превращаются в 1к4 / 1к4+1 / 1к4+2.
   - особая погода: текст больше не дублируется на экране.
   ============================================================ */

import { $, state } from './core.js';
import { getSeason } from './date.js';
import * as DATA from './travel-data.js';

/* ============================================================
   БРОСКИ КУБИКОВ
   ============================================================ */

export function rollDie(sides) {
  return Math.floor(Math.random() * sides) + 1;
}

export function rollDice(count, sides) {
  let total = 0;
  for (let i = 0; i < count; i++) total += rollDie(sides);
  return total;
}

// Понимает выражения вида «2к6», «2d6+3», «1к4+1» (кириллица и латиница)
export function rollFromExpression(expr) {
  if (typeof expr !== 'string') return 0;
  const compact = expr.replace(/\s+/g, '');
  const match = compact.match(/^(\d+)[кdD](\d+)([+-]\d+)?$/);
  if (!match) return 0;
  return rollDice(parseInt(match[1], 10), parseInt(match[2], 10)) +
         (match[3] ? parseInt(match[3], 10) : 0);
}

export function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/* ============================================================
   ЧИСТЫЕ ОПИСАНИЯ СОБЫТИЙ
   В базе desc некоторых событий содержит справочные таблицы
   (они остались в Excel как источник для генерации). Здесь их
   заменяем на короткие человекочитаемые строки — итог генерации
   выводится отдельными блоками ниже.
   ============================================================ */

const DESC_OVERRIDES = {
  1:  'Мастер определяет врагов по калькулятору сложности, ориентируясь на регион и гексагон. Ниже — бонус к ПО врагов.',
  2:  'Небольшое сокровище на пути искателей приключений. Ниже — выпавший тип лута и результат.',
  3:  'В гексагоне начала удивительным образом портиться погода. Ниже — выпавшее изменение погоды.',
  7:  'В гексагоне начинается природный катаклизм. Ниже — выпавший катаклизм.',
  9:  'На пути персонажей — ловушка. Ниже — выпавшая ловушка.',
  10: 'Персонажи могут продать или купить что-то у путешествующего торговца.',
  12: 'Событие выпало дважды: бросаем по таблице ещё два раза. Ниже — два под-события.'
};

// Срезает ведущий номер «N. » у описаний из базы
function stripNumber(text) {
  return typeof text === 'string' ? text.replace(/^\s*\d+\.\s*/, '') : text;
}

/* ============================================================
   ГЕНЕРАЦИЯ СОБЫТИЙ
   generateEvent(..., depth) работает и как основное событие
   (depth = 0), и как под-событие «Двойного эффекта» (depth > 0).
   ============================================================ */

export function generateEvent(tier, regionMod, regionName = null, season = null, depth = 0) {
  if (depth > DATA.CONFIG.MAX_DOUBLE_DEPTH) {
    return { roll: 0, name: 'Слишком глубокая вложенность', difficulty: 0, desc: 'Прекращаем броски' };
  }

  const tierNum = Math.min(DATA.CONFIG.TIER_MAX, Math.max(DATA.CONFIG.TIER_MIN, tier));
  const roll = rollDie(12);
  const event = DATA.EVENTS.find(e => e.roll === roll);
  if (!event) return null;

  const dc = DATA.CONFIG.BASE_DIFFICULTY + tierNum + regionMod + event.dc;

  if (roll === 12) {
    return {
      roll,
      name: event.name,
      difficulty: 0,
      desc: stripNumber(event.desc),
      double: true,
      events: [
        generateEvent(tierNum, regionMod, regionName, season, depth + 1),
        generateEvent(tierNum, regionMod, regionName, season, depth + 1)
      ]
    };
  }

  const result = {
    roll,
    name: event.name,
    difficulty: dc,
    desc: stripNumber(event.desc)
  };

  if (roll === 1 || roll === 11) {
    // Бонус к ПО врагов: по суммарной сложности региона (+ гексагона, если известен)
    result.crBonus = DATA.getCrBonus(regionMod);
  }

  if (roll === 3) {
    result.weather = generateWeather(season);
  }

  if (roll === 7) {
    result.cataclysm = generateCataclysm(regionName, season);
  }

  if (roll === 9) {
    result.trap = randomFrom(DATA.TRAPS);
  }

  if (roll === 10) {
    result.vendor = DATA.VENDORS[rollDie(4) <= 2 ? 0 : 1];
  }

  if (roll === 2) {
    result.treasure = generateLoot(tierNum);
  }

  return result;
}

/* ============================================================
   ГЕНЕРАЦИЯ ПОГОДЫ
   season приходит из текущей даты гильдии (см. getSeason в date.js).
   1-8: сезонное изменение по матрице переходов; 9-12: особая погода (1к6).
   ============================================================ */

function generateWeather(season) {
  const weatherRoll = rollDie(12);

  if (weatherRoll <= 8) {
    const currentSeason = season || 'Весна';
    const transitions = DATA.SEASON_TRANSITIONS[currentSeason] || DATA.SEASON_TRANSITIONS['Весна'];
    const newSeason = randomFrom(transitions);
    const effect = DATA.SEASON_EFFECTS[newSeason];
    return {
      roll: weatherRoll,
      type: 'Сезонное изменение',
      short: `Сезон: ${currentSeason} → ${newSeason} — ${effect.name}`,
      text: effect.text
    };
  }

  const specialName = DATA.WEATHER_TABLE.find(w => w.roll === weatherRoll).name;
  const variants = DATA.SPECIAL_WEATHER[specialName];
  const r = randomFrom(variants);
  // short — только название эффекта, text — его описание (не дублируем текст)
  return { roll: weatherRoll, type: specialName, short: specialName, text: r.text };
}

/* ============================================================
   ГЕНЕРАЦИЯ КАТАКЛИЗМА
   Катаклизмы без привязки проходят всегда; привязанные — только
   при совпадении региона и сезона.
   ============================================================ */

function generateCataclysm(regionName, seasonName) {
  const maxAttempts = 200;
  for (let attempts = 0; attempts < maxAttempts; attempts++) {
    const c = DATA.CATACLYSMS.find(x => x.roll === rollDie(23));
    if (!c) continue;
    if (c.region && c.region !== regionName) continue;
    if (c.season && c.season !== seasonName) continue;
    return c;
  }
  const common = DATA.CATACLYSMS.filter(c => !c.region && !c.season);
  return common.length ? randomFrom(common) : DATA.CATACLYSMS[0];
}

/* ============================================================
   ГЕНЕРАЦИЯ ЛУТА
   Бросок 1к12 = тип лута (LOOT_TABLE); тир задаёт ценность/количество
   (пары тиров: 1-2 / 3-4 / 5-6). Свитки — только круг заклинания.
   ============================================================ */

function tierPairIndex(tier) {
  return tier <= 2 ? 0 : tier <= 4 ? 1 : 2;
}

// Количество может быть записано как «Case 1/2/3» (безделушки) —
// превращаем в честные выражения 1к4 / 1к4+1 / 1к4+2
function rollCount(rawCount) {
  if (typeof rawCount === 'string' && /^Case\s*\d+/i.test(rawCount)) {
    const caseNum = parseInt(rawCount.replace(/\D+/g, ''), 10) || 1;
    const expr = ['1к4', '1к4+1', '1к4+2'][caseNum - 1];
    return rollFromExpression(expr);
  }
  return rollFromExpression(rawCount) || 1;
}

// В данных ключ таблицы безделушек записан как tblTrinkets,
// а в SUBTABLES он лежит под TRINKETS — нормализуем
function resolveSubKey(subKey) {
  if (subKey === 'tblTrinkets') return 'TRINKETS';
  return subKey;
}

function generateLoot(tier) {
  const typeRoll = rollDie(12);
  const entry = DATA.LOOT_TABLE.find(l => l.roll === typeRoll) || DATA.LOOT_TABLE[0];
  const cell = entry.tiers.find(t => t.tier === tier) || entry.tiers[entry.tiers.length - 1];
  const tables = DATA.SUBTABLES;
  const items = [];

  const count = rollCount(cell.count);

  if (cell.sub === 'SCROLLS') {
    const group = DATA.SCROLL_GROUPS[tierPairIndex(tier)];
    const lvl = group.min + rollDie(group.max - group.min + 1) - 1;
    items.push({
      name: 'Свиток заклинаний',
      level: lvl === 0 ? 'Заговор' : `${lvl} круг`
    });
  } else if (cell.sub === 'COINS1' || cell.sub === 'COINS2') {
    const row = randomFrom(tables[cell.sub]);
    const exprMatch = (row.expr || '').match(/^(\d+[кdD]\d+)/);
    const coinName = (row.expr || '').replace(/^(\d+[кdD]\d+)\s*/, '');
    const amount = exprMatch ? rollFromExpression(exprMatch[1]) : 0;
    for (let i = 0; i < count; i++) {
      items.push(`${amount || rollFromExpression('1к4')} ${coinName}`.trim());
    }
  } else {
    const pool = tables[resolveSubKey(cell.sub)] || [];
    for (let i = 0; i < count; i++) items.push(randomFrom(pool));
  }

  return {
    typeRoll,
    typeName: entry.name,
    tier,
    text: cell.text,
    count,
    items
  };
}

/* ============================================================
   ПОДПИСИ ПРЕДМЕТОВ
   ============================================================ */

function itemLabel(it) {
  if (typeof it === 'string') return it;
  if (!it || typeof it !== 'object') return String(it);

  let label = it.name || '';
  if (it.level !== undefined) label += ` (${it.level})`;   // свитки
  if (it.stat) label += ` — ${it.stat}`;                   // снаряжение
  if (it.prop && it.prop !== '—') label += `, ${it.prop}`;
  if (it.price) label += ` [${it.price}]`;
  return label;
}

/* ============================================================
   ИНТЕРФЕЙС (ОТРИСОВКА)
   ============================================================ */

export function renderTravel() {
  const regionSel = $('travel-region');
  const tierSel = $('travel-tier');
  if (!regionSel || !tierSel) return;

  if (regionSel.options.length === 0) {
    DATA.REGIONS.forEach(r => {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.name;
      regionSel.appendChild(opt);
    });
  }
  if (tierSel.options.length === 0) {
    DATA.TIERS.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.difficulty;
      opt.textContent = t.name;
      tierSel.appendChild(opt);
    });
  }
}

function formatEventHTML(event) {
  if (!event) return '';

  if (event.double) {
    let html = `
      <div class="travel-event travel-double">
        <div class="travel-head">
          <span class="travel-name">${event.name}</span>
        </div>
        <div class="travel-body">
          <div class="travel-row">${DESC_OVERRIDES[12] || event.desc}</div>
          <div class="travel-meta">Бросаем дважды:</div>`;
    event.events.forEach(e => {
      html += `<div class="travel-sub">${formatEventHTML(e)}</div>`;
    });
    html += `</div></div>`;
    return html;
  }

  const dcBadge = event.difficulty > 0 ? `<span class="travel-dc">СЛ ${event.difficulty}</span>` : '';
  const desc = DESC_OVERRIDES[event.roll] !== undefined ? DESC_OVERRIDES[event.roll] : event.desc;

  let rows = `<div class="travel-row">${desc || ''}</div>`;

  if (event.crBonus !== undefined) {
    rows += `<div class="travel-row travel-row--danger">Бонус к ПО врагов: +${event.crBonus}</div>`;
  }
  if (event.weather) {
    let weatherHtml = `<span class="travel-label">Погода:</span> ${event.weather.short}`;
    if (event.weather.text && event.weather.text !== event.weather.short) {
      weatherHtml += `<br>${event.weather.text}`;
    }
    rows += `<div class="travel-row travel-row--warn">${weatherHtml}</div>`;
  }
  if (event.cataclysm) {
    rows += `<div class="travel-row travel-row--danger"><span class="travel-label">Катаклизм:</span> ${event.cataclysm.name}<br>${event.cataclysm.text}</div>`;
  }
  if (event.trap) {
    rows += `<div class="travel-row travel-row--danger"><span class="travel-label">Ловушка:</span> ${event.trap.name}<br>${event.trap.text}</div>`;
  }
  if (event.vendor) {
    rows += `<div class="travel-row"><span class="travel-label">Торговец:</span> ${event.vendor}</div>`;
  }

  if (event.treasure) {
    rows += `
      <div class="travel-row travel-row--loot">
        <span class="travel-label">Сокровище (${event.treasure.typeName}, Тир ${event.treasure.tier}):</span>
        ${event.treasure.text}
        <div class="travel-loot-list">`;
    event.treasure.items.forEach(it => {
      rows += `<div class="travel-loot-item">• ${itemLabel(it)}</div>`;
    });
    rows += `</div></div>`;
  }

  return `
    <div class="travel-event">
      <div class="travel-head">
        <span class="travel-name">${event.name}</span>${dcBadge}
      </div>
      <div class="travel-body">${rows}</div>
    </div>`;
}

export function triggerTravelEvent() {
  const regionSel = $('travel-region');
  const tierSel = $('travel-tier');
  const resultEl = $('travel-result');
  if (!regionSel || !tierSel || !resultEl) return;

  const regionId = regionSel.value;
  const region = DATA.REGIONS.find(r => r.id === regionId) || DATA.REGIONS[0];
  const tier = parseInt(tierSel.value, 10) || 1;
  const season = getSeason(state.date.month);

  const event = generateEvent(tier, region.difficulty, region.name, season);

  const meta = `<div class="travel-meta-top">Регион: <b>${region.name}</b> · Сезон: <b>${season}</b> · Тир: <b>${tier}</b></div>`;
  resultEl.style.display = 'block';
  resultEl.innerHTML = meta + formatEventHTML(event);
}

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================================ */

export function initTravelHandlers() {
  const btn = $('btn-trigger-travel');
  if (btn) btn.addEventListener('click', triggerTravelEvent);
}
