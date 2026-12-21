/* ============================================================
   TRAVEL.JS — Логика путешествий (Вестмарш)
   СЛ события = 8 + сложность региона + сложность тира + бонус события.
   Успех/провал в коде не бросается — решение за Мастером.

   Правки сборки (накопленный пакет):
   - свитки не зависят от spells-data.js: выпадает только круг,
     заклинание Мастер и игроки подбирают вручную;
   - описания событий чистые: без номера, без повтора названия
     (срез названия работает и с кириллицей — без \w);
   - справочные таблицы (лут, погода, катаклизмы, бонус ПО)
     в интерфейс не выводятся — только сгенерированный результат;
   - строка «Когда раскрывается» не выводится;
   - событие «Враги этой местности»: только «Бонус к ПО врагов: +N»;
   - бонус к ПО врагов определяется по тиру зоны (1-2 → +0, 3-4 → +1, 5-6 → +2);
   - безделушки: ключ tblTrinkets нормализуется в TRINKETS,
     количество Case 1/2/3 -> 1к4 / 1к4+1 / 1к4+2 по парам тиров;
   - монеты с множителем «х 100» корректно считаются;
   - особые погоды не дублируют свой текст;
   - произведения искусства и драгоценные камни — с ценой
     («Название — 25 зм» и т. п.);
   - предметы лута: категория (доспехи/оружие/снаряжение/инструменты)
     выбирается броском 1к4, все предметы — из выпавшей категории;
   - монеты: количество «3» (цифра без кубика) парсится корректно;
   - торговец, ловушка и патруль врагов: без подводок, сразу результат.
   ============================================================ */

import { $, state } from './core.js';
import { getSeason } from './date.js';
import * as DATA from './travel-data.js';
import { LANGUAGES } from './character-options.js';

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
      desc: event.desc,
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
    // Бонус к ПО врагов: по тиру зоны (1-2 → +0, 3-4 → +1, 5-6 → +2)
    result.crBonus = tierNum <= 2 ? 0 : tierNum <= 4 ? 1 : 2;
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

// Цена драгоценных камней: GEMS1 -> 10 зм, GEMS2 -> 50 зм, GEMS3 -> 100 зм
function gemPriceByKey(key) {
  const m = String(key).match(/gems\s*(\d)/i);
  if (!m) return null;
  return ['10 зм', '50 зм', '100 зм'][parseInt(m[1], 10) - 1] || null;
}

// Цена произведений искусства: ART1 -> 25 зм, ART2 -> 250 зм
// (количество предметов задаётся таблицей: 1 / 3 / 1)
function artPriceByKey(key) {
  const m = String(key).match(/art\s*(\d)/i);
  if (!m) return null;
  return parseInt(m[1], 10) === 2 ? '250 зм' : '25 зм';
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
    // «3» — просто цифра без кубика: парсим как целое
    count = rollFromExpression(cell.count) || parseInt(cell.count, 10) || 1;
    for (let i = 0; i < count; i++) items.push(rollCoinRow(tables[key]));
  } else {
    const raw = String(cell.count || '');
    if (/case/i.test(raw)) count = rollFromExpression(trinketCountExpr(tier));
    else {
      count = rollFromExpression(raw);
      if (!count) count = parseInt(raw, 10) || 1;
    }
    const pool = (tables[key] || []).slice();
    let chosen = pool;

    // Категорийный фильтр «Предметов» (Excel: 1-доспехи, 2-оружие,
    // 3-снаряжение, 4-инструменты). Применяем к любой таблице, где
    // у всех записей есть поле type — то есть к таблице снаряжения.
    if (pool.length && pool.every(it => it && typeof it === 'object' && it.type)) {
      const categories = ['Доспех', 'Оружие', 'Снаряжение', 'Инструменты'];
      const cat = categories[rollDie(4) - 1];
      const filtered = pool.filter(it => new RegExp('^' + cat, 'i').test(String(it.type)));
      if (filtered.length) chosen = filtered;
    }

    const autoPrice = gemPriceByKey(key) || artPriceByKey(key);

    for (let i = 0; i < count; i++) {
      const it = randomFrom(chosen);
      if (it === undefined) { items.push('Предмет (таблица пуста)'); continue; }
      // Камни и произведения искусства: добавляем цену, если её ещё нет в названии
      if (autoPrice && typeof it === 'string' && !/зм\b/i.test(it)) {
        items.push(`${it} — ${autoPrice}`);
      } else {
        items.push(it);
      }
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
  if (it.level !== undefined) label += ` (${it.level})`;   // свитки: круг
  if (it.stat) label += ` — ${it.stat}`;                   // снаряжение
  if (it.prop && it.prop !== '—') label += `, ${it.prop}`;
  if (it.price) label += ` [${it.price}]`;
  return label;
}

/* ============================================================
   ЧИСТЫЕ ОПИСАНИЯ СОБЫТИЙ
   Срезаем ведущий номер и повтор названия из desc базы.
   События с внутренней генерацией описаний не выводят вообще —
   только свой результат.
   ============================================================ */

// Эти события описание не показывают: результат говорит сам за себя
const ROLLS_NO_DESC = new Set([1, 2, 3, 7, 9, 10, 11, 12]);

// ВАЖНО: кириллица не входит в \w, поэтому суффиксы слова добираем
// явно через [а-яё]* — иначе от «Знание маршрута» остаётся «та».
function namePrefixRegex(name) {
  const stems = String(name).split(/\s+/).map(w => w.slice(0, 6));
  return new RegExp('^' + stems.map(s => s + '[а-яё]*').join('\\s+') + '[\\s,.:;—–-]*', 'i');
}

// Экспортируется только для тестов; на сайте используется внутри модуля
export function cleanDesc(event) {
  if (ROLLS_NO_DESC.has(event.roll)) return '';
  let d = String(event.desc || '').trim();
  d = d.replace(/^\s*\d+\s*\.\s*/, '');
  d = d.replace(namePrefixRegex(event.name), '');
  return d.trim();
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

  const languageSel = $('travel-language');
  if (languageSel && languageSel.options.length === 0) {
    LANGUAGES.forEach(lang => {
      const opt = document.createElement('option');
      opt.value = lang;
      opt.textContent = lang;
      languageSel.appendChild(opt);
    });
  }
}

function checkLanguage() {
  const select = $('travel-language');
  const resultEl = $('travel-language-result');
  if (!select || !resultEl) return;
  const language = select.value;
  const knowers = state.members.filter(m =>
    m && !m.fired &&
    Array.isArray(m.languages) &&
    m.languages.some(lang => String(lang).toLowerCase() === language.toLowerCase())
  );
  resultEl.style.display = 'block';
  if (knowers.length) {
    resultEl.className = 'bank-expense-info paid';
    resultEl.textContent = `Язык «${language}» знают: ${knowers.map(m => m.name).join(', ')}`;
  } else {
    resultEl.className = 'bank-expense-info';
    resultEl.textContent = `Никто из персонажей не обучен языку «${language}»`;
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
  const desc = cleanDesc(event);

  let rows = '';
  if (desc) rows += `<div class="travel-row">${desc}</div>`;
  if (event.crBonus !== undefined) {
    rows += `<div class="travel-row travel-row--danger">Бонус к ПО врагов: +${event.crBonus}</div>`;
  }
  if (event.weather) {
    const w = event.weather;
    rows += `<div class="travel-row travel-row--warn"><span class="travel-label">Погода:</span> ${w.short}${w.text && w.text !== w.short ? `<br>${w.text}` : ''}</div>`;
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
  const checkLangBtn = $('btn-check-language');
  if (checkLangBtn) checkLangBtn.addEventListener('click', checkLanguage);
}
