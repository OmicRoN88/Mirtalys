/* ============================================================
   MUSIC-DATA.JS — Плейлисты для ручного музыкального плеера
   ============================================================ */

/*
   ГДЕ ЛЕЖАТ ТРЕКИ:
   Все файлы лежат в папке music/ рядом с index.html, разложенные по папкам-категориям:
       music/Битва/...
       music/Босс, эпичность/...
       music/Весёлая, таверна/...
       music/Грустная, трагедия/...
       music/Напряжение, интрига/...
       music/Страшная, хоррор/...

   КАК МЕНЯТЬ ИМЕНА:
   Имена файлов в массивах ниже — это имена файлов внутри папки music/<Категория>/.
   Чтобы заменить трек — положите новый файл в соответствующую папку и впишите его имя в массив.
   Порядок треков в списке — порядок строк в массиве.
*/

export const MUSIC_FOLDER = 'music/';

export const musicPlaylists = {
  "Битва": [
      "Andrzej Janicki - Riding Towards Tuathan.mp3",
      "Borislav Slavov (Baldur's Gate 3, 2023) - Gather Your Allies!.mp3",
      "Brian Tyler, Assassin's Creed - Assassin's Creed IV Black Flag Main Theme.mp3",
      "Ramin Djawadi (Warcraft) — 02. The Horde [OST Варкрафт] (www.lightaudio.ru).m4a",
      "Ripples in the Sand - Hans Zimmer.mp3"
  ],
  "Босс, эпичность": [
      "Benjamin Wallfisch - Lord Raiden.mp3",
      "Hans Zimmer & John Powell - 16. Oogway Ascends (OST-HD_ Kung Fu Panda Кунг-Фу панда) Official 2008 (Vk.Com OstHD).mp3",
      "Pentakill - Pentakill - Blade of the Ruined King.mp3",
      "Samuel Kim Music - Awaken (Pillar Men Theme) but it's EPIC VERSION.mp3",
      "SiM - The Rumbling (Instrumental) SiM.mp3"
  ],
  "Весёлая, таверна": [
      "Borislav Slavov (Baldur's Gate 3, 2023) - Bard Dance.mp3",
      "Lipps, Inc. - Funkytown (hitmos.fm).mp3",
      "Swing City Giants - Run Llama Run (instrumental) (1).mp3",
      "Swing City Giants - Run Llama Run (instrumental).mp3",
      "Tiny Tim - Livin' in the Sunlight, Lovin' in the Moon Light.mp3"
  ],
  "Грустная, трагедия": [
      "Borislav Slavov (Baldur's Gate 3, 2023) - Down By The River.mp3",
      "BrunuhVille – Moonlight Lullaby (audiobandit.net).mp3",
      "Gustavo Santaolalla (THE LAST OF US) - All Gone (Aftermath).mp3",
      "Gustavo Santaolalla - The Last of Us.mp3",
      "Hans Zimmer - Interstellar - Cornfield Chase (OST Interstellar).mp3"
  ],
  "Напряжение, интрига": [
      "Gareth Coker - The Overseer.mp3",
      "Nick Arundel(Batman_ Arkham City) - Have You Got My Location.mp3",
      "Nox Arcana - Winter Spell.mp3",
      "Rotting Christ - Χ Ξ Σ (666).mp3",
      "Scott Benson Band - Requiem for a Dream.mp3"
  ],
  "Страшная, хоррор": [
      "Akira Yamaoka (Silent Hill 2 OST 2001) - Silent Heaven.mp3",
      "Ithildin - He Hated Dark, But He Hated Light More.mp3",
      "Samuel Laflamme - 03 I Am the Chorus of Screams! (Outlast II 2 OST).mp3",
      "Shadow's Symphony - The Bells of Krampus.mp3",
      "Tito K. - Das Schwarze Loch.mp3"
  ]
};
