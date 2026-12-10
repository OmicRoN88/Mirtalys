/* ============================================================
   TRAVEL.JS — Логика путешествий (Вестмарш)
   СЛ события = 8 + сложность региона + сложность тира + бонус события.
   Успех/провал в коде не бросается — решение за Мастером.

   Правки сборки (накопленный пакет):
   - свитки не зависят от spells-data.js: выпадает только круг,
     заклинание Мастер и игроки подбирают вручную;
   - описания событий чистые: без номера, без повтора названия
     (заданы явно в CLEAN_DESCS — без авторегулярок);
   - справочные таблицы (лут, погода, катаклизмы, бонус ПО)
     в интерфейс не выводятся — только сгенерированный результат;
   - строка «Когда раскрывается» не выводится;
   - событие «Враги этой местности»: только «Бонус к ПО врагов: +N»;
   - безделушки: ключ tblTrinkets нормализуется в TRINKETS,
     количество Case 1/2/3 -> 1к4 / 1к4+1 / 1к4+2 по парам тиров;
   - монеты с множителем «х 100» корректно считаются;
   - особые погоды не дублируют свой текст;
   - предметы: сначала 1к4 на категорию (доспехи/оружие/снаряжение/
     инструменты), затем количество по тиру (1/2/3) — по Excel «кол-во»;
   - торговец: чистое описание + строка с выпавшим торговцем.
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
  return Array.isArray(arr) && arr.length
    ? arr[Math.floor(Math.random() * arr.length)]
    : undefined;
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
    desc: event.desc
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

  const special = DATA.WEATHER_TABLE.find(w => w.roll === weatherRoll);
  const variants = DATA.SPECIAL_WEATHER[special.name];
  const variant = randomFrom(variants);
  // short — название, text — описание (выводится один раз, без дублей)
  return { roll: weatherRoll, type: special.name, short: special.name, text: variant ? variant.text : '' };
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
   (пары тиров: 1-2 / 3-4 / 5-6). Свитки — только круг, без spells-data.js.
   Количества и таблицы берутся из LOOT_TABLE (Excel «кол-во»):
   - камни: 1 шт. из таблицы по цене (10/50/100 зм);
   - произведения: 1 х ART1 / 3 х ART1 / 1 х ART2;
   - маг. предметы: 1 обычный / 1 необычный / 1 редкий;
   - монеты: 1 х COINS1 / 3 х COINS1 / 1 х COINS2;
   - предметы: 1к4 категория (доспехи/оружие/снаряжение/инструменты),
     затем 1/2/3 предмета из выпавшей категории;
   - безделушки: 1к4 / 1к4+1 / 1к4+2.
   ============================================================ */

function tierPairIndex(tier) {
  return tier <= 2 ? 0 : tier <= 4 ? 1 : 2;
}

// Ключи таблиц нормализуем: в данных встречаются и «tblTrinkets», и «TRINKETS»
function normalizeSubKey(sub) {
  if (!sub) return '';
  const key = String(sub);
  if (DATA.SUBTABLES[key]) return key;
  // «tblTrinkets» -> «TRINKETS»: срезаем префикс и ищем без учёта регистра
  const stripped = key.replace(/^tbl/i, '');
  const found = Object.keys(DATA.SUBTABLES).find(k => k.toLowerCase() === stripped.toLowerCase());
  return found || key;
}

// Количества безделушек из Excel («Case 1/2/3») -> выражения по парам тиров
function trinketCountExpr(tier) {
  return ['1к4', '1к4+1', '1к4+2'][tierPairIndex(tier)];
}

// Количество из данных: кубик («2к6»), число («3») или запасная 1
function parseCount(raw) {
  const byDice = rollFromExpression(String(raw || ''));
  if (byDice) return byDice;
  const asInt = parseInt(String(raw), 10);
  return Number.isInteger(asInt) && asInt > 0 ? asInt : 1;
}

// «4к6 х 100 меди» -> «1400 меди», «3к6 золота» -> «12 золота»
function rollCoinRow(rows) {
  const row = randomFrom(rows);
  if (!row) return 'Монеты (строка таблицы не найдена)';
  const expr = typeof row === 'string' ? row : (row.expr || row.text || '');
  const match = String(expr).match(/(\d+\s*[кdD]\s*\d+)\s*(.*)$/);
  if (!match) return String(expr);
  let amount = rollFromExpression(match[1]);
  let suffix = match[2].trim();
  const mult = suffix.match(/^[хxX×]\s*(\d+)/);
  if (mult) {
    amount *= parseInt(mult[1], 10);
    suffix = suffix.slice(mult[0].length).trim();
  }
  return `${amount} ${suffix}`.trim();
}

export function generateLoot(tier) {
  const typeRoll = rollDie(12);
  const entry = DATA.LOOT_TABLE.find(l => l.roll === typeRoll) || DATA.LOOT_TABLE[0];
  const cell = entry.tiers.find(t => t.tier === tier) || entry.tiers[entry.tiers.length - 1];
  const key = normalizeSubKey(cell.sub);
  const tables = DATA.SUBTABLES;
  const items = [];
  let count = 1;

  if (key === 'SCROLLS') {
    const group = DATA.SCROLL_GROUPS[tierPairIndex(tier)];
    const lvl = rollDie(group.max - group.min + 1) + group.min - 1;
    items.push({
      name: 'Свиток заклинаний',
      level: lvl === 0 ? 'Заговор' : `${lvl} круг`
    });
  } else if (key === 'COINS1' || key === 'COINS2') {
    // Тиры 1-2: 1 бросок варианта 1; 3-4: 3 броска варианта 1; 5-6: 1 вариант 2
    count = parseCount(cell.count);
    for (let i = 0; i < count; i++) items.push(rollCoinRow(tables[key]));
  } else {
    const raw = String(cell.count || '');
    if (/case/i.test(raw)) {
      // Безделушки: «Case 1/2/3» из Excel -> 1к4 / 1к4+1 / 1к4+2 по парам тиров
      count = rollFromExpression(trinketCountExpr(tier));
      const pool = tables[key] || [];
      for (let i = 0; i < count; i++) {
        const it = randomFrom(pool);
        items.push(it === undefined ? 'Безделушка (таблица пуста)' : it);
      }
    } else {
      count = parseCount(raw);
      let pool = tables[key] || [];
      if (key === 'EQUIPMENT') {
        // Сначала 1к4 на категорию: 1-доспехи, 2-оружие, 3-снаряжение, 4-инструменты,
        // затем count предметов из выпавшей категории (Excel «кол-во», п.6)
        const category = ['Доспех', 'Оружие', 'Снаряжение', 'Инструменты'][rollDie(4) - 1];
        const byCat = pool.filter(it => it.type === category);
        if (byCat.length) pool = byCat;
      }
      for (let i = 0; i < count; i++) {
        const it = randomFrom(pool);
        items.push(it === undefined ? 'Предмет (таблица пуста)' : it);
      }
    }
  }

  return {
    typeRoll,
    typeName: entry.name,
    tier,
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
  if (it.level !== undefined) label += ` (${it.level})`;   // свитки: круг
  if (it.stat && it.stat !== '—') label += ` — ${it.stat}`;
  if (it.prop && it.prop !== '—') label += `, ${it.prop}`;
  if (it.price) {
    label += /зм|стоимость/i.test(it.price) ? ` [${it.price}]` : ` [${it.price} зм]`;
  }
  return label;
}

/* ============================================================
   ЧИСТЫЕ ОПИСАНИЯ СОБЫТИЙ
   Заданы явно: без номера и без повтора названия. События с внутренней
   генерацией описаний не выводят вообще — только свой результат.
   (авто-срезание регэкспами убрано: \w в JS не знает кириллицы,
   из-за чего «Препятствие» срезалось до «ствие»)
   ============================================================ */

const CLEAN_DESCS = {
  1: '',   // враги: только «Бонус к ПО врагов: +N»
  2: '',   // ценный лут: только выпавший лут
  3: '',   // погода: только само явление
  4: 'В этой области персонажи находят в 2 раза больше еды и воды.',
  5: 'Персонажи натыкаются на препятствие, которое можно обойти, потратив 1 час времени, или потратить на это какие-то ресурсы и хитрости.',
  6: 'Персонажи автоматически преуспевают в проверке «Поиск пути».',
  7: '',   // катаклизм: только выпавший катаклизм
  8: 'Сейчас путь чист и в этом регионе можно передвигаться в два раза быстрее.',
  9: 'На пути персонажей — ловушка. Ниже — выпавшая ловушка.',
  10: 'Персонажи могут наконец-то продать или купить что-то у торговца.',
  11: 'Патруль из места интереса, куда держат путь игроки, в скрытности выдвигается на разведку.',
  12: ''   // двойной эффект: два под-события говорят сами за себя
};

function cleanDesc(event) {
  return CLEAN_DESCS[event.roll] !== undefined
    ? CLEAN_DESCS[event.roll]
    : String(event.desc || '').trim();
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
          <div class="travel-meta">Бросаем дважды:</div>`;
    event.events.forEach(e => {
      html += `<div class="travel-sub">${formatEventHTML(e)}</div>`;
    });
    html += `</div></div>`;
    return html;
  }

  const dcBadge = event.difficulty > 0 ? `<span class="travel-dc">СЛ ${event.difficulty}</span>` : '';

  let rows = '';
  const desc = cleanDesc(event);
  if (desc) rows += `<div class="travel-row">${desc}</div>`;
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
