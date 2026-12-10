/* ============================================================
   TRAVEL.JS — Логика путешествий (Вестмарш)
   Переписано под новую базу travel-data.js (Pars.xlsx + «Вестмарш.pdf»).
   СЛ события = 8 + сложность региона + сложность тира + бонус события.
   Успех/провал в коде не бросается — решение за Мастером.

   Свитки: заклинание автоматически не выбирается — выпадает только
   круг свитка (заговор / 1–6 круг). Конкретное заклинание Мастер и
   игроки подбирают вручную (dnd.su / TTG Club). Модуль spells-data.js
   не используется и для работы путешествий не требуется.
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

// Случайное целое в диапазоне [min, max] включительно
function rollInt(min, max) {
  return min + rollDie(max - min + 1) - 1;
}

/* ============================================================
   ГЕНЕРАЦИЯ СОБЫТИЙ
   generateEvent(..., depth) работает и как основное событие
   (depth = 0), и как под-событие «Двойного эффекта» (depth > 0).
   ============================================================ */

export function generateEvent(tier, regionMod, regionName = null, season = null, depth = 0) {
  if (depth > DATA.CONFIG.MAX_DOUBLE_DEPTH) {
    return { name: 'Слишком глубокая вложенность', difficulty: 0, desc: 'Прекращаем броски' };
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
      desc: event.desc,
      reveal: event.reveal,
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
    desc: event.desc,
    reveal: event.reveal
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
  return { roll: weatherRoll, type: specialName, short: r.text, text: r.text };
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
   (пары тиров: 1-2 / 3-4 / 5-6). Свитки: выпадает только круг,
   заклинание подбирается вручную.
   ============================================================ */

const SCROLL_RANGES_FALLBACK = [
  { name: 'Заговор–2 круг', min: 0, max: 2 },
  { name: '3–4 круг',       min: 3, max: 4 },
  { name: '5–6 круг',       min: 5, max: 6 }
];

function tierPairIndex(tier) {
  return tier <= 2 ? 0 : tier <= 4 ? 1 : 2;
}

/* Под-таблица по ключу из LOOT_TABLE. Часть ключей записана в старом
   стиле («tblTrinkets»), а в SUBTABLES лежат под «TRINKETS» — приводим
   оба варианта к одному виду, чтобы данные не приходилось править. */
function resolveSubtable(key) {
  const tables = DATA.SUBTABLES;
  if (!key) return null;
  if (tables[key]) return tables[key];
  const norm = key.replace(/^tbl/i, '').toUpperCase();
  if (tables[norm]) return tables[norm];
  return null;
}

/* Количество: «Case N» в данных соответствует колонке пары тиров
   1-2 / 3-4 / 5-6. Для безделушек это 1к4 / 1к4+1 / 1к4+2. */
function resolveCountExpr(raw, tier) {
  if (typeof raw !== 'string') return raw;
  const m = raw.match(/^Case\s*(\d+)$/i);
  if (!m) return raw;
  return ['1к4', '1к4+1', '1к4+2'][tierPairIndex(tier)];
}

function generateLoot(tier) {
  const typeRoll = rollDie(12);
  const entry = DATA.LOOT_TABLE.find(l => l.roll === typeRoll) || DATA.LOOT_TABLE[0];
  const cell = entry.tiers.find(t => t.tier === tier) || entry.tiers[entry.tiers.length - 1];
  const items = [];

  const count = rollFromExpression(resolveCountExpr(cell.count, tier)) || 1;

  if (cell.sub === 'SCROLLS') {
    const group = (DATA.SCROLL_GROUPS && DATA.SCROLL_GROUPS[tierPairIndex(tier)]) ||
                  SCROLL_RANGES_FALLBACK[tierPairIndex(tier)];
    const level = rollInt(group.min, group.max);
    items.push({
      name: 'Свиток заклинаний',
      level: level === 0 ? 'Заговор' : `${level} круг`
    });
  } else if (cell.sub === 'COINS1' || cell.sub === 'COINS2') {
    for (let i = 0; i < count; i++) {
      const row = randomFrom(DATA.SUBTABLES[cell.sub]);
      const exprMatch = (row.expr || '').match(/^(\d+[кdD]\d+)/);
      const coinName = (row.expr || '').replace(/^(\d+[кdD]\d+)\s*/, '');
      items.push(`${rollFromExpression(exprMatch ? exprMatch[1] : '1к4')} ${coinName}`.trim());
    }
  } else {
    const pool = resolveSubtable(cell.sub) || [];
    for (let i = 0; i < count; i++) {
      items.push(pool.length ? randomFrom(pool) : `— (таблица «${cell.sub}» не найдена)`);
    }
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

/* Строка «Когда раскрывается»: пустота и прочерк не выводим */
function formatReveal(event) {
  const r = (event.reveal || '').trim();
  if (!r || r === '-') return '';
  return `<div class="travel-row travel-row--meta">Когда раскрывается: ${r}</div>`;
}

/* Убираем ведущий номер («2. », «12. ») из описания события —
   сами названия уже выводятся отдельной строкой */
function cleanDesc(event) {
  if (event.treasure) {
    // Вместо справочной таблицы лута — короткая строка с результатом
    return `Бросок 1к12 дал тип лута «${event.treasure.typeName}». Результат ниже.`;
  }
  return (event.desc || '').replace(/^\s*\d+\.\s*/, '');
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
          <div class="travel-row">${cleanDesc(event)}</div>
          ${formatReveal(event)}
          <div class="travel-meta">Бросаем дважды:</div>`;
    event.events.forEach(e => {
      html += `<div class="travel-sub">${formatEventHTML(e)}</div>`;
    });
    html += `</div></div>`;
    return html;
  }

  const dcBadge = event.difficulty > 0 ? `<span class="travel-dc">СЛ ${event.difficulty}</span>` : '';

  let rows = `<div class="travel-row">${cleanDesc(event)}</div>`;
  rows += formatReveal(event);
  if (event.crBonus !== undefined) {
    rows += `<div class="travel-row travel-row--danger">Бонус к ПО врагов: +${event.crBonus}</div>`;
  }
  if (event.weather) {
    rows += `<div class="travel-row travel-row--warn"><span class="travel-label">Погода:</span> ${event.weather.short}${event.weather.text ? `<br>${event.weather.text}` : ''}</div>`;
  }
  if (event.cataclysm) {
    rows += `<div class="travel-row travel-row--danger"><span class="travel-label">Катаклизм:</span> ${event.cataclysm.name}<br>${event.cataclysm.text}</div>`;
  }
  if (event.trap) {
    rows += `<div class="travel-row travel-row--danger"><span class="travel-label">Ловушка:</span> ${event.trap.name}<br>${event.trap.text}</div>`;
  }
  if (event.vendor) {
    rows += `<div class="travel-row"><span class="travel-label">Торговец:</span> ${event.vendor} — можно купить или продать снаряжение</div>`;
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
