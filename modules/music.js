/* ============================================================
   MUSIC.JS — Ручной музыкальный плеер (нативный HTMLAudioElement)
   ============================================================ */

import { musicPlaylists, MUSIC_FOLDER } from './music-data.js';

let audio = null;
let currentCategory = null;
let currentTrack = null;
let playbackState = 'stopped'; // 'stopped' | 'playing' | 'paused'
let currentView = 'categories'; // 'categories' | 'tracks'
let openedCategory = null;
let handlersInitialized = false;

/* ============================================================
   AUDIO
   ============================================================ */

function getAudio() {
  if (!audio) {
    audio = new Audio();
    audio.loop = true;
    audio.preload = 'none';
  }
  return audio;
}

export function play(category, trackIndex) {
  const playlist = musicPlaylists[category];
  if (!playlist || trackIndex < 0 || trackIndex >= playlist.length) return;

  const file = playlist[trackIndex];
  const a = getAudio();
  const isSameTrack = currentCategory === category && currentTrack === file;

  a.loop = true;

  if (!isSameTrack) {
    currentCategory = category;
    currentTrack = file;
    a.src = MUSIC_FOLDER + encodeURIComponent(category) + '/' + encodeURIComponent(file);
  } else {
    try { a.currentTime = 0; } catch (e) { /* источник ещё не загружен */ }
  }

  playbackState = 'playing';
  const playPromise = a.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => { /* файла может не быть — ждём, пока положат MP3 */ });
  }

  renderMusicModal();
}

export function pause() {
  if (!currentTrack || playbackState !== 'playing') return;
  if (audio) audio.pause();
  playbackState = 'paused';
  renderMusicModal();
}

export function resume() {
  if (!currentTrack || playbackState !== 'paused') return;
  const a = getAudio();
  a.loop = true;
  playbackState = 'playing';
  const playPromise = a.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => { /* файла может не быть — ждём, пока положат MP3 */ });
  }
  renderMusicModal();
}

export function togglePause() {
  if (playbackState === 'playing') pause();
  else if (playbackState === 'paused') resume();
}

export function stop() {
  if (audio) {
    audio.pause();
    try { audio.currentTime = 0; } catch (e) { /* нет загруженного источника */ }
    audio.removeAttribute('src');
    audio.load();
  }
  currentCategory = null;
  currentTrack = null;
  playbackState = 'stopped';
  renderMusicModal();
}

/* ============================================================
   ОТРИСОВКА
   ============================================================ */

function getTrackLabel(file) {
  return file.split('/').pop();
}

function renderNowPlaying() {
  const el = document.getElementById('music-now-playing');
  if (!el) return;
  el.textContent = currentTrack ? `Сейчас играет: ${getTrackLabel(currentTrack)}` : 'Сейчас играет: —';
}

function renderControls() {
  const toggleBtn = document.getElementById('btn-music-toggle');
  const stopBtn = document.getElementById('btn-music-stop');
  if (toggleBtn) {
    toggleBtn.textContent = playbackState === 'playing' ? '⏸' : '▶';
    toggleBtn.disabled = !currentTrack;
  }
  if (stopBtn) {
    stopBtn.disabled = !currentTrack;
  }
}

function renderCategories() {
  const list = document.getElementById('music-categories-list');
  if (!list) return;
  list.innerHTML = '';
  Object.keys(musicPlaylists).forEach(category => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'music-category-btn';
    btn.textContent = category;
    btn.addEventListener('click', () => openCategory(category));
    list.appendChild(btn);
  });
}

function renderTracks() {
  const list = document.getElementById('music-tracks-list');
  const title = document.getElementById('music-category-title');
  if (!list) return;
  list.innerHTML = '';

  if (!openedCategory || !musicPlaylists[openedCategory]) return;
  if (title) title.textContent = openedCategory;

  musicPlaylists[openedCategory].forEach((file, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'music-track-btn';
    const isCurrent = currentCategory === openedCategory && currentTrack === file;
    if (isCurrent) {
      btn.classList.add('playing');
      btn.setAttribute('aria-current', 'true');
    }
    btn.textContent = getTrackLabel(file);
    btn.addEventListener('click', () => play(openedCategory, index));
    list.appendChild(btn);
  });
}

function renderView() {
  const categoriesScreen = document.getElementById('music-categories-screen');
  const tracksScreen = document.getElementById('music-tracks-screen');
  if (categoriesScreen) categoriesScreen.style.display = currentView === 'categories' ? 'block' : 'none';
  if (tracksScreen) tracksScreen.style.display = currentView === 'tracks' ? 'block' : 'none';
}

export function renderMusicModal() {
  renderNowPlaying();
  renderControls();
  renderCategories();
  renderTracks();
  renderView();
}

function openCategory(category) {
  if (!musicPlaylists[category]) return;
  openedCategory = category;
  currentView = 'tracks';
  renderMusicModal();
}

function backToCategories() {
  currentView = 'categories';
  openedCategory = null;
  renderMusicModal();
}

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================================ */

export function initMusicHandlers() {
  if (handlersInitialized) return;
  handlersInitialized = true;

  const toggleBtn = document.getElementById('btn-music-toggle');
  if (toggleBtn) toggleBtn.addEventListener('click', togglePause);

  const stopBtn = document.getElementById('btn-music-stop');
  if (stopBtn) stopBtn.addEventListener('click', stop);

  const backBtn = document.getElementById('btn-music-back');
  if (backBtn) backBtn.addEventListener('click', backToCategories);

  const menuBtn = document.querySelector('.main-menu button[data-modal="music"]');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      currentView = 'categories';
      openedCategory = null;
      renderMusicModal();
    });
  }

  renderMusicModal();
}
