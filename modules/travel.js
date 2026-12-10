/* ============================================================
   TRAVEL.JS — Логика путешествий (Вестмарш)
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

// Понимает выражения вида: 2d6, 2d6+3, 2d6-1, 4d6 + 2 (с пробелами)
export function rollFromExpression(expr) {
  if (typeof expr !== 'string') return 0;
  const compact = expr.replace(/\s+/g, '');
  const match = compact.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) return 0;
  const count = parseInt(match[1], 10);
  const sides = parseInt(match[2], 10);
  const bonus = match[3] ? parseInt(match[3], 10) : 0;
  return rollDice(count, sides) + bonus;
}

export function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/* ============================================================
   ГЕНЕРАЦИЯ СОБЫТИЙ
   Одна функция вместо двух: generateEvent(..., depth) работает
   и как основное событие (depth = 0), и как под-событие
   «Двойного эффекта» (depth > 0). Все под-события получают
   регион и сезон — благодаря этому лут, торговцы, катаклизмы
   и погода выпадают внутри «Двойного эффекта» так же, как и
   при обычном броске.
   ============================================================ */

export function generateEvent(tierMod, regionMod, regionName = null, season = null, depth = 0) {
  if (depth > DATA.CONFIG.MAX_DOUBLE_DEPTH) {
    return { name: 'Слишком глубокая вложенность', difficulty: 0, short: 'Прекращаем броски' };
  }

  const roll = rollDie(12);
  const event = DATA.EVENTS.find(e => e.roll === roll);
  if (!event) return null;

  const baseDifficulty = DATA.CONFIG.BASE_DIFFICULTY + tierMod + regionMod;

  if (roll === 12) {
    return {
      roll,
      name: 'Двойной эффект',
      difficulty: 0,
      double: true,
      events: [
        generateEvent(tierMod, regionMod, regionName, season, depth + 1),
        generateEvent(tierMod, regionMod, regionName, season, depth + 1)
      ]
    };
  }

  if (roll === 3) {
    return {
      roll,
      name: 'Погода портится',
      difficulty: baseDifficulty + event.difficulty,
      weather: generateWeather(season)
    };
  }

  if (roll === 7) {
    return {
      roll,
      name: 'Природный катаклизм',
      difficulty: baseDifficulty + event.difficulty,
      cataclysm: generateCataclysm(regionName, season)
    };
  }

  if (roll === 9) {
    return {
      roll,
      name: 'Ловушка',
      difficulty: baseDifficulty + event.difficulty,
      trap: randomFrom(DATA.TRAPS)
    };
  }

  if (roll === 10) {
    return {
      roll,
      name: 'Странствующий торговец',
      difficulty: baseDifficulty + event.difficulty,
      vendor: randomVendor()
    };
  }

  if (roll === 2) {
    // Лут генерируется отдельно по тиру
    return {
      roll,
      name: event.name,
      difficulty: baseDifficulty + event.difficulty,
      treasure: generateTreasure(Math.min(DATA.CONFIG.TIER_MAX, Math.max(DATA.CONFIG.TIER_MIN, tierMod)))
    };
  }

  return {
    roll,
    name: event.name,
    difficulty: baseDifficulty + event.difficulty,
    short: event.short
  };
}

/* ============================================================
   ГЕНЕРАЦИЯ ПОГОДЫ
   season приходит из текущей даты гильдии (см. getSeason в date.js),
   поэтому «Сезонное изменение погоды» теперь честно меняет сезоны
   и зимой может ударить метель.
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
      fromSeason: currentSeason,
      toSeason: newSeason,
      effect,
      short: `Сезон: ${currentSeason} → ${newSeason} (${effect})`
    };
  }

  if (weatherRoll === 9) {
    const r = randomFrom(DATA.FAR_REALM);
    return { roll: 9, type: 'Дальний предел', effect: r.text, short: r.text };
  }
  if (weatherRoll === 10) {
    const r = randomFrom(DATA.INSECTS);
    return { roll: 10, type: 'Кишащая насекомыми область', effect: r.text, short: r.text };
  }
  if (weatherRoll === 11) {
    const r = randomFrom(DATA.MAGIC);
    return { roll: 11, type: 'Расплетённая магия', effect: r.text, short: r.text };
  }
  if (weatherRoll === 12) {
    const r = randomFrom(DATA.RESONANCE);
    return { roll: 12, type: 'Психический резонанс', effect: r.text, short: r.text };
  }

  return null;
}

/* ============================================================
   ГЕНЕРАЦИЯ КАТАКЛИЗМОВ
   regionName — название региона (например, «Горы»),
   seasonName — сезон (например, «Зима»). Катаклизмы, привязанные
   к региону/сезону, теперь реально выпадают: в горах — лавовые
   бомбы и пирокластический поток, на болоте — болотный газ и т.д.
   ============================================================ */

function generateCataclysm(regionName, seasonName) {
  const maxAttempts = 200;
  for (let attempts = 0; attempts < maxAttempts; attempts++) {
    const roll = rollDie(23);
    const c = DATA.CATACLYSMS.find(x => x.roll === roll);
    if (!c) continue;
    // Общий катаклизм (без привязки) проходит всегда;
    // привязанный — только если совпал регион и сезон
    if (c.region && c.region !== regionName) continue;
    if (c.season && c.season !== seasonName) continue;
    return c;
  }
  // Страховка: берем случайный катаклизм без привязки к региону
  const common = DATA.CATACLYSMS.filter(c => !c.region && !c.season);
  return common.length ? randomFrom(common) : DATA.CATACLYSMS[0];
}

/* ============================================================
   ГЕНЕРАЦИЯ ЛУТА
   ============================================================ */

function generateTreasure(tier) {
  const candidates = DATA.TREASURE_TABLE.filter(t => t.tier === tier);
  if (candidates.length === 0) return null;

  const entry = randomFrom(candidates);
  const items = [];

  let count = 1;
  if (typeof entry.count === 'string') {
    count = rollFromExpression(entry.count);
  } else {
    count = entry.count;
  }

  for (let i = 0; i < count; i++) {
    let item = null;
    switch (entry.table) {
      case 'gems1': item = randomFrom(DATA.GEMS1); break;
      case 'gems2': item = randomFrom(DATA.GEMS2); break;
      case 'gems3': item = randomFrom(DATA.GEMS3); break;
      case 'art1': item = randomFrom(DATA.ART1); break;
      case 'art2': item = randomFrom(DATA.ART2); break;
      case 'scrolls1': item = randomFrom(DATA.SCROLLS1); break;
      case 'scrolls2': item = randomFrom(DATA.SCROLLS2); break;
      case 'scrolls3': item = randomFrom(DATA.SCROLLS3); break;
      case 'coins1': item = randomFrom(DATA.COINS1); break;
      case 'coins2': item = randomFrom(DATA.COINS2); break;
      case 'equip': item = randomFrom(DATA.EQUIPMENT); break;
      case 'trinkets': item = randomFrom(DATA.TRINKETS); break;
      case 'magicCommon': item = randomFrom(DATA.MAGIC_ITEMS_COMMON); break;
      case 'magicUncommon': item = randomFrom(DATA.MAGIC_ITEMS_UNCOMMON); break;
      case 'magicRare': item = randomFrom(DATA.MAGIC_ITEMS_RARE); break;
      default: item = 'Неизвестный предмет';
    }
    items.push(item);
  }

  return {
    roll: entry.roll,
    tier: entry.tier,
    result: entry.result,
    description: entry.desc,
    table: entry.table,
    count,
    items
  };
}

/* ============================================================
   ВСПОМОГАТЕЛЬНЫЕ
   ============================================================ */

function randomVendor() {
  const vendors = [
    'Манфрэд (бард Мамонт Локсодон)',
    'Ютан (Джин)',
    'Странствующий торговец',
    'Гном-купец',
    'Полурослик-торговец'
  ];
  return randomFrom(vendors);
}

// Красивое название предмета лута в зависимости от типа записи
function itemLabel(it) {
  if (typeof it === 'string') return it;
  if (!it || typeof it !== 'object') return String(it);

  let label = it.name || '';
  if (it.level) label = `${it.level}: ${label}`;      // свитки
  if (it.stat) label += ` (${it.stat})`;              // снаряжение
  if (it.prop && it.prop !== '—') label += ` — ${it.prop}`;
  if (it.price) label += ` [${it.price}]`;            // маг. предметы
  return label;
}

/* ============================================================
   ИНТЕРФЕЙС (ОТРИСОВКА)
   ============================================================ */

export function renderTravel() {
  // При открытии вкладки заполняем селекты
  const regionSel = $('travel-region');
  const tierSel = $('travel-tier');
  if (!regionSel || !tierSel) return;

  if (regionSel.options.length === 0) {
    DATA.REGIONS.forEach(r => {
      const opt = document.createElement('option');
      opt.value = r.id; // в value — id региона, сложность достанем по нему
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

  // «Двойной эффект»: заголовок + вложенные события
  if (event.double) {
    let html = `
      <div class="travel-event travel-double">
        <div class="travel-head">
          <span class="travel-name">${event.name}</span>
        </div>
        <div class="travel-meta">Бросаем дважды:</div>`;
    event.events.forEach((e, i) => {
      html += `<div class="travel-sub">${formatEventHTML(e)}</div>`;
    });
    html += `</div>`;
    return html;
  }

  const dcBadge = event.difficulty > 0 ? `<span class="travel-dc">СЛ ${event.difficulty}</span>` : '';

  let rows = '';

  if (event.weather) {
    rows += `<div class="travel-row travel-row--warn"><span class="travel-label">Погода:</span> ${event.weather.short}</div>`;
  }
  if (event.cataclysm) {
    rows += `<div class="travel-row travel-row--danger"><span class="travel-label">Катаклизм:</span> ${event.cataclysm.name} — ${event.cataclysm.short}</div>`;
  }
  if (event.trap) {
    rows += `<div class="travel-row travel-row--danger"><span class="travel-label">Ловушка:</span> ${event.trap.name} — ${event.trap.short}</div>`;
  }
  if (event.vendor) {
    rows += `<div class="travel-row"><span class="travel-label">Торговец:</span> ${event.vendor} — можно купить или продать снаряжение</div>`;
  }
  if (event.short && !event.weather && !event.cataclysm && !event.trap) {
    rows += `<div class="travel-row">${event.short}</div>`;
  }

  if (event.treasure) {
    rows += `
      <div class="travel-row travel-row--loot">
        <span class="travel-label">Сокровище (Тир ${event.treasure.tier}):</span>
        ${event.treasure.result} ${event.treasure.description}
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
      ${rows ? `<div class="travel-body">${rows}</div>` : ''}
    </div>`;
}

export function triggerTravelEvent() {
  const regionSel = $('travel-region');
  const tierSel = $('travel-tier');
  const resultEl = $('travel-result');
  if (!regionSel || !tierSel || !resultEl) return;

  const regionId = regionSel.value;
  const region = DATA.REGIONS.find(r => r.id === regionId) || DATA.REGIONS[0];
  const tierMod = parseInt(tierSel.value, 10) || 1;
  const season = getSeason(state.date.month);

  const event = generateEvent(tierMod, region.difficulty, region.name, season);

  const meta = `<div class="travel-meta-top">Регион: <b>${region.name}</b> · Сезон: <b>${season}</b> · Тир: <b>${tierMod}</b></div>`;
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
