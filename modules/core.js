/* ============================================================
   CORE.JS — Фундамент Мирталиса
   ============================================================ */

const STORAGE_KEY = 'mirtalis_state_v1';

export const $ = id => document.getElementById(id);

export function floorTenths(x) { return Math.floor(x * 10) / 10; }
export function ceilTenths(x) { return Math.ceil(x * 10) / 10; }
export function roundTenths(x) { return Math.round(x * 10) / 10; }

export function formatMoney(n) {
  const r = roundTenths(n);
  if (Number.isInteger(r)) return r + ' ЗМ';
  return r.toFixed(1) + ' ЗМ';
}

export function formatQty(n) {
  const r = roundTenths(n);
  if (Number.isInteger(r)) return r.toString();
  return r.toFixed(1);
}

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

export function escapeAttr(s) {
  return String(s == null ? '' : s).replace(/"/g, '&quot;');
}

export function cssEscape(s) {
  return String(s).replace(/["\\]/g, '\\$&');
}

/* ============================================================
   ХАРАКТЕРИСТИКИ И НАВЫКИ ПЕРСОНАЖА
   ============================================================ */

export const ABILITIES = [
  { key: 'str', label: 'Сила' },
  { key: 'dex', label: 'Ловкость' },
  { key: 'con', label: 'Телосложение' },
  { key: 'int', label: 'Интеллект' },
  { key: 'wis', label: 'Мудрость' },
  { key: 'cha', label: 'Харизма' }
];

export const SKILLS = [
  { key: 'athletics', label: 'Атлетика', ability: 'str' },
  { key: 'acrobatics', label: 'Акробатика', ability: 'dex' },
  { key: 'sleightOfHand', label: 'Ловкость рук', ability: 'dex' },
  { key: 'stealth', label: 'Скрытность', ability: 'dex' },
  { key: 'arcana', label: 'Магия', ability: 'int' },
  { key: 'history', label: 'История', ability: 'int' },
  { key: 'investigation', label: 'Анализ', ability: 'int' },
  { key: 'nature', label: 'Природа', ability: 'int' },
  { key: 'religion', label: 'Религия', ability: 'int' },
  { key: 'perception', label: 'Восприятие', ability: 'wis' },
  { key: 'survival', label: 'Выживание', ability: 'wis' },
  { key: 'medicine', label: 'Медицина', ability: 'wis' },
  { key: 'insight', label: 'Проницательность', ability: 'wis' },
  { key: 'animalHandling', label: 'Уход за животными', ability: 'wis' },
  { key: 'deception', label: 'Обман', ability: 'cha' },
  { key: 'intimidation', label: 'Запугивание', ability: 'cha' },
  { key: 'performance', label: 'Выступление', ability: 'cha' },
  { key: 'persuasion', label: 'Убеждение', ability: 'cha' }
];

export function createDefaultAbilities() {
  const abilities = {};
  ABILITIES.forEach(ab => { abilities[ab.key] = 10; });
  return abilities;
}

export function createDefaultSkills() {
  const skills = {};
  SKILLS.forEach(skill => { skills[skill.key] = 0; });
  return skills;
}

export function createDefaultSavingThrows() {
  const savingThrows = {};
  ABILITIES.forEach(ab => { savingThrows[ab.key] = false; });
  return savingThrows;
}

export function createDefaultArmorProficiencies() {
  return { light: false, medium: false, heavy: false, shield: false };
}

export function createDefaultWeaponProficiencies() {
  return { simple: false, martial: false, other: false };
}

export function createDefaultAppearance() {
  return {
    gender: '', age: '', height: '', weight: '', other: ''
  };
}

export function getExhaustionLevel(exhaustion) {
  return Math.max(0, Math.min(6, Math.round(Number(exhaustion) || 0)));
}

// D&D 2024: каждый уровень истощения даёт −2 ко всем броскам d20
export function getExhaustionPenalty(exhaustion) {
  return 2 * getExhaustionLevel(exhaustion);
}

export function getSavingThrowModifier(abilities, savingThrows, abilityKey, level, exhaustion = 0) {
  const score = abilities && abilities[abilityKey] !== undefined ? abilities[abilityKey] : 10;
  const base = getAbilityModifier(score);
  const proficient = !!(savingThrows && savingThrows[abilityKey]);
  return base + (proficient ? getProficiencyBonus(level) : 0) - getExhaustionPenalty(exhaustion);
}

export function getAbilityCheckModifier(abilities, abilityKey, exhaustion = 0) {
  const score = abilities && abilities[abilityKey] !== undefined ? abilities[abilityKey] : 10;
  return getAbilityModifier(score) - getExhaustionPenalty(exhaustion);
}

// D&D 2024: скорость снижается на 5 футов за каждый уровень истощения
export function getEffectiveSpeed(baseSpeed, exhaustion) {
  const speed = Number(baseSpeed) || 0;
  return Math.max(0, speed - 5 * getExhaustionLevel(exhaustion));
}

export function getProficiencyBonus(level) {
  const lvl = Math.max(1, Math.min(20, parseInt(level, 10) || 1));
  return 2 + Math.floor((lvl - 1) / 4);
}

export function getAbilityModifier(score) {
  const value = Number(score);
  if (!Number.isFinite(value)) return 0;
  return Math.floor((value - 10) / 2);
}

export function getSkillModifier(abilities, skills, skillKey, level, exhaustion = 0) {
  const skill = SKILLS.find(s => s.key === skillKey);
  if (!skill) return 0;
  const score = abilities && abilities[skill.ability] !== undefined ? abilities[skill.ability] : 10;
  const state = skills && (skills[skillKey] === 1 || skills[skillKey] === 2) ? skills[skillKey] : 0;
  return getAbilityModifier(score) + state * getProficiencyBonus(level) - getExhaustionPenalty(exhaustion);
}

export function getPassivePerception(abilities, skills, level, exhaustion = 0) {
  return 10 + getSkillModifier(abilities, skills, 'perception', level, exhaustion);
}

function defaultState() {
  return {
    date: { year: 2926, month: 2, day: 19, hours: 12, minutes: 0 },
    members: [],
    accounts: {},
    unallocatedFunds: 0,
    totals: { commonIncome: 0, commonExpense: 0 },
    history: [],
    expenses: [],
    expensesLastPaidMonth: null,
    expensesLastPaidAmount: 0,
    warehouse: [],
    traders: [],
    missions: [],
    stoila: [],
    feed: 0,
    feedLastChargedDay: null,
    mapPlaces: {},
    mapRoutes: [],
    encounter: {
      active: false, round: 1, turnIndex: 0, combatants: [],
      finished: false, logs: {}, history: [], surpriseSide: null,
      positionsLocked: false, manualOrder: false
    }
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object' || !s.date || !Array.isArray(s.members)) {
      return defaultState();
    }

    const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
    if (!isObject(s.encounter) || !Array.isArray(s.encounter.combatants)) {
      s.encounter = {
        active: false, round: 1, turnIndex: 0, combatants: [],
        finished: false, logs: {}, history: [], surpriseSide: null,
        positionsLocked: false, manualOrder: false
      };
    } else {
      if (!isObject(s.encounter.logs)) s.encounter.logs = {};
      if (!Array.isArray(s.encounter.history)) s.encounter.history = [];
      if (typeof s.encounter.round !== 'number') s.encounter.round = 1;
      if (typeof s.encounter.turnIndex !== 'number') s.encounter.turnIndex = 0;
      if (typeof s.encounter.active !== 'boolean') s.encounter.active = false;
      if (typeof s.encounter.finished !== 'boolean') s.encounter.finished = false;
      if (!s.encounter.surpriseSide) s.encounter.surpriseSide = null;
      if (typeof s.encounter.positionsLocked !== 'boolean') s.encounter.positionsLocked = false;
      if (typeof s.encounter.manualOrder !== 'boolean') s.encounter.manualOrder = false;
    }

    if (!s.accounts) s.accounts = {};
    if (typeof s.unallocatedFunds !== 'number') s.unallocatedFunds = 0;
    if (!s.totals) s.totals = { commonIncome: 0, commonExpense: 0 };
    if (!Array.isArray(s.history)) s.history = [];
    if (!Array.isArray(s.expenses)) s.expenses = [];
    if (!s.expensesLastPaidMonth) s.expensesLastPaidMonth = null;
    if (typeof s.expensesLastPaidAmount !== 'number') s.expensesLastPaidAmount = 0;
    if (!Array.isArray(s.warehouse)) s.warehouse = [];
    if (!Array.isArray(s.traders)) s.traders = [];
    if (!Array.isArray(s.missions)) s.missions = [];
    if (!Array.isArray(s.stoila)) s.stoila = [];
    if (typeof s.feed !== 'number') s.feed = 0;
    if (!s.feedLastChargedDay) s.feedLastChargedDay = null;
    if (!isObject(s.mapPlaces)) s.mapPlaces = {};
    if (!Array.isArray(s.mapRoutes)) s.mapRoutes = [];
    s.mapRoutes = s.mapRoutes.filter(r => r && typeof r === 'object' && typeof r.id === 'string' && typeof r.fromId === 'string' && typeof r.toId === 'string');
    s.members.forEach(m => {
      if (typeof m.fired !== 'boolean') m.fired = false;
      if (!m.type) m.type = 'Игрок';
      if (!m.rank) m.rank = '';
      if (!m.position) m.position = '';
      if (!m.info) m.info = '';
      if (!m.expanded) m.expanded = false;
      if (!Array.isArray(m.classes)) m.classes = [];
      if (typeof m.level !== 'number') m.level = 1;
      if (!m.species) m.species = '';
      if (typeof m.hp !== 'number') m.hp = 10;
      if (typeof m.maxHp !== 'number') m.maxHp = 10;
      if (typeof m.ac !== 'number') m.ac = 10;
      if (!m.abilities || typeof m.abilities !== 'object' || Array.isArray(m.abilities)) m.abilities = createDefaultAbilities();
      ABILITIES.forEach(ab => {
        if (typeof m.abilities[ab.key] !== 'number' || !Number.isFinite(m.abilities[ab.key])) m.abilities[ab.key] = 10;
      });
      if (!m.skills || typeof m.skills !== 'object' || Array.isArray(m.skills)) m.skills = createDefaultSkills();
      SKILLS.forEach(skill => {
        const value = m.skills[skill.key];
        if (value !== 0 && value !== 1 && value !== 2) m.skills[skill.key] = 0;
      });
      if (!m.savingThrows || typeof m.savingThrows !== 'object' || Array.isArray(m.savingThrows)) m.savingThrows = createDefaultSavingThrows();
      ABILITIES.forEach(ab => { m.savingThrows[ab.key] = !!m.savingThrows[ab.key]; });
      if (!Array.isArray(m.languages)) m.languages = [];
      if (!Array.isArray(m.tools)) m.tools = [];
      if (!Array.isArray(m.learnedWeapons)) m.learnedWeapons = [];
      if (!m.appearance || typeof m.appearance !== 'object' || Array.isArray(m.appearance)) {
        m.appearance = createDefaultAppearance();
      } else {
        const defApp = createDefaultAppearance();
        Object.keys(defApp).forEach(key => {
          if (typeof m.appearance[key] !== 'string') {
            m.appearance[key] = m.appearance[key] == null ? '' : String(m.appearance[key]);
          }
        });
      }
      if (!Array.isArray(m.inventory)) m.inventory = [];
      m.inventory = m.inventory.filter(it => it && typeof it === 'object').map(it => {
        const qtyRaw = Number(it.qty);
        const weightRaw = Number(it.weight);
        const priceRaw = Number(it.price);
        const allowedCats = ['equipment', 'magic', 'weapon', 'armor', 'packs', 'focus', 'ammunition', 'crafting', 'music', 'tools', 'other'];
        const cat = allowedCats.includes(it.category) ? it.category : 'other';
        return {
          id: (typeof it.id === 'string' && it.id) ? it.id : 'inv-' + Math.random().toString(36).slice(2, 10),
          name: typeof it.name === 'string' ? it.name : String(it.name || ''),
          category: cat,
          qty: Number.isFinite(qtyRaw) && qtyRaw >= 1 ? Math.round(qtyRaw) : 1,
          weight: Number.isFinite(weightRaw) && weightRaw >= 0 ? weightRaw : 0,
          price: Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0
        };
      });
      if (!Array.isArray(m.progress)) m.progress = [];
      m.progress = m.progress.filter(p => p && typeof p === 'object');
      if (typeof m.restActivityCount !== 'number' || !Number.isFinite(m.restActivityCount)) m.restActivityCount = 0;
      m.restActivityCount = Math.max(0, Math.round(m.restActivityCount));
      if (!m.armorProficiencies || typeof m.armorProficiencies !== 'object' || Array.isArray(m.armorProficiencies)) m.armorProficiencies = createDefaultArmorProficiencies();
      ['light', 'medium', 'heavy', 'shield'].forEach(key => { m.armorProficiencies[key] = !!m.armorProficiencies[key]; });
      if (!m.weaponProficiencies || typeof m.weaponProficiencies !== 'object' || Array.isArray(m.weaponProficiencies)) m.weaponProficiencies = createDefaultWeaponProficiencies();
      ['simple', 'martial', 'other'].forEach(key => { m.weaponProficiencies[key] = !!m.weaponProficiencies[key]; });
      if (typeof m.exhaustion !== 'number' || !Number.isFinite(m.exhaustion)) m.exhaustion = 0;
      m.exhaustion = Math.max(0, Math.min(6, Math.round(m.exhaustion)));
      m.passivePerception = getPassivePerception(m.abilities, m.skills, m.level, m.exhaustion);
      if (typeof m.weight !== 'number') m.weight = 0;
      if (typeof m.speed !== 'number' || !Number.isFinite(m.speed)) m.speed = 30;
      delete m.status;
      delete m.statusDate;
    });
    if (s.date.day > 30) s.date.day = 30;
    if (s.date.month > 12) s.date.month = 12;
    return s;
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export let state = loadState();

export function persist() { saveState(state); }

export function ensureAccount(name) {
  if (!state.accounts[name]) {
    state.accounts[name] = { personalIn: 0, personalOut: 0, commonShare: 0, commonExpenseShare: 0 };
  }
  return state.accounts[name];
}

/* ============================================================
   РАНГИ
   ============================================================ */

export function getActivePlayers() {
  return state.members.filter(m => m.type === 'Игрок' && !m.fired);
}

export function getAveragePlayerLevel() {
  const players = getActivePlayers();
  if (!players.length) return 0;
  const sum = players.reduce((s, p) => s + (p.level || 1), 0);
  return Math.round(sum / players.length);
}

export function getMaxPlayerLevel() {
  const players = getActivePlayers();
  if (!players.length) return 1;
  return Math.max(...players.map(p => p.level || 1));
}

export function getGuildRank() {
  const avg = getAveragePlayerLevel();
  if (avg <= 2) return 'E';
  if (avg <= 6) return 'D';
  if (avg <= 8) return 'C';
  if (avg <= 12) return 'B';
  if (avg <= 14) return 'A';
  return 'S';
}

/* ============================================================
   КОНСТАНТЫ
   ============================================================ */

export const MONTHS = ['января','февраля','марта','апреля','мая','июня',
                       'июля','августа','сентября','октября','ноября','декабря'];
export const WEEKDAYS = ['Воскресенье','Понедельник','Вторник','Среда',
                         'Четверг','Пятница','Суббота'];
export const DAYS_IN_MONTH = [30,30,30,30,30,30,30,30,30,30,30,30];

export const WAREHOUSE_CATEGORIES = ['Оружие', 'Броня', 'Снаряжение', 'Инструменты',
                                    'Ресурсы', 'Пища', 'Расходники', 'Маг. предмет'];
export const WAREHOUSE_UNITS = ['шт.', 'кг', 'л', 'м'];

export const TRADER_CATEGORIES = ['Оружейник', 'Бронник', 'Лекарь', 'Травник', 'Кузнец',
                                  'Ювелир', 'Алхимик', 'Торговец едой', 'Торговец снаряжением',
                                  'Магический торговец', 'Прочее'];

export const CAMPAIGN_START = { year: 2926, month: 2, day: 19 };

export const DND_CLASSES = ['Артефактор', 'Бард', 'Варвар', 'Воин', 'Волшебник',
                            'Друид', 'Жрец', 'Колдун', 'Монах', 'Паладин', 'Плут',
                            'Следопыт', 'Чародей'];

export const HOMEBREW_CLASSES = ['Сородич'];
export const CLASS_SEPARATOR = '──────── | Хоумбрю | ────────';

export const DND_LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);
