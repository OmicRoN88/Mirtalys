# AGENTS.md — Паспорт проекта «Мирталис»

Краткая карта для будущих агентов. Составлено по состоянию рабочей копии (декабрь 2026).
Ничего в коде не исправлялось — только описание.

## 1. Что это

Браузерный сайт-инструмент для D&D-кампании в мире **Мирталис**, гильдия **«Клинки Зари»**.
Чистый ванильный JavaScript с ES-модулями: **без сборщика, без package.json, без фреймворков и зависимостей**.
Весь UI на русском языке. Данные хранятся в `localStorage` под ключом `mirtalis_state_v1`.

Запуск: только через статический HTTP-сервер (например, `python -m http.server 8123` → `http://127.0.0.1:8123/`).
Открытие `index.html` как `file://` не подойдёт — браузер заблокирует ES-модули.
Git-репозиторий: ветка `main`, origin `https://github.com/OmicRoN88/Mirtalys.git`.

## 2. Структура файлов и импорты

```
index.html        разметка всех модалок, топбар, главное меню; подключает style.css и main.js (type="module")
style.css         все стили (~1320 строк), один файл, секции по разделам
main.js           точка входа: открытие/закрытие модалок, init*Handlers(), window.__* мосты
AGENTS.md         этот файл
modules/
  core.js            состояние, localStorage, $, форматтеры, экранирование, константы
  date.js            дата/время, день недели, сезоны, обработчики модалки «Дата»
  dialogi.js         кастомные showConfirm / showPrompt
  sostav.js          «Состав»: игроки и НИП, карточка персонажа, увольнение
  bank.js            «Банк»: счета, общие доходы/траты, регулярные расходы, история
  sklad.js           «Склад»: позиции, категории, фильтр
  torgovcy.js        «Торговцы»: карточки, репутация, фильтры по городу/категории
  missions.js        «Миссии»: предложенные/принятые, сроки, просрочка
  stoila.js          «Стойла»: животные/транспорт, корм, снаряжение (busy)
  personaj.js        «Персонаж»: создание игрока
  travel.js          «Путешествие»: генератор событий, погоды, лута, ловушек
  travel-data.js     сгенерированная база путешествий (~0.86 МБ, 63 строки)
  encounter.js       «Энкаунтер»: боевой трекер (инициатива, HP, состояния, логи)
  reference.js       «Справочники»: ленивая модалка, вкладки, сейчас только «Болезни»
  diseases-data.js   справочник болезней: 20 записей { name, html } + DISEASES_INTRO
```

### Карта импортов

| Файл | Импортирует из |
|---|---|
| `main.js` | `core.js`; `date.js`; `sostav.js`; `bank.js`; `sklad.js`; `torgovcy.js`; `missions.js`; `stoila.js`; `personaj.js`; `travel.js`; `encounter.js`; `reference.js` |
| `core.js` | — (корень) |
| `date.js` | `core.js` |
| `dialogi.js` | `core.js` |
| `sostav.js` | `core.js`, `dialogi.js` |
| `bank.js` | `core.js`, `date.js` (`daysInMonth`), `dialogi.js`, `sostav.js` (`getPlayers`) |
| `sklad.js` | `core.js`, `dialogi.js` |
| `torgovcy.js` | `core.js`, `dialogi.js` |
| `missions.js` | `core.js`, `date.js`, `dialogi.js` |
| `stoila.js` | `core.js`, `dialogi.js`, `date.js` (`absoluteDay`) |
| `personaj.js` | `core.js` |
| `travel.js` | `core.js`, `date.js` (`getSeason`), `travel-data.js` (`import * as DATA`) |
| `travel-data.js` | — (только данные + `getCrBonus`) |
| `encounter.js` | `core.js`, `dialogi.js` |
| `reference.js` | `diseases-data.js` |
| `diseases-data.js` | — (только данные) |

**Битых импортов в текущих файлах нет** — все указанные модули существуют.
`spells-data.js` в репозитории отсутствует, но **нигде и не импортируется** (см. §5).

## 3. Архитектура и поток данных

- Единое хранилище — `state` из `core.js` (загружается `loadState()` при импорте). Все модули мутируют его напрямую и вызывают `persist()` → `saveState(state)`.
- `loadState()` нормализует старую схему (добавляет недостающие массивы/поля, удаляет `member.status`/`statusDate`). **При изменении схемы состояния обязательно дополнять и `defaultState()`, и `loadState()`.**
- `main.js` вешает клики на `.main-menu button[data-modal]` → `openModal(name)` показывает `#modal-<name>` и вызывает рендер нужного раздела (`renderMembers`, `renderBank`, `renderTravel`, …), а для миссий ещё `await checkOverdueMissions()`.
- Закрытие: `.modal-overlay` (клик по фону) и кнопки `[data-close]`; обработчики навешиваются в `main.js` один раз при старте.
- Каждый модуль раздела экспортирует `renderX()` и `initXHandlers()`. Паттерн рендера: полная перезапись `innerHTML` → `querySelectorAll(...)` → навешивание обработчиков заново. После каждого изменения — `persist()` и перерисовка.
- Окно «Справочники» (`reference.js`) создаётся лениво в JS и само добавляет кнопку «Справочники» в `.main-menu` (если меню нет — плавающую кнопку).
- Общение модулей с `main.js`/`core.js` в обход графа импортов идёт через глобальные мосты:
  `window.__renderBank`, `__renderExpenseInfo`, `__renderMissions`, `__checkOverdueMissions`, `__chargeFeed`, `__renderHeader`.
  Например, `date.js` после смены даты вызывает `__renderExpenseInfo`, `__chargeFeed`, `__renderMissions`; `sostav.js`/`personaj.js` — `__renderBank`, `__renderHeader`.
- Календарь: 12 месяцев × 30 дней = 360 дней, `MONTHS` в родительном падеже, день недели считается от `absoluteDay` + смещение 6 (19 февраля 2926 — вторник). `CAMPAIGN_START = { year: 2926, month: 2, day: 19 }`.
- Деньги: `formatMoney()` (округление до десятых, суффикс «ЗМ»), количества — `formatQty()`; доли/лимиты считаются через `roundTenths/floorTenths/ceilTenths`.

## 4. Стиль кода и соглашения

**JS**
- 2 пробела, точки с запятой, в основном одинарные кавычки; шаблонные строки для HTML.
- Заголовки файлов и секций:
  `/* ============================================================ ... */` с именем файла и русским названием раздела.
- Идентификаторы — camelCase на английском (`renderMembers`, `getBankTotal`, `applyDamage`); имена модулей — транслит (`sostav.js`, `sklad.js`, `torgovcy.js`, `stoila.js`, `personaj.js`, `dialogi.js`).
- Русские строки — значения домена: `type: 'Игрок' | 'НИП'`, `category: 'Животное' | 'Транспорт'`, статусы миссий `proposed | active | success | failed`, статусы бойцов `alive | unconscious | stable | dead`, периоды расходов `daily | monthly`.
- `$ = id => document.getElementById(id)` — основной способ доступа к DOM; у многих модулей есть локальная `showError(id, msg)`.
- Экранирование пользовательских строк: `escapeHtml()` (в HTML-текст), `escapeAttr()` (в атрибуты), `cssEscape()` (в `querySelector` по `data-*`). В `travel.js` и `reference.js` данные вставляются как доверенный HTML без экранирования.
- Модалки: префиксы ID по разделам — `cc-` (карточка персонажа), `personaj-`, `wh-` (склад), `tr-` (торговцы), `enc-` (энкаунтер), `stoila-`/`equip-`, `mission-`, `set-*` (дата).
- Кнопки-действия в перерисовываемых списках помечаются `data-*` (`data-accept`, `data-wh-add`, `data-tr-save`, `data-toggle`, `data-set-busy` и т. д.); обработчики ищутся через `querySelectorAll` после рендера.
- Генерация ID новых сущностей: `Date.now() + '_' + Math.random().toString(36).slice(2, 7)` (в `encounter.js` местами `slice(2, 6)`).
- Формат состояния `encounter`: `{ active, round, turnIndex, combatants[], finished, logs, surpriseSide }`; у бойца есть `orderIndex`, `usedRound`, `conditions[]`, `deathSaves`, `lastSaveRound`.

**HTML/CSS**
- Все модалки — в `index.html`: `<div class="modal-overlay" id="modal-<name>" style="display:none;"><div class="modal">…` с кнопкой `<button class="modal-close" data-close>×</button>`.
- Классы кнопок: базовая; модификаторы `secondary`, `danger`, `warn`, `success-btn`, `small`.
- Поля формы: `.row` (сетка), `.field` (`label` + input/select/textarea), ошибки — `<div class="error" id="…-error">`.
- CSS-переменные в `:root`: `--bg`, `--panel`, `--panel-2`, `--border`, `--text`, `--text-dim`, `--accent`, `--accent-hover`, `--error`, `--success`, `--warning`, `--gold`, `--fired`.
- `style.css` разбит на секции комментариями `/* ==== НАЗВАНИЕ ==== */` (ШАПКА, ГЛАВНОЕ МЕНЮ, МОДАЛЬНЫЕ ОКНА, ФОРМЫ, КНОПКИ, СОСТАВ, БАНК, …, СПРАВОЧНИКИ, АДАПТИВНОСТЬ, ДЕСКТОП).
- Префиксы классов по модулям: `mc-*` (карточка участника/миссии), `bp-*` (банк), `wh-*` (склад), `tc-*`/`tr-*` (торговцы), `enc-*` (энкаунтер), `stoila-*`, `feed-*`, `travel-*`, `ref-*`.
- Адаптив: `@media (max-width: 480px)` и `@media (min-width: 1200px)` (увеличенный `html` и `max-width` модалок).
- Часть стилей задаётся inline в разметке и JS (`style="display:none"`, `grid-column: span 2`).

## 5. Известные проблемы и подозрительные места

### 5.1. `spells-data.js` и «сайт не обновляется»
- В текущем коде **нет ни одного импорта `spells-data.js`**. Упоминания только в комментариях `modules/travel.js` (свитки генерируются без списка заклинаний — только круг) и как заглушка вкладки «Заклинания (скоро)» в `modules/reference.js`.
- Локальная проверка через HTTP-сервер: все модули отдают 200, сайт стартует и все модалки открываются без JS-ошибок (единственная 404 — `favicon.ico`).
- Поэтому если на проде ошибка ссылается на `spells-data.js`, вероятная причина — **старая задеплоенная/закешированная версия** `main.js` или другого модуля (или другая ветка), а не текущий исходник. Нужно проверить кеш браузера/GitHub Pages и задеплоенную ревизию. Не возвращать импорт `spells-data.js` без необходимости.

### 5.2. Мёртвый код и неиспользуемые импорты/экспорты
- Неиспользуемые импорты: `date.js` — `DAYS_IN_MONTH`; `encounter.js` — `cssEscape`; `missions.js` — `escapeAttr`, `cssEscape`, `MONTHS`, `daysBetween`; `sklad.js` — `escapeAttr`; `sostav.js` — `escapeAttr`, `cssEscape`.
- `core.js`: `WAREHOUSE_UNITS` не используется (единицы захардкожены в `index.html`); `DAYS_IN_MONTH` дублирует захардкоженное `30` в `daysInMonth()` и `absoluteDay()`; `daysInMonth(month)` игнорирует аргумент.
- `travel-data.js`: не используются `getCrBonus` (логика продублирована инлайном в `travel.js`), `DISEASE_NAMES`, `DISEASE_TREATMENT`, `EXHAUSTION`, `DISEASES` (7 записей простым текстом — дубль справочника болезней).
- `missions.js`: переменная `days` в `addMission()` считывается, но не используется (оставлен комментарий про «не удваивать часы»).
- `main.js`: `window.__checkOverdueMissions` присваивается, но нигде не вызывается — просрочка миссий проверяется только при открытии вкладки «Миссии», не при смене даты.
- `missions.js`: `proposed.sort(sortByRemaining)` сортирует отфильтрованный массив на месте — безопасно, но стоит помнить.
- `stoila.js`: `applyPreset()`/`updateFreeWeight()`/`renderEquipBlock()` — рабочие, но статус «занято» (`busy`) нигде не хранит, к чему именно привязано животное/транспорт.

### 5.3. Дублирование логики
- `getPlayers()` в `sostav.js` полностью дублирует `getActivePlayers()` в `core.js`; `bank.js` импортирует первую, `core.js` внутри использует вторую.
- `bank.js`: блок списания общей траты с игроков (округление вверх, `excess`, `commonExpenseShare`, `unallocatedFunds`, `totals.commonExpense`) продублирован в `commonExpense()` и `payExpenses()`; `renderExpenses()` повторяет расчёт месячной суммы из `getMonthlyExpensesTotal()`.
- `showError(id, msg)` определена четыре раза: в `main.js`, `bank.js`, `sklad.js`, `torgovcy.js`.
- Генерация ID `Date.now() + '_' + …` повторяется в `sostav.js`, `sklad.js`, `torgovcy.js`, `personaj.js`, `missions.js`, `stoila.js`, `encounter.js`.
- `rollD20()` в `encounter.js` дублирует `rollDie(20)` из `travel.js` (при этом `travel.js` не импортируется в `encounter.js`).
- Заполнение `<select>` классами/уровнями `DND_CLASSES`/`DND_LEVELS` продублировано в `personaj.js` и `sostav.js` (`fillClassSelects`).
- Формы создания персонажа (`personaj.js`) и редактирования карточки (`sostav.js`) содержат почти одинаковый набор полей и логику сохранения/валидации.
- Мини-диалоги в `encounter.js` (`showHpDialog`, `showAcDialog`, уведомление о концентрации) собирают разметку `.dialog-overlay/.dialog` вручную вместо переиспользования `dialogi.js`.
- `travel-data.js` и `diseases-data.js` оба экспортируют `DISEASES` с разным содержимым и форматом (7 текстовых записей vs 20 HTML-записей).

### 5.4. Хрупкие места и потенциальные баги
- **Инициализация без проверки DOM.** `initBankHandlers()`, `initSkladHandlers()`, `initTorgovcyHandlers()`, `initMissionsHandlers()`, `initDateHandlers()` вызывают `$('id').addEventListener(...)` без проверки на `null` (в отличие от остальных модулей). Переименование/удаление любого ID в `index.html` уронит `main.js` на старте — и весь сайт перестанет работать.
- **Глобальные мосты `window.__*`** создают неявный порядок инициализации: `date.js` и другие модули молча пропускают вызов, если `main.js` ещё не выставил функцию. Циклические импорты так обходятся, но связи не видны в графе модулей.
- **`loadState()` не валидирует вложенные структуры.** Проверяется только наличие `s.encounter`, но не `encounter.combatants`, `logs`, `deathSaves`, `conditions` и т. п. Старое/повреждённое состояние в `localStorage` может уронить `renderEncounter()` (`enc.combatants.forEach`) или другие разделы; кнопки сброса состояния в UI нет.
- **Боевой трекер:**
  - `applyHeal()` воскрешает игрока со статусом `dead` (`target.status = 'alive'`), а при выводе из `unconscious/stable` добавляет состояние «Опрокинутый».
  - HP/AC бойцов в `state.encounter.combatants` — отдельная копия; изменения в бою не синхронизируются с `state.members` (и наоборот).
  - После `finishEncounter()` (`enc.finished = true`) `nextTurn()` не блокируется — ходы можно продолжать, хотя кнопка меняется на «Логи».
  - Урон в лог пишется как `val` (с учётом сопротивления/спасброска, но с overkill и поглощением THP).
- **Состав/банк:** «Уволить» (`fireMember`) удаляет участника из `state.members`, но не удаляет его счёт из `state.accounts` — обнулённый счёт остаётся в банке как «(не в составе)», пока его вручную не уберут кнопкой «Убрать». `saveCharacterCard()` всегда сбрасывает `m.hp = m.maxHp`.
- **Путешествие:** результат броска не сохраняется в `state` (пропадает при закрытии модалки); `generateCataclysm()` крутит до 200 попыток; `formatEventHTML()` вставляет данные без экранирования (сейчас данные статичные).
- **Справочники:** `renderDiseases()` вставляет `d.html` и `d.name` без экранирования (данные статичные, но при импорте извне — XSS).
- **Дата:** `daysInMonth()` и `absoluteDay()` жёстко завязаны на 30 дней; при смене календаря править нужно в нескольких местах.

### 5.5. Незавершённые задачи
- Раздел «Бизнес» — заглушка в `index.html` (`modal-business`: «Раздел в разработке 🛠️»).
- В «Справочниках» работает только вкладка «Болезни»; «Заклинания», «Состояния», «Погоня», «Черты» помечены `soon: true` и показывают «в подготовке». Данных для заклинаний в репозитории нет.
- Нет тестов, линтера, CI, `package.json`; проверка — только вручную в браузере.
- `travel-data.js` — сгенерированный файл (из `Pars.xlsx` и «Вестмарш.pdf»): **не редактировать вручную**, правки вносить в генератор и перегенерировать.
- В `travel.js` описания событий чистятся эвристикой (`cleanDesc`, `ROLLS_NO_DESC`, `namePrefixRegex`), список исключений и логика свитков/лута неоднократно правились — менять осторожно.

## 6. Правила для будущих агентов

1. Не добавлять сборщик/фреймворки/зависимости — проект должен оставаться статическим набором файлов.
2. Не импортировать несуществующий `spells-data.js`.
3. Любое новое поле состояния добавлять и в `defaultState()`, и в `loadState()` (с мягкой миграцией старых данных).
4. Пользовательский ввод экранировать через `escapeHtml`/`escapeAttr`/`cssEscape`.
5. Сохранять существующие соглашения: русский UI, заголовки-секции, префиксы ID/классов, паттерн `renderX()` + `initXHandlers()`, `persist()` после мутаций.
6. При правках разделов проверять сценарий в браузере через локальный HTTP-сервер (все модалки + основные действия), т. к. автотестов нет.
7. `travel-data.js` руками не править. `AGENTS.md` обновлять при значимых изменениях структуры, состояния или соглашений.
8. После завершения правок коммитить и отправлять изменения в `main` на GitHub (чтобы они попадали на общий сайт GitHub Pages): `git add -A`, `git commit -m "…"`, `git push origin main`. Работать напрямую в `main`, без новых ветвей. Git в этом окружении: `C:\Program Files\Git\bin\git.exe` (или `C:\Program Files\Git\bin\bash.exe`).
