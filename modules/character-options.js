/* ============================================================
   CHARACTER-OPTIONS.JS — Справочники языков, инструментов и оружия
   ============================================================ */

import { SUBTABLES } from './travel-data.js';

export const LANGUAGES = [
  'Общий', 'Великаний', 'Гномий', 'Гоблинский', 'Дварфийский', 'Драконий',
  'Орочий', 'Эльфийский', 'Полуросликов', 'Воровской жаргон', 'Глубинная речь',
  'Друидический', 'Инфернальный', 'Небесный', 'Первичный', 'Подземный',
  'Сильван', 'Бездны'
];

const equipment = (SUBTABLES && Array.isArray(SUBTABLES.EQUIPMENT)) ? SUBTABLES.EQUIPMENT : [];

export const TOOL_OPTIONS = equipment
  .filter(item => item && item.type === 'Инструменты')
  .map(item => item.name);

export const WEAPON_OPTIONS = equipment
  .filter(item => item && item.type === 'Оружие')
  .map(item => ({
    name: item.name,
    ability: /Боеприпас|Фехтовальное/i.test(String(item.prop || '')) ? 'dex' : 'str'
  }));
