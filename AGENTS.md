# AGENTS.md — Паспорт проекта «Мирталис»

Актуально на декабрь 2026 (коммит `dab23b1` + обновление этого файла).
Проект — браузерный инструмент для D&D-кампании мира **Мирталис**, гильдия **«Клинки Зари»**.
Чистый ванильный JavaScript (ES-модули), без сборщика, фреймворков, `package.json` и внешних зависимостей.
UI на русском языке, состояние хранится в `localStorage` под ключом `mirtalis_state_v1`.

## 1. Запуск и публикация

- Локальный запуск — только через статический HTTP-сервер: `python -m http.server 8123` → `http://127.0.0.1:8123/` (открывать `index.html` как `file://` нельзя — ES-модули заблокируются).
- Репозиторий: ветка `main`, origin `https://github.com/OmicRoN88/Mirtalys.git`, сайт GitHub Pages: `https://omicron88.github.io/Mirtalys/`.
- Git в окружении: `C:\Program Files\Git\bin\git.exe` (или `C:\Program Files\Git\bin\bash.exe`). Авторизация GitHub сохранена в Git Credential Manager (вход через device-код).
- **После любых правок обязательно коммитить и пушить в `main`** (без новых ветвей), чтобы изменения попали на общий сайт:
  `git add -A && git commit -m "…" && git push origin main`.
- После push GitHub Pages обновляется 1–2 минуты; при проверке обновлять страницу с `Ctrl+F5`.

## 2. Структура файлов

```
index.html              разметка: топбар, меню, все модалки; подключает style.css и main.js (type="module")
style.css               все стили (~1800 строк), секции по разделам + блоки для музыки/карточки/прокачки
main.js                 точка входа: открытие/закрытие модалок, init*Handlers(), window.__* мосты, делегирование закрытия карточки персонажа
AGENTS.md               этот паспорт
modules/
  core.js               state + localStorage, loadState/defaultState, $, форматтеры, экранирование, характеристики/навыки/спасброски/истощение
  date.js               календарь 360 дней, сезоны, обработчики модалки «Дата»
  dialogi.js            showConfirm, showPrompt, showSaveChangesDialog
  character-options.js  справочники: LANGUAGES (18, по алфавиту), TOOL_GROUPS/TOOL_OPTIONS (3 категории), WEAPON_OPTIONS (из travel-data)
  character-sheet.js    рендер/чтение блока характеристик, навыков, спасбросков, истощения, владений, языков и инструментов
  sostav.js             «Состав»: плоский список, карточка персонажа (save/dirty-close), увольнение, проверка языка, кнопка «Прокачка»
  personaj.js           создание игрока (открывается из «Состава»)
  bank.js               «Банк»: счета, общие доходы/траты, регулярные расходы, история
  sklad.js              «Склад»
  torgovcy.js           «Торговцы»
  missions.js           «Миссии»
  stoila.js             «Стойла», корм, снаряжение
  travel.js             «Путешествие»: генератор событий/погоды/лута/ловушек (проверки языка здесь больше нет)
  travel-data.js        сгенерированная база путешествий (~0.86 МБ, не редактировать вручную)
  encounter.js          «Энкаунтер»: боевой трекер, реакции/концентрация/щит/макс.ХП/история боя
  reference.js          «Справочники»: меню-гамбургер с 16 разделами (Заклинания, Магические предметы, Снаряжение, Безделушки, Бестиарий, Классы, Виды, Черты, Предыстории, Состояния, Болезни, Игровые механики*, Круг. закл., Погоня, Дикая магия, Крит. провалы; * — заглушка), сортировка, мультифильтры
  reference-data.js     таблицы крит. провалов (3×20), 16 состояний, Дикая магия 2014/2024, текст погони
  dnd-sources.js        список источников D&D 2024 и текст атрибуции SRD 5.2 (CC-BY-4.0)
  feats-data.js         черты D&D 2024: 206 с next.dnd.su/feats/; FEAT_CATEGORIES, FEAT_PROFICIENCIES, FEAT_REQUIREMENTS + FEATS (поля abilities/proficiencies/requirements)
  backgrounds-data.js   предыстории D&D 2024: 70 с next.dnd.su/backgrounds/; BACKGROUND_SKILLS, BACKGROUND_TOOLS, BACKGROUND_FEATS + BACKGROUNDS (поля skillsList/toolsList/featList)
  classes-data.js       классы D&D 2024: 14 с next.dnd.su/class/ (описание, ключевые атрибуты, таблица умений, умения по уровням, подклассы, доп. разделы extras: приёмы/воззвания/схемы и т.п.)
  species-data.js       виды D&D 2024: 25 с next.dnd.su/species/ (параметры, особенности, варианты видов, описание)
  equipment-data.js     снаряжение D&D 2024: 197 с next.dnd.su/equipment/; EQUIPMENT_GROUPS, EQUIPMENT_WEAPON_PROPERTIES, EQUIPMENT_WEAPON_MASTERIES, EQUIPMENT_ARMOR_CATEGORIES, EQUIPMENT_CRAFTING_TOOLS + EQUIPMENT (у предметов есть weaponProperties/weaponMastery/armorCategory/craftingTools)
  spellcircles-data.js  статья «Круговое заклинательство» из next.dnd.su/mechanics/spellcasting (SPELLCIRCLES_HTML)
  spells-data.js        заклинания: 514 из базы 2024 (next.dnd.su) + 137 из базы 2014 (5e14.dnd.su) с edition: "5e"; русские названия/описания, nameEn, SPELL_CAST_TIMES/SPELL_SAVE_THROWS/SPELL_AREAS + SPELLS
  items-data.js         магические предметы: 602 из базы 2024 + 605 из базы 2014 с edition: "5e"; русские названия/описания, nameEn, ITEM_TYPES/ITEM_RARITIES/ITEM_CLASSES/ITEM_ATTUNEMENTS/ITEM_WEAPONS/ITEM_ARMORS/ITEM_TOOLS + ITEMS
  bestiary-data.js      бестиарий: BESTIARY = [BESTIARY_2024, BESTIARY_2014] + опции фильтров (BESTIARY_EDITIONS/SIZES/TYPES/CHALLENGES/HABITATS/TREASURES/UNIQUE/LANGUAGES/SPEEDS); подключается лениво динамическим import() при открытии вкладки
  bestiary-2024-data.js сгенерированные данные существ 2024 (755 записей, ~2.5 МБ)
  bestiary-2014-data.js сгенерированные данные существ 2014 (2875 записей, ~17 МБ)
  trinkets-data.js      таблица безделушек к100 из «Безделушки.docx» (100 записей { roll: '01'..'100', text }) + TRINKETS
  diseases-data.js      справочник болезней (20 записей { name, html } + DISEASES_INTRO)
  music.js              ручной музыкальный плеер (HTMLAudioElement, loop, пауза/стоп)
  music-data.js         musicPlaylists (6 категорий) + MUSIC_FOLDER
music/                  mp3/m4a-треки, разложенные по 6 папкам-категориям (Битва, Босс…, Весёлая…, Грустная…, Напряжение…, Страшная…)
  progression.js        «Прокачка»: карточки обучения, счётчик деятельности за отдых, применение/удаление
```

Импорты (основное):
- `main.js` импортирует все модули разделов и вызывает их `init*Handlers()`; дополнительно `initMusicHandlers`, `initProgressionHandlers`.
- `sostav.js` импортирует `dialogi.js`, `character-sheet.js`, `progression.js` (`openProgressionForMember`), `character-options.js` (`LANGUAGES`), `core.js`.
- `personaj.js` импортирует `core.js`, `sostav.js` (`renderMembers`), `character-sheet.js`.
- `progression.js` импортирует `core.js`, `dialogi.js`, `character-options.js`, `character-sheet.js`.
- `character-sheet.js` импортирует `core.js`, `character-options.js`.
- `character-options.js` импортирует `travel-data.js` (`SUBTABLES`).
- `travel.js` импортирует `core.js`, `date.js`, `travel-data.js`.
- `encounter.js` импортирует `core.js`, `dialogi.js`.
- `music.js` импортирует `music-data.js`.
- `reference.js` импортирует `spells-data.js` (`SPELLS`, `SPELL_SCHOOLS`, `SPELL_CLASSES`, `SPELL_LEVEL_LABELS`, `SPELL_CAST_TIMES`, `SPELL_SAVE_THROWS`, `SPELL_AREAS`), `items-data.js` (`ITEMS`, `ITEM_*`), `dnd-sources.js` (`SRD_ATTRIBUTION`), `classes-data.js` (`CLASSES`), `species-data.js` (`SPECIES`), `equipment-data.js` (`EQUIPMENT`, `EQUIPMENT_GROUPS`), `spellcircles-data.js` (`SPELLCIRCLES_HTML`), `trinkets-data.js` (`TRINKETS`); `bestiary-data.js` подключается лениво через `import('./bestiary-data.js')` при первом открытии вкладки «Бестиарий».

## 3. Состояние (localStorage)

`core.js`: `defaultState()`, `loadState()` (миграция старых сохранений), `saveState`, `state`, `persist()`.
**Новые поля состояния обязательно добавлять и в `defaultState()`, и в нормализацию `loadState()`.**
`loadState()` проверяет `date`, `members`, `encounter.combatants` (массив); при отсутствии/поломке `encounter` сбрасывается только encounter, остальные данные сохраняются.

Поля `state`: `date`, `members`, `accounts`, `unallocatedFunds`, `totals`, `history`, `expenses`, `expensesLastPaidMonth`, `expensesLastPaidAmount`, `warehouse`, `traders`, `missions`, `stoila`, `feed`, `feedLastChargedDay`, `encounter`.

Поля участника (`state.members[i]`):
- базовые: `id`, `name`, `type` (`'Игрок'|'НИП'`), `fired`, `rank`, `position` (устаревшее, поле «Профессия» убрано из UI), `info`, `expanded` (не используется для списка), `species`, `classes`, `level`, `hp`, `maxHp`, `ac`, `weight`, `speed`, `exhaustion` (0–6).
- характеристики: `abilities: { str,dex,con,int,wis,cha }` (по умолчанию 10).
- навыки: `skills: { key: 0|1|2 }` (0 нет, 1 владение, 2 экспертность); ключи в `SKILLS` (`core.js`).
- спасброски: `savingThrows: { str..cha: boolean }`.
- владения: `armorProficiencies: { light,medium,heavy,shield }`, `weaponProficiencies: { simple,martial,other }`.
- `languages: string[]`, `tools: string[]`, `learnedWeapons: string[]`.
- `progress: Card[]` — активные карточки обучения; `restActivityCount: number` — зачтённая деятельность за отдых.
- `passivePerception` — вычисляется: `10 + модификатор навыка «Восприятие»` (с учётом владения/экспертности и штрафа истощения).

`state.encounter`: `{ active, round, turnIndex, combatants[], finished, logs{}, history[], surpriseSide }`.
Боец: `id, refId(для игроков = member.id), name, isEnemy, initiative, hp, maxHp, baseMaxHp, tempHp, ac, shield, passivePerception, reaction, concentration, status ('alive'|'unconscious'|'stable'|'dead'), conditions[], expanded, orderIndex, usedRound{action,bonus,reaction}, deathSaves{successes,failures}, lastSaveRound`. `history` — массив `{ round, text }` (до 1000 записей).

Карточка обучения (`member.progress[i]`):
`{ id, type: 'ability'|'skill'|'tool'|'language'|'armor'|'weapon', targetKey, title, dc, required, successes, mentor, restDone, ... }`
Доп. поля: `mode` (`proficiency|expertise` для skill), `timeDays`/`intMod` (language), `targetValue` (ability), `weaponAbility` (str/dex для weapon).

## 4. Правила и фичи (не сломать при правках)

### Характеристики, навыки, истощение
- Бонус мастерства: `2 + floor((level-1)/4)` (1–4: +2, 5–8: +3, 9–12: +4, 13–16: +5, 17–20: +6).
- Модификатор характеристики: `floor((score-10)/2)`.
- Навык: клик по чекбоксу-кнопке циклит `0 → 1 → 2 → 0` (☐ → ✓ → ✓✓). Навык = мод. характеристики + состояние × БМ.
- Спасбросок: мод. характеристики + БМ при галочке «Спасбросок».
- Истощение — **D&D 2024**: каждый уровень даёт −2 ко всем броскам d20 (проверки характеристик, навыки, спасброски) и −5 фт скорости (не ниже 0); 6 уровень — «смерть». Штраф входит в отображаемые модификаторы, скорость и пассивную мудрость.
- 6 квадратиков истощения: клик по любой ячейке добавляет следующий уровень; клик по первой при заполненном трекере снимает последний.
- Навыки Мудрости в порядке: Восприятие, Выживание, Медицина, Проницательность, Уход за животными.
- Сетка характеристик: 3 колонки (Сила/Ловкость/Телосложение; Интеллект/Мудрость/Харизма).

### Карточка персонажа
- Поля в одной строке: Имя, Вид, Уровень, Макс. HP, «КД без щита», Вес, Скорость; Класс — во второй строке. Поля «Профессия» и «Пассивное восприятие» удалены.
- «Краткая информация»: placeholder «Например, профессия, любимое занятие или отношение к драконам».
- Владения снаряжением: Доспехи (Лёгкие, Средние, Тяжёлые, Щит), Оружие (Простое, Воинское, Другое) — чекбоксы.
- Языки и инструменты — добавляются через `<select>` (алфавитный порядок), инструменты сгруппированы разделителями `──── Название ────` (Ремесленные / Инструменты / Музыкальные); теги инструментов окрашиваются по категории (`char-tag-tool-craft/tools/music`).
- Кнопка «Прокачка» рядом с «Сохранить». При закрытии карточки (крестик, фон, «Отмена») с несохранёнными изменениями — диалог «Сохранить изменения?» (Сохранить / Не сохранять / Отмена). Закрытие идёт через `requestCloseCharacterCard()` в `sostav.js`; `main.js` делегирует закрытие `#modal-character-card` туда.
- При сохранении карточки обновляются `passivePerception` и синхронизируются `hp/maxHp/ac/passivePerception` у бойца в энкаунтере с тем же `refId`.

### Прокачка (`progression.js`)
- Открывается для конкретного персонажа из карточки. Главный экран: 6 категорий + счётчик «Деятельность за отдых: X / БМ» + **общий список всех карточек обучения**.
- В разделах только форма создания обучения (после создания возврат в главное меню).
- Карточка в списке: открыть детали, 🗑 удалить. «Завершить» только внутри карточки; после нажатия возврат в главное меню, `restDone=true`, `restActivityCount++`.
- Когда `restActivityCount >= БМ`: сообщение «Персонаж <Имя> закончил обучение в этот отдых». Кнопка «Новый отдых» обнуляет счётчик и `restDone` у всех карточек.
- Внутри карточки: ячейки успехов (клик добавляет +1), ручное поле числа успехов, чекбокс «Наставник (преимущество)», «Завершить», «Применить» (активна при `successes >= required`), 🗑.
- Формулы:
  - Характеристика: только следующее значение; Сл = новое значение = число успехов.
  - Навык: Сл = 8 + сумма состояний навыков (экспертность = 2), успехов = Сл; можно владение (0→1) или экспертность (1→2).
  - Инструмент: отдельно; Сл = 8 + число изученных инструментов, успехов = Сл.
  - Язык: Сл = 20 − число изученных языков; время/успехи (дни) = Сл × (10 − мод. Интеллекта, минимум 1).
  - Доспех: проверка Силы; Лёгкие 15/15, Средние 17/30, Щит 17/30 (отдельно), Тяжёлые 20/60 (требуют Средние).
  - Оружие: список из `travel-data.js` (тип «Оружие»), проверка Силы/Ловкости (подсказка по свойствам, можно менять), Сл 17 / 30 успехов; одновременно только одна активная прокачка оружия.
- «Применить»: ability +1; skill ставит 1/2; tool/language/weapon добавляет в списки; armor ставит владение; карточка удаляется; `passivePerception` и энкаунтер пересчитываются; лист карточки персонажа перерисовывается.
- Права/бонусы извне не учитываются; штраф истощения в формуле проверки отображается.

### Энкаунтер
- В карточке бойца: кнопки «Урон», «Исцеление», select «Состояние», «Реакция» (кнопка, зачёркнутая надпись «реакция» в шапке; сбрасывается в новом раунде), «Концентрация» (кнопка-переключатель без сброса по раундам), «Стабилизирован» при необходимости, 🗑 справа. Галочек «Действие»/«Бонусное» нет. Всё в одну строку.
- Состояния показываются в шапке с крестиком удаления; дублирующего блока внизу нет.
- КД: диалог с ±1/±2 и кнопкой «🛡 Щит +2» (переключатель +2/−2, иконка 🛡 у КД).
- ХП: диалог «Урон / Исцеление / Временные ХП / ↑ Макс. ХП / ↓ Макс. ХП»; изменение максимума меняет и текущее ХП; в списке при отклонении от `baseMaxHp` — золотой цвет и `макс. ±N`.
- Урон: у выбранных целей перед галочками «Сопротивление»/«Успех спасброска» серая цифра итогового урона (округление: игрок вверх, враг вниз); у невыбранных пусто.
- «История» в шапке: записи по раундам (разделители «Раунд N»): урон/исцеление с целями, реакция, концентрация, щит, состояния, макс. ХП и т. д.
- Сводные «Логи» по «Закончить» остаются; «Сбросить» очищает участников, логи и историю.

### Состав и персонажи
- Главное меню: «Дата, Миссии, Путешествие, Энкаунтер, Банк, Склад, Торговцы, Бизнес, Стойла, Состав, 🎵 Музыка, Справочники» (кнопки «Персонаж» нет; «Справочники» добавляются из `reference.js`).
- «Состав»: плоский список без раскрытия; строка = имя, роль, вид/класс/уровень, кнопки «Карточка» и «Уволить» (Уволить в конце). Кнопки «Добавить персонажа» и «Добавить НИП» сверху.
- Внизу «Состава» — проверка языка: select всех языков + «Проверить» + результат по не уволенным участникам (`languages`).
- «Путешествие» проверку языка не содержит.

### Музыка
- Кнопка «🎵 Музыка» открывает модалку; управление только внутри неё.
- 6 категорий (папки в `music/`): Битва, Босс, эпичность, Весёлая, таверна, Грустная, трагедия, Напряжение, интрига, Страшная, хоррор. Клик по категории открывает треки, музыка не играет до клика по треку.
- Один `HTMLAudioElement`, `loop = true`; кнопки ⏸/▶ и ⏹ Стоп; ползунок позиции трека (клик/перетаскивание — перемотка, время `m:ss`), ползунок громкости (сохраняется в `localStorage` `mirtalis_music_volume_v1`); повторный клик по текущему треку запускает с начала; текущий трек подсвечен и отображается «Сейчас играет: …». Путь к файлу: `music/<Категория>/<файл>` (сегменты кодируются через `encodeURIComponent`).

### Справочники и прочее
- `LANGUAGES` — 18 языков (по алфавиту) в `character-options.js`.
- `reference.js` / `reference-data.js`: «Болезни» (20 болезней), «Крит. провалы» (3 таблицы по 20 эффектов), «Состояния» (16 раскрывающихся; HTML сгенерирован из Word: `<ul class="ref-effect-list">`, `<strong>` для названий эффектов, `<em>`/`.ref-note` для примечаний), «Дикая магия» (2014 — 50 строк, 2024 — 25 строк), «Погоня» (короткая памятка, по 3 ячейки успехов догоняющего/убегающего, поле «Модификатор Телосложения» у каждого, ячейки рывков `3 + мод` и кнопка «+ Рывок» для рывков сверх нормы с предупреждением о проверке Телосложения Сл 10; прогресс в localStorage `mirtalis_chase_progress_v1`), «Черты», «Предыстории», «Заклинания», «Магические предметы», «Бестиарий», «Безделушки» — поиск/фильтры. У всех поисковых строк `placeholder` — «Поиск по разделу». Раздел «Игровые механики» — заглушка (`soon: true`, «Раздел «…» в подготовке.»); остальные 15 разделов заполнены.
- **Меню разделов «Справочников»:** вместо ряда кнопок — кнопка-гамбургер `.ref-tabs-toggle` (три полоски) с названием текущего раздела `.ref-tabs-current`; выпадающая панель `.ref-tabs-menu` (2 колонки на десктопе, 1 на мобильном, прокрутка) открывается/закрывается кликом, закрывается при выборе раздела, клике вне меню и Escape. Порядок `TABS`: spells, items, equipment, trinkets, bestiary, classes, species, feats, backgrounds, conditions, diseases, mechanics* (заглушка), spellcircles, chase, wild, crits. По умолчанию открывается первый раздел — «Заклинания».
- **Сортировка списков:** `listSort` (`spells/items/bestiary`: `{ field, dir }`) + `SORT_OPTIONS`; `renderSortControls(tabId)` добавляет в фильтры select `data-ref-sort` и кнопку направления `data-ref-sort-dir` (↑/↓). Сортировка применяется в `updateRefItemsList` после фильтрации (`sortSpellsList`, `sortItemsList`, `sortBestiaryList`). Заклинания: название/уровень (числом)/школа (порядок `SPELL_SCHOOLS`); предметы: название/тип (`ITEM_TYPES`)/редкость (`ITEM_RARITIES`); бестиарий: название/опасность (`BESTIARY_CHALLENGES`, пустой CR всегда в конце)/тип (`BESTIARY_TYPES`)/размер (`BESTIARY_SIZES`). При равенстве — по русскому названию, затем id.
- **Мультифильтры `.ref-ms`:** у всех (заклинания/предметы/бестиарий) вверху меню две кнопки `data-ref-ms-action="all"` («Выбрать всё») и `"clear"` («Очистить»): отмечают/снимают все чекбоксы, обновляют `listFilters[field]`, подпись (при всех отмеченных — «Выбрано всё», при пустом — `allLabel`), закрывают меню и пересчитывают список. Одиночные `select` у черт/предысторий остались без изменений.
- **Безделушки:** вкладка `trinkets` рендерит кнопку «Получить» (`data-trinket-roll`), блок результата `data-trinket-result` и таблицу `.trinkets-table` из 100 строк (`TRINKETS`, колонки «к100»/«Безделушка»); клик случайно выбирает `Math.floor(Math.random() * TRINKETS.length)`, выводит «Выпало: NN — …» и подсвечивает строку `.trinket-row-active`; последний выбор хранится в `lastTrinketIndex` до перезагрузки страницы.
- **Плитки и детальные карточки:** разделы `classes`, `species`, `backgrounds`, `feats`, `conditions`, `diseases` показывают плитки `.ref-tile` в сетке `.ref-tile-grid` (4 в ряд: виды/состояния/болезни/классы; 3 в ряд: предыстории/черты). Клик по плитке (`data-ref-tile="<tab>" data-ref-id="<id|name>"`) записывает выбор в `activeTile[tab]` и перерисовывает раздел: список скрывается, показывается детальная карточка `.ref-detail-card` с кнопкой `← Назад` (`data-ref-back-to-list`), которая сбрасывает `activeTile[tab]` через `resetTabSelection(tab)` и возвращает список. При переходе на раздел из меню-гамбургера выбор этого раздела сбрасывается. Условия/болезни в деталях используют класс `ref-item-body` и оформление `.ref-effect-list`/`.ref-note` как у состояний; у болезней `html` переформатирован в `diseases-data.js` (вводный `<p>` + `<ul class="ref-effect-list">`, таблицы «Контаминации» сохранены), порядок болезней тематический: холод (Простуда, Переохлождение, Снежная слепота, Холодное горе), вода/воздух (Гортанные пиявки, Глазная гниль, Красноликость, Сточная чума, Гракл-Лунг, Лихорадка синего тумана), раны/гниение (Грызучая чума, Дрожащая болезнь, Синегниль, Гниение плоти, Склизкая смерть, Супер-Столбняк), магия (Хохочущая лихорадка, Магическая зараза, Сапфировая чума, Контаминация). Из «Крит. провалов», «Состояний» и «Дикой магии» убраны вводные `.ref-intro` про бросок d20/d100 и подсказка нажатия.
- **Классы (`classes-data.js`, 14):** `{ id, name, nameEn, source, descriptionHtml, coreTraits: [{label,value}], coreTraitsTitle, hitDie, primaryAbility, becoming: {title, sections:[{title,html}]}, tableHtml, extras: [{id,title,html}], features: [{level,name,nameEn?,html}], subclasses: [{name, code, descriptionHtml, features:[...]}] }`. Вкладка «Классы»: без поиска; плитки 4 в ряд только с русским/английским названием; при выборе класса остальные скрываются, сверху `← Назад`. В шапке класса — кнопки подклассов `.class-subclass-btn` (`data-ref-class-subclass="<index>"`; повторный клик снимает выбор), выбор хранится в `classSubclass[classId]`. При выбранном подклассе его описание выводится отдельным `details`, а умения подкласса встраиваются по уровням (3/5/6/9/10/14/15 и т.д.) вместо базовых заглушек «Подкласс …»/«Умение подкласса»; состав и порядок задаёт `getClassDisplayFeatures`. Внутри класса все разделы (`Описание`, `Ключевые атрибуты`, `Получение первого уровня`, `Таблица умений`, доп. разделы `extras` вроде «Схемы магических предметов» у Артефактора, «Приёмы» у Воина, «Воззвания» у Колдуна, «Метамагия»/«Дикая магия» у Чародея, «Снаряжение» у Кулачника, «World of Warcraft» у Монаха, и каждое классовое умение) — сворачиваемые `<details class="ref-details">`; внизу общий пул подклассов в виде сворачиваемых `details.class-subclass-pool`. Парсер: `div.multiforo-holder > div.multiforo`; `data-page="body"` — основной блок, `data-page="lore"`/`caption="Описание"` — `descriptionHtml`, остальные содержательные `data-page` (кроме `subclasses/comments/gallery`) — `extras` (для `replicaes` заголовок «Схемы магических предметов»); `div.class__feature`, `div.class__subclass__holder` / `div.class__subclass__feature`; ячейки таблицы собираются вручную с `colspan/rowspan`, `.short` удаляются, `.class__class-table__level-bag` заменяются списком умений уровня.
- **Виды (`species-data.js`, 25):** `{ id, name, nameEn, source, params: [{label,value}], creatureType, size, speed, features: [{name,nameEn?,html}], variants: [{name, features, html?}], descriptionHtml }`. У эльфа (5 вариантов), гнома (2), тифлинга (3), свояка (2) особенности лежат в `div.multiforo-holder > div.multiforo[caption]` — сохраняются в `variants`. Вкладка «Виды»: поиск по названию, горизонтальные секции по источникам (`.ref-group-title`, порядок как у предысторий; составной источник `Ravenloft: The Horrors Within, Astarion's Book of Hungers` группируется по первому — Ravenloft), плитки 4 в ряд только с русским/английским названием; клик открывает детальную карточку (параметры, особенности/варианты, описание).
- **Снаряжение (`equipment-data.js`, 197):** `EQUIPMENT_GROUPS` — 14 групп в порядке сайта; `EQUIPMENT_WEAPON_PROPERTIES` (9), `EQUIPMENT_WEAPON_MASTERIES` (8), `EQUIPMENT_ARMOR_CATEGORIES` (4), `EQUIPMENT_CRAFTING_TOOLS` (20 используемых инструментов); `EQUIPMENT`: `{ id, name, nameEn, source, group, typeLine, stats: [{label,value}], features: [{name,html}], descriptionHtml, kind, damageType, weaponProperties, weaponMastery, armorCategory, craftingTools }`. Вкладка «Снаряжение»: поиск + мультифильтры «Категория», «Свойство оружия» (`weaponProperties`), «Свойство мастерства» (`weaponMastery`), «Категория доспеха» (`armorCategory`), «Инструменты» (`craftingTools` — показывает предметы, которые крафтит выбранный инструмент; для этого в данные записаны `crafting_tools` из `window.filterItems`); список группируется под горизонтальными заголовками `.ref-group-title` (как на сайте днд.су); строка — название, `typeLine · стоимость`, бейдж стоимости; раскрытие — источник, характеристики, свойства/мастерство, описание. 4 обзорные карточки (`203 Боеприпасы`, `205 Магическая фокусировка`, `229 Друидическая фокусировка`, `233 Священный символ`) без `stats` — только `descriptionHtml`/таблица. Парсер: `equipment.html` (группы `.list-group` + `data-letter`, `window.filterItems`) и карточки `ul.params.params-items` (`size-type-alignment`, `strong`-строки, `.article-body__feature-name`, `li.subsection.desc`).
- **Черты:** `feats-data.js` — 206 черт с `next.dnd.su/feats/`; `FEAT_CATEGORIES` (origin/general/fighting/epic/dragonmark/dark_gift), `FEAT_PROFICIENCIES` (из `filter_proficiency`), `FEAT_REQUIREMENTS` (из `filter_requires`), у записей `abilities`, `proficiencies`, `requirements`, `prerequisite` из `li.feat__subtitle`, `repeatable` по тексту. Вкладка «Черты»: поиск, фильтр категории, мультифильтры «Характеристика» (`abilities`), «Владения» (`proficiencies`), «Требования» (`requirements`), сортировка (`listSort.feats`, `SORT_OPTIONS.feats`: Название/Категория/Характеристика, стрелка ↑/↓); список разделён горизонтальными заголовками категорий в порядке `FEAT_CATEGORIES`, плитки 3 в ряд только с названиями (без тегов категорий), клик открывает детальную карточку с источником, категорией, требованием, характеристиками, повторяемостью и HTML.
- **Предыстории:** `backgrounds-data.js` — 70 предысторий с `next.dnd.su/backgrounds/` (7 источников) + `BACKGROUND_SKILLS`, `BACKGROUND_TOOLS`, `BACKGROUND_FEATS` (опции только используемых значений + синтетические «Ремесленные инструменты» и «Черта Тёмного дара»). Поля предыстории: `abilities/feat/skills/tool/equipment` (текст из `ul.params.params-backgrounds`), `skillsList/toolsList/featList` (массивы для фильтров из `window.filterItems` с запасным разбором текста), `html` из `li.background__description`. Вкладка «Предыстории»: сверху сворачиваемая кнопка «Основные правила предысторий» (`.ref-rules-toggle`, текст `BACKGROUND_RULES_HTML` — что дают характеристики, черта, навыки, инструмент и снаряжение), поиск, фильтр «Характеристика» и мультифильтры «Навыки», «Черта», «Инструмент»; горизонтальные секции по источникам в порядке `SOURCE_ORDER` (Player's Handbook 2024, Arcana Unleashed, Eberron: Forge of the Artificer, Forgotten Realms: Heroes of Faerun, Ravenloft: The Horrors Within, Astarion's Book of Hungers, Lorwyn: First Light), плитки 3 в ряд только с названиями; клик открывает детальную карточку.
- **Круг. закл. (`spellcircles-data.js`):** `SPELLCIRCLES_HTML` — очищенный фрагмент статьи `next.dnd.su/mechanics/spellcasting` от `h3 «Круговое заклинательство»` до следующего `h3` (подзаголовки h4/h5, таблица продления, врезки `blockquote`, списки). Вкладка рендерит `<div class="ref-article">` без поиска; стили `.ref-article` в `style.css`. `Игровые механики` остаются заглушкой.
- **Парсинг новых разделов:** временный Python + BeautifulSoup в `C:\Users\anato\AppData\Local\Temp\opencode\refparse\` (`fetch_refs.py` — 512 карточек: 14 классов, 25 видов, 70 предысторий, 206 черт, 197 снаряжения; загрузка последовательная, пауза 1–3 с + пауза 10–15 с каждые 100, кеш; `build_refs.py` — генераторы `classes-data.js`, `species-data.js`, `backgrounds-data.js`, `feats-data.js`, `equipment-data.js`, `spellcircles-data.js`). HTML чистится тем же подходом, что и бестиарий: `span.article-body__feature-name` → `strong`, ссылки/спаны разворачиваются, `sup`/svg/скрипты/комментарии удаляются, разрешены `p/ul/ol/li/table/tr/th/td/h3/h4/h5/strong/em/br/hr/blockquote`.
- **Фильтр «Источник» убран из всех разделов** (черты/предыстории/заклинания/предметы) и не добавляется; поле `source` в данных остаётся и выводится в раскрытой карточке.
- **Две редакции dnd.su (правило для всех парсингов):** основная база — `next.dnd.su` (2024), дополнительная — `5e14.dnd.su` (2014, `5e`). В `spells-data.js` и `items-data.js` попадают все уникальные записи обеих баз: записи 2024 идут без поля `edition`; записи только из базы 2014 получают `edition: '5e'` и показываются с маленьким бейджем «5e» (`.ref-edition-badge`). Дубли по английскому названию (`nameEn`, без учёта регистра и апострофов) не добавляются — остаётся версия 2024. Это правило применять и к будущим разделам/парсингам. **Исключение — бестиарий:** по решению пользователя хранятся все карточки обеих редакций (с `edition: '2024'` / `'2014'`, бейджами и фильтром «Редакция»), включая повторы названий между редакциями и именных НИП.
- **Заклинания и магические предметы: мультивыбор в каждом фильтре** — компонент `.ref-ms` (`<details>` со списком чекбоксов `data-ref-filter`, состояние фильтра — массив выбранных значений, пустой массив = без ограничения). Внутри одного фильтра значения объединяются по «ИЛИ», между фильтрами — по «И». У заклинаний фильтры: круг, школа, класс, концентрация, ритуал, время сотворения, спасбросок, область; у предметов: тип, редкость, классы, настройка, оружие, доспех, инструмент. Поиск идёт по русскому `name` и английскому `nameEn`; английское название показывается рядом с русским.
- Черты/предыстории: базово заполнены 17 черт и 4 предыстории из PHB 2024 (SRD 5.2, CC-BY-4.0), внизу вкладок выводится обязательная атрибуция `SRD_ATTRIBUTION`.
- Заклинания: всего 651 = 514 из базы 2024 (next.dnd.su) + 137 только из базы 2014 (`edition: '5e'`: Xanathar/Elemental Evil, Tasha/SCAG, Wildemount, Fizban, Acquisitions Inc., Strixhaven, AL00-06, Book of Many Things, IDRF, Spelljammer, Planescape, Ravnica, а также старые `Branding Smite` и `Feeblemind`). Русские названия и описания, английское название в `nameEn`, HTML очищен до `<p>/<ul>/<table>/<h4>/<strong>/<em>/<br>`. Источники 2024: PHB 2024 (391), World of Warcraft (70), Arcana Unleashed (33), Forgotten Realms: Heroes of Faerûn (19), Eberron: Forge of the Artificer (1); у помеченных на сайте SRD-заклинаний `sourceDetail: 'SRD 5.2.1'`. В `SPELL_CLASSES` 18 классов: 9 стандартных (включая Артефактора) и 9 WoW-классов с суффиксом «(WoW)». Доп. поля для фильтров: `castTimeTypes` (`action/bonus/reaction/minute/hour`; у 5e `bonus_action` нормализован в `bonus`), `saveThrows` (`sStr..sCha`), `areas` (`aoe/cone/cube/line/sphere/cylinder/emanation`); у записей 5e `saveThrows`/`areas` пустые (в старой базе этих метаданных не было). Списки опций — `SPELL_CAST_TIMES`, `SPELL_SAVE_THROWS`, `SPELL_AREAS`.
- Магические предметы: всего 1207 = 602 из базы 2024 (DMG 2024 — 471, Arcana Unleashed — 47, World of Warcraft — 36, Arcana Unleashed: Deadfall — 14, Forgotten Realms: Adventures in Faerûn — 12, Eberron: Forge of the Artificer — 9, Netheril's Fall — 8, Forgotten Realms: Heroes of Faerûn — 3, PHB 2024 — 1, Ravenloft: The Horrors Within — 1) + 605 только из базы 2014 (`edition: '5e'`, 2014-книги и приключения; 52 источника). Поля: `type` (10 типов; у 5e `Доспех (щит)` определяется как `shield`), `rarity` (8 значений, включая `none` — «Не имеет редкости», встречается у 5e), `attunement` (`required/not_required`), `classes` (13 стандартных классов), `weapons` (43 вида), `armors` (13 видов), `tools` (10 инструментов), `typeLine`, `price?`, `html`. У записей 5e `classes/weapons/armors/tools` пустые — старая база не отдаёт эти фильтры; заполнены `type/rarity/attunement`. Дубли slug (`potion-of-healing` и др.) и 5e-коллизии разведены числовым/`5e-` префиксом id. При слиянии пропускаются 5e-записи, у которых `nameEn` совпадает с записью 2024 или предыдущей 5e-записью.
- Бестиарий: всего 3630 карточек = 755 из базы 2024 (`next.dnd.su/bestiary/`, `window.LIST.cards`) + 2875 из базы 2014 (`5e14.dnd.su/piece/bestiary/index-list/?content=multiverse`, HTML-чанки + `window.filterItems`). У всех записей `edition: '2024' | '2014'`, `source`, `unique`, канонические `size`, `type`, `cr` (строка, у 40 объектов/приключенческих карт 2014 CR пустой), `habitats`, `treasures` (только 2024; у 2014 метаданных сокровищ нет), `languages` (коды языков + `99999` = нет языка), `speeds` / `noSpeeds` (`walk/swim/fly/climb/burrow`), `stats` (typeLine, ac/acText, initiative/initiativePassive, hp/hpFormula или hpText, speedText, speedDetails, abilities, saves, skills, урон/иммунитеты/состояния, senses/passivePerception, languagesText, crText, xp, pb, habitatText/treasureText/equipmentText) и `sections` (`[{ title, items: [{ name, nameEn?, html }] }]` — каждый пункт «Особенностей/Действий/…» отдельным объектом для будущих кнопок бросков; HTML очищен до `<p>/<ul>/<ol>/<li>/<table>/<tr>/<th>/<td>/<h3>/<h4>/<h5>/<strong>/<em>/<b>/<i>/<br>`, ссылки/спаны развёрнуты в текст, `sup`-подсказки и svg удалены). UI: 10 мультифильтров (редакция, размер, тип, опасность, среда обитания, сокровища, именной НИП, языки, скорость) + поиск по `name`/`nameEn`; тело карточки рендерится лениво при первом раскрытии (`data-bestiary-body`), поиск с дебаунсом 180 мс, данные грузятся динамическим импортом. Статблок 2014-карточек: `ul.params > li.subsection.desc > h3.subsection-title`, способности `div.stat[title]`, параграфы с названием в первом `<strong>/<em>`, заканчивающемся точкой; у 2024 — `li.article-body__monster__section`, `stat-pair`, `span.article-body__monster-attack__name` / `article-body__feature-name`; у 2024 источники — только `span.source-plaque` (ссылки-плашки 2014 не считаются источником).
- Классы: `DND_CLASSES` (13 стандартных) + `HOMEBREW_CLASSES` (`Сородич`), в select отделены disabled-опцией `CLASS_SEPARATOR` (вертикальные черты + «Хоумбрю»).
- «Бизнес» — заглушка «Раздел в разработке 🛠️».
- `travel-data.js` сгенерирован из Excel/PDF — руками не редактировать.

## 5. Стиль кода и соглашения

- 2 пробела, точки с запятой, одинарные кавычки; шаблонные строки для HTML.
- Заголовки файлов/секций: `/* ==== ... ==== */` с русским названием.
- Идентификаторы — camelCase на английском; модули-транслит (`sostav.js`, `sklad.js`, `torgovcy.js`, `stoila.js`, `personaj.js`, `dialogi.js`); русские строки — значения домена.
- Доступ к DOM: `$ = id => document.getElementById(id)`; префиксы ID: `cc-` (карточка), `personaj-`, `wh-`, `tr-`, `enc-`, `stoila-`/`equip-`, `mission-`, `progress-`, `music-`.
- Экранирование пользовательских строк: `escapeHtml`, `escapeAttr`, `cssEscape`.
- Рендер разделов — перезапись `innerHTML` + обработчики; для `progression.js` — делегирование событий на `#progress-root`. После изменений — `persist()`.
- Модалки — `.modal-overlay` > `.modal`, кнопка `[data-close]`; фон и `[data-close]` закрываются в `main.js` (кроме `#modal-character-card` — через `requestCloseCharacterCard()`).
- Кнопки: базовый стиль; модификаторы `secondary`, `danger`, `warn`, `success-btn`, `small`.
- CSS-переменные: `--bg`, `--panel`, `--panel-2`, `--border`, `--text`, `--text-dim`, `--accent`, `--accent-hover`, `--error`, `--success`, `--warning`, `--gold`, `--fired`.
- Секции `style.css` идут блоками-комментариями; новые стили добавлять в конец или в соответствующий блок, не ломая существующие правила.

## 6. Известные проблемы и ограничения

- Нет автотестов/линтера/CI — проверка вручную через локальный HTTP-сервер и браузер.
- `loadState()` стал мягче: чинит encounter отдельно; при полностью битом JSON/корневых полях возвращает `defaultState()` без уведомления.
- Дубли/наследие: `getPlayers()` в `sostav.js` vs `getActivePlayers()` в `core.js`; `showError` продублирован в `main.js`, `bank.js`, `sklad.js`, `torgovcy.js`; старые поля `action`/`bonus` в бойцах и `expanded` у участников не используются.
- В `encounter.js` остаются старые особенности: `applyDamage` авто-снимает концентрацию при недееспособности; `applyHeal` может поднять `dead`-игрока; HP бойцов в энкаунтере — отдельная копия (синхронизируется с карточкой только при сохранении карточки).
- `sostav.js` при увольнении удаляет участника, но счёт в банке остаётся (убирается вручную кнопкой «Убрать»).
- Старые сохранённые инструменты, не входящие в новый список, остаются тегами без категории (нейтральный цвет).
- `travel-data.js` огромный (генерируется); `reference.js` вставляет HTML болезней без экранирования (данные доверенные).
- В `music/` нет mp3-файлов по умолчанию — нужно положить вручную.
- `AGENTS.md` нужно обновлять при значимых изменениях архитектуры/правил/состояния.
- Бестиарий: `bestiary-2014-data.js` ~17 МБ, `bestiary-2024-data.js` ~2.5 МБ — из-за размера грузятся только при открытии вкладки; при первом открытии возможна пауза загрузки. У 2 карточек 2014 нет секций действий (только статблок), у 2 нечисловые хиты (`hpText`), у 20 нет строки скорости, у 40 нет CR; у 2014 нет метаданных сокровищ (фильтр «Сокровища» работает только по 2024).
- Новые разделы (`classes-data.js` ~1 МБ, `species-data.js` ~130 КБ, `backgrounds-data.js` ~90 КБ, `feats-data.js` ~310 КБ, `equipment-data.js` ~210 КБ, `spellcircles-data.js` ~17 КБ) импортируются в `reference.js` статически и увеличивают стартовую загрузку; при необходимости их можно перевести на ленивый `import()` по аналогии с бестиарием.
- Снаряжение: 4 обзорные карточки (`203 Боеприпасы`, `205 Магическая фокусировка`, `229 Друидическая фокусировка`, `233 Священный символ`) не имеют `stats` — только `descriptionHtml` (таблицы/описания). Виды: у эльфа/гнома/тифлинга/свояка особенности вынесены в `variants`, а `features` пуст (это нормально). Черты: `prerequisite` пуст у черт без требований (например, происхождение); `repeatable` определяется по тексту описания (5 черт).

## 7. Правила для будущих агентов

1. Не добавлять сборщик/фреймворки/внешние библиотеки — только статический сайт и нативные ES-модули.
2. Работать напрямую в `main`; после завершения правок **всегда** `git add -A`, `git commit`, `git push origin main`.
3. Новые поля состояния добавлять в `defaultState()` и `loadState()` с мягкой миграцией.
4. Не ломать формулы прокачки, истощения 2024 и пассивной мудрости (см. §4).
5. Пользовательский ввод экранировать; данные `travel-data.js` руками не редактировать.
6. Сохранять существующие соглашения: русский UI, заголовки-секции, префиксы ID/классов, `renderX()` + `initXHandlers()`, `persist()`.
7. После правок проверять сайт через локальный HTTP-сервер (все затронутые модалки/сценарии), затем обновлять `AGENTS.md`, если изменились структура, правила или соглашения.

## 8. Справка для продолжения работы (handoff)

**Где мы остановились:** в «Справочниках» 16 разделов в выпадающем меню-гамбургере: 15 рабочих (Заклинания, Магические предметы, Снаряжение, Безделушки, Бестиарий, Классы, Виды, Черты, Предыстории, Состояния, Болезни, Круг. закл., Погоня, Дикая магия, Крит. провалы) и 1 заглушка («Игровые механики»). Есть поиск (placeholder «Поиск по разделу»), мультифильтры с «Выбрать всё/Очистить», сортировка у заклинаний/предметов/бестиария, внизу — атрибуция SRD 5.2. Загружено: 206 черт (6 категорий), 70 предысторий, 14 классов, 25 видов, 197 предметов снаряжения (14 групп), статья «Круговое заклинательство», 651 заклинание (514 из 2024 + 137 из 2014 с бейджем «5e»), 1207 магических предметов (602 из 2024 + 605 из 2014 с бейджем «5e»), 3630 существ бестиария (755 из 2024 + 2875 из 2014 с бейджами «2024»/«2014» и отдельным фильтром редакции; именных НИП 72 + 808) и 100 безделушек из «Безделушки.docx». Русские названия и описания с dnd.su, английские названия в `nameEn`. Бестиарий хранит структурированные `stats`/`sections` как задел под будущие кнопки бросков атаки/урона/спасбросков и редактирование карточек мастером (запланировано отдельным этапом, пока не реализовано); «Игровые механики» остаются заглушкой.

**Что ждём от пользователя:** дальнейшие пожелания по разделам справочников (например, заполнение «Игровых механик» или добавление материалов, которых нет на dnd.su). Word-документы (.docx) при необходимости тоже можно присылать в чат; источник ставить в поле `source`, `sourceDetail` можно не указывать.

**Куда добавлять данные (схемы):**
- `modules/feats-data.js` → `FEATS`: `{ id, name (рус), nameEn, category: 'origin'|'general'|'fighting'|'epic'|'dragonmark'|'dark_gift', source, prerequisite, repeatable: bool, abilities: [], html }` + `FEAT_CATEGORIES` (6 категорий с русскими подписями). HTML описания: `<p>`, `<ul>`, `<table>`, `<strong>`, `<em>`.
- `modules/backgrounds-data.js` → `BACKGROUNDS`: `{ id, name, nameEn, source, abilities: ['str','dex','con','int','wis','cha' (подмножество)], feat, skills, tool, equipment, html }` (70 записей с next.dnd.su/backgrounds/, отсортированы по названию).
- `modules/classes-data.js` → `CLASSES`: `{ id, name, nameEn, source, descriptionHtml, coreTraits, coreTraitsTitle, hitDie, primaryAbility, becoming, tableHtml, features, subclasses }` (14 классов; схема и парсер — см. §4 «Классы»).
- `modules/species-data.js` → `SPECIES`: `{ id, name, nameEn, source, params, creatureType, size, speed, features, variants, descriptionHtml }` (25 видов; схема и парсер — см. §4 «Виды»).
- `modules/equipment-data.js` → `EQUIPMENT_GROUPS` (14 групп в порядке сайта) и `EQUIPMENT` (197 записей; схема и парсер — см. §4 «Снаряжение»). Парсер: `equipment.html` (`div.grid-4_lg-3_md-2_xs-1.list` — чередование `.list-group` и `.list-item__spell[data-id][data-letter]`, `window.filterItems`), карточки `div.card__category-items`, `ul.params.params-items` (`li.size-type-alignment`, `li > strong` → `stats`, `li.subsection.desc` → `descriptionHtml`, `li` с `.article-body__feature-name` → `features`, `li.card-img__block` пропускается). Строки `stats` — `{ label, value }` (Стоимость, Вес, Урон, Класс защиты, Характеристика, Использование, Изготовление, Контейнер, Количество, Оружие).
- `modules/spellcircles-data.js` → `SPELLCIRCLES_HTML` (фрагмент статьи о круговом заклинательстве; парсер берёт `h3` с «Круговое заклинательство» и следующие за ним узлы до следующего `h3`, `div.article-body__inset`/`.additionalInfo` → `<blockquote>`).
- `modules/spells-data.js` → `SPELLS`: `{ id, name (рус), nameEn (англ), edition?: '5e', source, sourceDetail?, level (0–9, 0 = заговор), school (id из SPELL_SCHOOLS), classes: [id из SPELL_CLASSES], castingTime, range, components, duration, concentration: bool, ritual: bool, castTimeTypes: [], saveThrows: [], areas: [], html }`, плюс `SPELL_CAST_TIMES`, `SPELL_SAVE_THROWS`, `SPELL_AREAS` (опции фильтров). Если появятся новые школы/классы — добавить в `SPELL_SCHOOLS`/`SPELL_CLASSES` (русские подписи). HTML может содержать `<p>`, `<ul>`, `<table>`, `<h4>`, `<strong>`, `<em>`, `<br>`, `<blockquote>`. Парсер заклинаний (временный Python + BeautifulSoup, в репозиторий не входит): 2024 — `next.dnd.su/spells/`, `window.LIST.cards` (514 карточек с `title`, `title_en`, `link`, `level`, `filter_class/school/concentration/ritual/casttime/save_throw/aoe`), `const COMPENDIUM` — карты id; карточка `div.card__category-spells`, метаданные `ul.params > li` (`cast_time`, `range`, `components`, `duration`, `class`, `subclass`), описание `div[itemprop="description"]`, блоки `div[itemprop="spell__higher-levels"]` и `div[itemprop="spell__circle-casting"]`. 2014 — `5e14.dnd.su`: список из `/piece/spells/index-list/` (`window.LIST.cards`, 524 карточки; брать только те, чей `title_en` отсутствует в 2024), детальная страница старая: `ul.params > li` без классов с `<strong>`-подписями («Время накладывания», «Дистанция», «Компоненты», «Длительность»), `filter_class` + `filter_class_tce` (числовые id классов совпадают с 2024), `filter_casttime: 'bonus_action'` → `'bonus'`, `filter_school` 1–8, `source` по коду/плашке; `saveThrows`/`areas` пустые. Компоненты на сайте местами с латинской `C` — нормализуются в кириллицу.
- `modules/items-data.js` → `ITEMS`: `{ id, name (рус), nameEn (англ), edition?: '5e', source, sourceDetail?, type, rarity, attunement, classes: [], weapons: [], armors: [], tools: [], typeLine, price?, html }`, плюс `ITEM_TYPES`, `ITEM_RARITIES`, `ITEM_CLASSES`, `ITEM_ATTUNEMENTS`, `ITEM_WEAPONS`, `ITEM_ARMORS`, `ITEM_TOOLS` (опции фильтров). 2024-парсер `next.dnd.su/items/`: `window.LIST.cards` (602 карточки с `title`, `title_en`, `link`, `filter_type/rarity/classes/attunement/weapons/armors/crafting_tools/source`), `const COMPENDIUM` → `items_filter_url.maps`; карточка `div.card__category-items`, `ul.params.params-items > li` (`size-type-alignment` → `typeLine`, `price`, `subsection desc` с `div[itemprop="description"]`); названия источников вне доверенного списка — из плашки книги (`source-plaque title`). 2014-парсер `5e14.dnd.su/items/`: список — HTML `/piece/items/index-list/` (`div.list-item__spell` с `data-id`, `data-search` вида `Русское,English,` — английское название резать после русского префикса, т.к. внутри бывают запятые; `window.filterItems[id]` → `type/quality/attunement/source`), детальная страница старая: `size-type-alignment`, `price`, `desc`; тип 8 с `(щит)` в `typeLine` → `shield`; `quality` 8 → `rarity: 'none'`; `classes/weapons/armors/tools` у 5e пустые. Скачивание — с паузой 5 с между страницами (`fetch_legacy.py` качает только отсутствующие в 2024 записи 5e14).
- `modules/bestiary-data.js` (ленивый импорт из `reference.js`) → `BESTIARY` (объединённый отсортированный по русскому названию массив), `BESTIARY_EDITIONS/SIZES/TYPES/CHALLENGES/HABITATS/TREASURES/UNIQUE/LANGUAGES/SPEEDS` (опции мультифильтров `{ id, label }`), данные в `bestiary-2024-data.js` (`BESTIARY_2024`) и `bestiary-2014-data.js` (`BESTIARY_2014`). Запись бестиария: `{ id: '2024:<id>' | '2014:<id>', edition, name, nameEn, source, unique, size (строка или массив), type, cr, habitats: [], treasures: [], languages: [], speeds: [], noSpeeds: [], stats: {...}, sections: [{ title, items: [{ name, nameEn?, html }] }] }`. Для будущих бросков парсить `sections[].items` (текст в `html`, имя в `name`); для добавления в энкаунтер использовать `stats.ac/hp/initiative/initiativePassive/abilities/saves` и `id` как стабильный ключ. Парсер бестиария (временный Python + BeautifulSoup, в репозиторий не входит): 2024 — `next.dnd.su/bestiary/` (`window.LIST.cards`, 755 карточек; `COMPENDIUM.bestiary_filter_url.maps` даёт коды размеров/типов/CR/сред/сокровищ, `data-list` у фильтров — подписи; карточка `div.card__category-bestiary`, `ul.params.params-bestiary`, `li.article-body__monster__section`); 2014 — `5e14.dnd.su/piece/bestiary/index-list/?content=multiverse` (2875 карточек, `window.filterItems` с `size/type/danger/npc/languages/environment/source/speed_applied/speed_lacking`; в `data-search` бывают неэкранированные апострофы — парсить до `' data-id='`; карточка `ul.params`, `li.subsection.desc`, `div.stat`, `li.strong`). Скачивание карточек — последовательно, случайная пауза 1–3 с + пауза 10–15 с каждые 100 карточек, кеш в temp и продолжение с места обрыва; 3630 карточек заняли ~2.5 ч.
- `modules/dnd-sources.js` → `DND_SOURCES` (справочный список источников; фильтра по источнику в UI нет) и `SRD_ATTRIBUTION`.

**Как парсить Word-документы (проверенный способ):** `.docx` — это zip; текст в `word/document.xml` (`w:p`, `w:t`, `w:br`, `w:tbl`, `w:tr`, `w:tc`). Для сохранения оформления смотреть `w:pPr/w:numPr` (маркированные списки), `w:pPr/w:pStyle`, у `w:r` смотреть `w:rPr/w:b` (жирный) и `w:rPr/w:i` (курсив). Полезно писать Python-скрипт-генератор в `C:\Users\anato\AppData\Local\Temp\opencode\` (в репозиторий его можно не коммитить) и генерировать готовый JS-файл данных. Для проверки: локальный HTTP-сервер (`python -m http.server`), браузер, вкладки «Справочники» → поиск/фильтры/раскрытие.

**Важные ограничения:** можно использовать SRD 5.2 (открытый, с атрибуцией), материалы, присланные пользователем из его книг, и данные с dnd.su (там публикуется SRD). Атрибуцию `SRD_ATTRIBUTION` оставлять на вкладках, где есть SRD-контент. После правок: проверить в браузере, обновить `AGENTS.md` при изменениях, `git add -A && git commit && git push origin main`.
