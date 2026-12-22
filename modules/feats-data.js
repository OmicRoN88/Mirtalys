/* ============================================================
   FEATS-DATA.JS — Черты D&D 2024
   Базовое наполнение: PHB 2024 (открытая часть из SRD 5.2, CC-BY-4.0).
   Остальные источники добавляются сюда же (Word-документы мастеров).
   ============================================================ */

export const FEAT_CATEGORIES = [
  { id: 'origin', label: 'Происхождение' },
  { id: 'general', label: 'Общая' },
  { id: 'fighting', label: 'Боевой стиль' },
  { id: 'epic', label: 'Эпический дар' }
];

export const FEATS = [
  {
    id: 'alert',
    name: 'Бдительность',
    nameEn: 'Alert',
    category: 'origin',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: '',
    repeatable: false,
    abilities: [],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Владение инициативой.</strong> Когда вы совершаете бросок Инициативы, вы можете добавить к нему ваш Бонус мастерства.</li>
        <li><strong>Обмен инициативой.</strong> Сразу после броска Инициативы вы можете обменяться значениями Инициативы с одним согласным союзником в том же бою. Вы не можете совершить этот обмен, если у вас или у союзника есть состояние «Недееспособный».</li>
      </ul>`
  },
  {
    id: 'magic-initiate',
    name: 'Посвящённый в магию',
    nameEn: 'Magic Initiate',
    category: 'origin',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: '',
    repeatable: true,
    abilities: [],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Два заговора.</strong> Вы изучаете два заговора на ваш выбор из списка заклинаний Жреца, Друида или Волшебника. Интеллект, Мудрость или Харизма является вашей базовой характеристикой для заклинаний этой черты (выберите при получении черты).</li>
        <li><strong>Заклинание 1 уровня.</strong> Выберите одно заклинание 1 уровня из того же списка, что и для заговоров. Оно всегда у вас подготовлено. Вы можете сотворить его один раз без ячейки заклинаний и восстанавливаете эту возможность после завершения Длинного отдыха. Также вы можете сотворять его, используя имеющиеся ячейки заклинаний.</li>
        <li><strong>Смена заклинаний.</strong> Каждый раз, когда вы получаете новый уровень, вы можете заменить одно из выбранных заклинаний этой черты на другое заклинание того же уровня из выбранного списка.</li>
        <li><strong>Повторяемая.</strong> Черту можно брать несколько раз, но каждый раз нужно выбирать другой список заклинаний.</li>
      </ul>`
  },
  {
    id: 'savage-attacker',
    name: 'Свирепый атакующий',
    nameEn: 'Savage Attacker',
    category: 'origin',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: '',
    repeatable: false,
    abilities: [],
    html: `<p>Вы обучены наносить особенно разрушительные удары. Один раз за ход, когда вы попадаете по цели оружием, вы можете бросить кости урона оружия дважды и использовать любой из результатов против цели.</p>`
  },
  {
    id: 'skilled',
    name: 'Умелый',
    nameEn: 'Skilled',
    category: 'origin',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: '',
    repeatable: true,
    abilities: [],
    html: `<p>Вы получаете владение любой комбинацией из трёх навыков или инструментов на ваш выбор.</p>
      <p><strong>Повторяемая.</strong> Черту можно брать несколько раз.</p>`
  },
  {
    id: 'ability-score-improvement',
    name: 'Улучшение характеристик',
    nameEn: 'Ability Score Improvement',
    category: 'general',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 4+',
    repeatable: true,
    abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    html: `<p>Увеличьте одну характеристику на ваш выбор на 2 или две характеристики на ваш выбор на 1. Эта черта не может увеличить характеристику выше 20.</p>
      <p><strong>Повторяемая.</strong> Черту можно брать несколько раз.</p>`
  },
  {
    id: 'grappler',
    name: 'Борец',
    nameEn: 'Grappler',
    category: 'general',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 4+, Сила или Ловкость 13+',
    repeatable: false,
    abilities: ['str', 'dex'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте Силу или Ловкость на 1, но не выше 20.</li>
        <li><strong>Удар и захват.</strong> Когда вы попадаете по существу безоружным ударом в рамках действия «Атака» в свой ход, вы можете одновременно использовать варианты «Урон» и «Захват». Это преимущество можно использовать только один раз за ход.</li>
        <li><strong>Преимущество в атаке.</strong> Вы получаете Преимущество на броски атаки по существу, которое удерживаете в захвате.</li>
        <li><strong>Быстрый борец.</strong> Вам не нужно тратить дополнительное перемещение, чтобы переместить схваченное вами существо, если оно вашего размера или меньше.</li>
      </ul>`
  },
  {
    id: 'archery',
    name: 'Стрельба из лука',
    nameEn: 'Archery',
    category: 'fighting',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Умение «Боевой стиль»',
    repeatable: false,
    abilities: [],
    html: `<p>Вы получаете бонус +2 к броскам атаки, которые совершаете дальнобойным оружием.</p>`
  },
  {
    id: 'defense',
    name: 'Оборона',
    nameEn: 'Defense',
    category: 'fighting',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Умение «Боевой стиль»',
    repeatable: false,
    abilities: [],
    html: `<p>Пока вы носите лёгкий, средний или тяжёлый доспех, вы получаете бонус +1 к Классу Доспеха (КД).</p>`
  },
  {
    id: 'great-weapon-fighting',
    name: 'Сражение двуручным оружием',
    nameEn: 'Great Weapon Fighting',
    category: 'fighting',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Умение «Боевой стиль»',
    repeatable: false,
    abilities: [],
    html: `<p>Когда вы бросаете кости урона для атаки оружием ближнего боя, которое держите двумя руками, вы можете считать любую 1 или 2 на кости урона за 3. Оружие должно иметь свойство «Двуручное» или «Универсальное», чтобы получить это преимущество.</p>`
  },
  {
    id: 'two-weapon-fighting',
    name: 'Сражение двумя оружиями',
    nameEn: 'Two-Weapon Fighting',
    category: 'fighting',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Умение «Боевой стиль»',
    repeatable: false,
    abilities: [],
    html: `<p>Когда вы совершаете дополнительную атаку в результате использования оружия со свойством «Лёгкое», вы можете добавить модификатор своей характеристики к урону этой атаки, если ещё не добавляете его.</p>`
  },
  {
    id: 'boon-of-combat-prowess',
    name: 'Дар боевого мастерства',
    nameEn: 'Boon of Combat Prowess',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+',
    repeatable: false,
    abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте одну характеристику на ваш выбор на 1, но не выше 30.</li>
        <li><strong>Безупречный прицел.</strong> Когда вы промахиваетесь броском атаки, вы можете вместо этого попасть. После использования этого преимущества вы не можете использовать его снова до начала вашего следующего хода.</li>
      </ul>`
  },
  {
    id: 'boon-of-dimensional-travel',
    name: 'Дар путешествий между измерениями',
    nameEn: 'Boon of Dimensional Travel',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+',
    repeatable: false,
    abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте одну характеристику на ваш выбор на 1, но не выше 30.</li>
        <li><strong>Шаг сквозь пространство.</strong> Сразу после действия «Атака» или «Магия» вы можете телепортироваться на расстояние до 30 футов в свободное пространство, которое видите.</li>
      </ul>`
  },
  {
    id: 'boon-of-fate',
    name: 'Дар судьбы',
    nameEn: 'Boon of Fate',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+',
    repeatable: false,
    abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте одну характеристику на ваш выбор на 1, но не выше 30.</li>
        <li><strong>Изменить судьбу.</strong> Когда вы или другое существо в пределах 60 футов от вас преуспевает или проваливает проверку к20, вы можете бросить 2к4 и применить выпавшую сумму как бонус или штраф к результату к20. После использования этого преимущества вы не можете использовать его снова, пока не бросите Инициативу или не завершите Короткий или Длинный отдых.</li>
      </ul>`
  },
  {
    id: 'boon-of-irresistible-offense',
    name: 'Дар неотразимого натиска',
    nameEn: 'Boon of Irresistible Offense',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+',
    repeatable: false,
    abilities: ['str', 'dex'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте Силу или Ловкость на 1, но не выше 30.</li>
        <li><strong>Пробитие защиты.</strong> Дробящий, колющий и рубящий урон, который вы наносите, всегда игнорирует Сопротивление.</li>
        <li><strong>Сокрушительный удар.</strong> Когда вы выбрасываете 20 на к20 для броска атаки, вы можете нанести цели дополнительный урон, равный значению характеристики, увеличенной этой чертой. Тип дополнительного урона совпадает с типом атаки.</li>
      </ul>`
  },
  {
    id: 'boon-of-spell-recall',
    name: 'Дар возврата заклинаний',
    nameEn: 'Boon of Spell Recall',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+, умение «Использование заклинаний»',
    repeatable: false,
    abilities: ['int', 'wis', 'cha'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте Интеллект, Мудрость или Харизму на 1, но не выше 30.</li>
        <li><strong>Бесплатное сотворение.</strong> Когда вы сотворяете заклинание с помощью ячейки 1–4 уровня, бросьте 1к4. Если выпавшее число совпадает с уровнем ячейки, она не расходуется.</li>
      </ul>`
  },
  {
    id: 'boon-of-the-night-spirit',
    name: 'Дар ночного духа',
    nameEn: 'Boon of the Night Spirit',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+',
    repeatable: false,
    abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте одну характеристику на ваш выбор на 1, но не выше 30.</li>
        <li><strong>Слияние с тенями.</strong> Находясь в тусклом свете или темноте, вы можете действием «Бонусное действие» дать себе состояние «Невидимый». Состояние сразу заканчивается, когда вы совершаете действие, Бонусное действие или Реакцию.</li>
        <li><strong>Теневая форма.</strong> Находясь в тусклом свете или темноте, вы получаете Сопротивление всем видам урона, кроме психического и излучения.</li>
      </ul>`
  },
  {
    id: 'boon-of-truesight',
    name: 'Дар истинного зрения',
    nameEn: 'Boon of Truesight',
    category: 'epic',
    source: 'PHB 2024',
    sourceDetail: 'SRD 5.2',
    prerequisite: 'Уровень 19+',
    repeatable: false,
    abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    html: `<p>Вы получаете следующие преимущества.</p>
      <ul class="ref-effect-list">
        <li><strong>Повышение характеристики.</strong> Увеличьте одну характеристику на ваш выбор на 1, но не выше 30.</li>
        <li><strong>Истинное зрение.</strong> Вы обладаете Истинным зрением в радиусе 60 футов.</li>
      </ul>`
  }
];
