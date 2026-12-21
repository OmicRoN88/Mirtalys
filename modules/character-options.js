/* ============================================================
   CHARACTER-OPTIONS.JS — Справочники языков, инструментов и оружия
   ============================================================ */

import { SUBTABLES } from './travel-data.js';

export const LANGUAGES = [
  'Общий', 'Великаний', 'Гномий', 'Гоблинский', 'Дварфийский', 'Драконий',
  'Орочий', 'Эльфийский', 'Полуросликов', 'Воровской жаргон', 'Глубинная речь',
  'Друидический', 'Инфернальный', 'Небесный', 'Первичный', 'Подземный',
  'Сильван', 'Бездны'
].sort((a, b) => a.localeCompare(b, 'ru'));

const RAW_TOOL_GROUPS = [
  {
    id: 'craft',
    label: 'Ремесленные',
    tools: [
      'Алхимика', 'Гончара', 'Каллиграфа', 'Каменщика', 'Картографа', 'Кожевника',
      'Кузнеца', 'Пивовара', 'Плотника', 'Повара', 'Резчика по дереву', 'Ремонтника',
      'Сапожника', 'Стеклодува', 'Ткача', 'Художника', 'Ювелира'
    ]
  },
  {
    id: 'tools',
    label: 'Инструменты',
    tools: ['Воровские', 'Отравителя', 'Навигатора', 'Грима', 'Фальсификации', 'Травника']
  },
  {
    id: 'music',
    label: 'Музыкальные',
    tools: ['Бандура', 'Барабан', 'Виола', 'Волынка', 'Лира', 'Лютня', 'Рожок', 'Флейта', 'Цистра', 'Шалмей']
  }
];

export const TOOL_GROUPS = RAW_TOOL_GROUPS.map(group => ({
  id: group.id,
  label: group.label,
  tools: group.tools.slice().sort((a, b) => a.localeCompare(b, 'ru'))
}));

export const TOOL_OPTIONS = TOOL_GROUPS.reduce((all, group) => all.concat(group.tools), []);

export function getToolCategory(name) {
  const lower = String(name || '').toLowerCase();
  const group = TOOL_GROUPS.find(item => item.tools.some(tool => tool.toLowerCase() === lower));
  return group ? group.id : null;
}

const equipment = (SUBTABLES && Array.isArray(SUBTABLES.EQUIPMENT)) ? SUBTABLES.EQUIPMENT : [];

export const WEAPON_OPTIONS = equipment
  .filter(item => item && item.type === 'Оружие')
  .map(item => ({
    name: item.name,
    ability: /Боеприпас|Фехтовальное/i.test(String(item.prop || '')) ? 'dex' : 'str'
  }));
