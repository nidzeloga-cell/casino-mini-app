// ========== STATE ==========
const state = {
  balance: 1000,
  bet: 100,
  gameState: 'idle',
  multiplier: 1.0,
  crashPoint: 0,
  cashoutAt: 0,
  ownedGifts: new Set(),
  xp: 0,
  level: 1,
  selectedCharacter: 'default',
  adminMode: false,
};

// 11 подарков в стиле Telegram (эмодзи + цены в звёздах)
const GIFTS = [
  { id: 1,  emoji: '❤️', name: 'Heart',      rarity: 'common',    price: 15  },
  { id: 2,  emoji: '🧸', name: 'Bear',       rarity: 'common',    price: 15  },
  { id: 3,  emoji: '🎁', name: 'Gift',       rarity: 'common',    price: 25  },
  { id: 4,  emoji: '🌹', name: 'Rose',       rarity: 'common',    price: 25  },
  { id: 5,  emoji: '🎂', name: 'Cake',       rarity: 'rare',      price: 50  },
  { id: 6,  emoji: '💐', name: 'Bouquet',    rarity: 'rare',      price: 50  },
  { id: 7,  emoji: '🚀', name: 'Rocket',     rarity: 'rare',      price: 50  },
  { id: 8,  emoji: '🍾', name: 'Champagne',  rarity: 'rare',      price: 50  },
  { id: 9,  emoji: '🏆', name: 'Trophy',     rarity: 'epic',      price: 100 },
  { id: 10, emoji: '💍', name: 'Ring',       rarity: 'legendary', price: 100 },
  { id: 11, emoji: '💎', name: 'Gem',        rarity: 'legendary', price: 100 },
];

const CHARACTERS = [
  { id: 'default', emoji: '👤', name: 'Новичок',   levelReq: 1  },
  { id: 'neon',    emoji: '🦾', name: 'Неон',      levelReq: 3  },
  { id: 'dragon',  emoji: '🐉', name: 'Дракон',    levelReq: 7  },
  { id: 'ghost',   emoji: '👻', name: 'Призрак',   levelReq: 12 },
];

// ========== DOM ==========
const $ = (id) => document.getElementById(id);
const balanceEl = $('balance');
const multiplierEl = $('multiplier');
const crashStatusEl = $('crashStatus');
const crashActionBtn = $('crashAction');
const betInput = $('betAmount');
const canvas = $('crashCanvas');
const ctx = canvas.getContext('2d');
const toastEl = $('toast');
const modal = $('modal');
const modalCard = $('modalCard');
const modalTitle = $('modalTitle');
const modalRarity = $('modalRarity');
const giftGrid = $('giftGrid');
const collectionGrid = $('collectionGrid');
const collectionCount = $('collectionCount');
const playerLevelEl = $('playerLevel');
const playerXPEl = $('playerXP');

// ========== TELEGRAM ==========
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#0a0a14');
  tg.setBackgroundColor('#0a0a14');
}

// ========== TABS ==========
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    const content = $(`tab-${tab.dataset.tab}`);
    if (content) content.classList.add('active');
  });
});

// ========== SAVE / LOAD ==========
function saveState() {
  try {
    localStorage.setItem('lucky_crash', JSON.stringify({
      balance: state.balance,
      ownedGifts: [...state.ownedGifts],
      xp: state.xp,
      level: state.level,
      selectedCharacter: state.selectedCharacter,
    }));
  } catch (e) {
    console.warn('Save failed:', e);
  }
}

function loadState() {
  try {
    const data = JSON.parse(localStorage.getItem('lucky_crash') || '{}');
    if (typeof data.balance === 'number' && data.balance >= 0) state.balance = data.balance;
    if (Array.isArray(data.ownedGifts)) state.ownedGifts = new Set(data.ownedGifts);
    if (typeof data.xp === 'number' && data.xp >= 0) state.xp = data.xp;
    if (typeof data.level === 'number' && data.level >= 1) state.level = data.level;
    if (data.selectedCharacter && CHARACTERS.some(c => c.id === data.selectedCharacter)) {
      state.selectedCharacter = data.selectedCharacter;
    }
  } catch {}
}

// ========== XP / LEVEL ==========
function xpForLevel(level) {
  return Math.floor(100 * Math.pow(1.4, level - 1));
}

function updatePlayerStats() {
  if (playerLevelEl) playerLevelEl.textContent = state.level;
  if (playerXPEl) playerXPEl.textContent = `${state.xp} / ${xpForLevel(state.level)}`;
}

function addXP(amount) {
  state.xp += amount;
  let leveledUp = false;
  while (state.xp >= xpForLevel(state.level)) {
    state.xp -= xpForLevel(state.level);
    state.level++;
    leveledUp = true;
  }
  updatePlayerStats();
  if (leveledUp) {
    showLevelUpModal();
    renderCharacters(); // обновить список персонажей
  }
  updateBalance();
}

function showLevelUpModal() {
  toast(`🎉 Уровень ${state.level}!`, false);
  const unlocked = CHARACTERS.find(c => c.levelReq === state.level);
  if (unlocked) {
    setTimeout(() => toast(`🔓 Открыт персонаж: ${unlocked.emoji} ${unlocked.name}`), 800);
  }
}

// ========== BALANCE ==========
function updateBalance() {
  balanceEl.textContent = state.balance;
  saveState();
}

// ========== TOAST ==========
let toastTimer;
function toast(msg, isError = false) {
  toastEl.textContent = msg;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2500);
}

// ========== BET CONTROLS ==========
$('betMinus').addEventListener('click', () => {
  if (state.gameState === 'running') return;
  state.bet = Math.max(10, state.bet - 10);
  betInput.value = state.bet;
});
$('betPlus').addEventListener('click', () => {
  if (state.gameState === 'running') return;
  state.bet = Math.min(state.balance, state.bet + 10);
  betInput.value = state.bet;
});
document.querySelectorAll('.quick-bets button').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (state.gameState === 'running') return;
    state.bet = Math.min(state.balance, parseInt(btn.dataset.bet));
    betInput.value = state.bet;
  });
});
betInput.addEventListener('change', () => {
  let v = parseInt(betInput.value) || 10;
  v = Math.max(10, Math.min(v, state.balance));
  state.bet = v;
  betInput.value = v;
});

// ========== CRASH GAME ==========
let animFrame = null;
let startTime = 0;
let lastMultiplier = 1.0;

function generateCrashPoint() {
  const r = Math.random();
  if (r < 0.03) return 1.0;
  return Math.max(1.0, Math.floor((0.97 / (1 - r)) * 100) / 100);
}

function resetCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvas.clientWidth * dpr;
  canvas.height = canvas.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawGraph(progress, multiplier, crashed) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w === 0 || h === 0) return;
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(0, (h / 5) * i); ctx.lineTo(w, (h / 5) * i); ctx.stroke();
    ctx.beginPath(); ctx.moveTo((w / 5) * i, 0); ctx.lineTo((w / 5) * i, h); ctx.stroke();
  }

  const points = [];
  const steps = 60;
  const maxMult = Math.max(multiplier, 2);
  const safeProgress = Math.max(progress, 0.05);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.min(progress, 1);
    const m = 1 + (multiplier - 1) * Math.pow(t, 2);
    const x = (t / safeProgress) * (w * 0.85) + w * 0.075;
    const y = Math.max(h - ((m - 1) / (maxMult - 1)) * (h * 0.8) - h * 0.1, h * 0.1);
    points.push({ x, y });
  }

  if (points.length < 2) return;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  if (crashed) { grad.addColorStop(0, '#ff3355'); grad.addColorStop(1, '#ff00aa'); }
  else { grad.addColorStop(0, '#00f0ff'); grad.addColorStop(1, '#ff00aa'); }

  ctx.shadowColor = crashed ? '#ff3355' : '#00f0ff';
  ctx.shadowBlur = 20;
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.lineTo(points[points.length - 1].x, h);
  ctx.lineTo(points[0].x, h);
  ctx.closePath();
  const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
  fillGrad.addColorStop(0, crashed ? 'rgba(255,51,85,0.15)' : 'rgba(0,240,255,0.15)');
  fillGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fillGrad;
  ctx.fill();

  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = crashed ? '#ff3355' : '#00f0ff';
  ctx.shadowColor = crashed ? '#ff3355' : '#00f0ff';
  ctx.shadowBlur = 20;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function startCrash() {
  if (state.gameState === 'running') return;
  if (state.bet > state.balance) { toast('Недостаточно фишек', true); return; }
  if (state.bet < 10) { toast('Мин. ставка 10', true); return; }

  state.balance -= state.bet;
  updateBalance();

  state.gameState = 'running';
  state.multiplier = 1.0;
  lastMultiplier = 1.0;
  state.crashPoint = generateCrashPoint();
  state.cashoutAt = 0;
  startTime = performance.now();
  multiplierEl.classList.remove('crashed');
  crashStatusEl.textContent = 'Игра идёт...';
  crashActionBtn.textContent = 'ЗАБРАТЬ';
  crashActionBtn.classList.add('cashout');
  crashActionBtn.disabled = false;

  animateCrash();
}

function animateCrash() {
  const elapsed = (performance.now() - startTime) / 1000;
  state.multiplier = Math.round(Math.pow(1.06, elapsed * 10) * 100) / 100;

  if (state.multiplier >= state.crashPoint) {
    crash();
    return;
  }

  lastMultiplier = state.multiplier;
  multiplierEl.textContent = state.multiplier.toFixed(2) + 'x';
  drawGraph(Math.min(elapsed / 6, 1), state.multiplier, false);
  animFrame = requestAnimationFrame(animateCrash);
}

function crash() {
  cancelAnimationFrame(animFrame);
  state.gameState = 'idle';
  state.multiplier = state.crashPoint;
  multiplierEl.textContent = state.multiplier.toFixed(2) + 'x';
  multiplierEl.classList.add('crashed');
  drawGraph(1, state.multiplier, true);
  crashStatusEl.textContent = `Краш на ${state.multiplier.toFixed(2)}x!`;
  crashActionBtn.textContent = 'СТАРТ';
  crashActionBtn.classList.remove('cashout');
  crashActionBtn.disabled = true;
  state.bet = Math.min(state.bet, state.balance);
  betInput.value = state.bet;
  setTimeout(() => {
    if (state.gameState === 'idle') {
      multiplierEl.textContent = '1.00x';
      multiplierEl.classList.remove('crashed');
      resetCanvas();
      drawGraph(0, 1, false);
      crashStatusEl.textContent = 'Сделайте ставку';
      crashActionBtn.disabled = false;
    }
  }, 2500);
}

function cashout() {
  if (state.gameState !== 'running' || state.cashoutAt > 0) return;
  cancelAnimationFrame(animFrame);
  state.cashoutAt = state.multiplier;
  const win = Math.floor(state.bet * state.multiplier);
  state.balance += win;
  updateBalance();

  const xpGain = Math.floor(win / 10);
  if (xpGain > 0) addXP(xpGain);

  multiplierEl.textContent = state.multiplier.toFixed(2) + 'x';
  crashStatusEl.textContent = `Забрано ${win} 🪙 (+${xpGain} XP)`;
  crashActionBtn.textContent = 'СТАРТ';
  crashActionBtn.classList.remove('cashout');
  crashActionBtn.disabled = true;
  state.gameState = 'idle';
  state.bet = Math.min(state.bet, state.balance);
  betInput.value = state.bet;

  if (tg) tg.HapticFeedback?.notificationOccurred('success');

  setTimeout(() => {
    if (state.gameState === 'idle') {
      multiplierEl.textContent = '1.00x';
      resetCanvas();
      drawGraph(0, 1, false);
      crashStatusEl.textContent = 'Сделайте ставку';
      crashActionBtn.disabled = false;
    }
  }, 2000);
}

crashActionBtn.addEventListener('click', () => {
  if (crashActionBtn.disabled) return;
  if (state.gameState === 'running') cashout();
  else startCrash();
});

// ========== GIFTS ==========
function renderGifts() {
  giftGrid.innerHTML = '';
  GIFTS.forEach((g) => {
    const owned = state.ownedGifts.has(g.id);
    const div = document.createElement('div');
    div.className = `gift-card rarity-${g.rarity} ${owned ? 'owned' : ''}`;
    div.innerHTML = `
      <span class="gift-emoji">${g.emoji}</span>
      <div class="gift-name">${g.name}</div>
      <div class="gift-price">${owned ? 'В коллекции' : `⭐ ${g.price}`}</div>
    `;
    if (!owned) div.addEventListener('click', () => buyGift(g));
    giftGrid.appendChild(div);
  });
}

function buyGift(gift) {
  // Цена в звёздах, но вычитаем из фишек (демо-логика)
  if (gift.price > state.balance) { toast('Недостаточно фишек', true); return; }
  state.balance -= gift.price;
  updateBalance();
  state.ownedGifts.add(gift.id);
  saveState();
  showGiftModal(gift);
  renderGifts();
  renderCollection();
}

function showGiftModal(gift) {
  const rarityLabels = { common: 'Обычный', rare: 'Редкий', epic: 'Эпический', legendary: 'Легендарный' };
  modalCard.textContent = gift.emoji;
  modalCard.style.borderColor = gift.rarity === 'legendary' ? '#ffd700' : '#00f0ff';
  modalTitle.textContent = gift.name;
  modalRarity.textContent = rarityLabels[gift.rarity];
  modal.classList.remove('hidden');
  if (tg) tg.HapticFeedback?.notificationOccurred('success');
}

$('modalClose').addEventListener('click', () => modal.classList.add('hidden'));
modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });

function renderCollection() {
  collectionGrid.innerHTML = '';
  const owned = GIFTS.filter(g => state.ownedGifts.has(g.id));
  collectionCount.textContent = `${owned.length} / ${GIFTS.length} собрано`;
  if (owned.length === 0) {
    collectionGrid.innerHTML = '<p style="color:var(--muted);grid-column:1/-1;text-align:center;padding:32px 0;">Коллекция пуста.</p>';
    return;
  }
  owned.forEach((g) => {
    const div = document.createElement('div');
    div.className = `gift-card rarity-${g.rarity}`;
    div.innerHTML = `
      <span class="gift-emoji">${g.emoji}</span>
      <div class="gift-name">${g.name}</div>
      <div class="gift-price">${g.rarity}</div>
    `;
    collectionGrid.appendChild(div);
  });
}

// ========== CHARACTERS TAB ==========
function renderCharacters() {
  const container = $('characterGrid');
  if (!container) return;
  container.innerHTML = '';
  CHARACTERS.forEach((c) => {
    const unlocked = state.level >= c.levelReq;
    const selected = state.selectedCharacter === c.id;
    const div = document.createElement('div');
    div.className = `gift-card rarity-${unlocked ? 'rare' : 'common'} ${selected ? 'owned' : ''}`;
    div.style.opacity = unlocked ? '1' : '0.4';
    div.innerHTML = `
      <span class="gift-emoji">${c.emoji}</span>
      <div class="gift-name">${c.name}</div>
      <div class="gift-price">${unlocked ? (selected ? 'Выбран' : 'Выбрать') : `Ур. ${c.levelReq}`}</div>
    `;
    if (unlocked && !selected) {
      div.addEventListener('click', () => {
        state.selectedCharacter = c.id;
        saveState();
        renderCharacters();
        toast(`Выбран ${c.name}`);
      });
    }
    container.appendChild(div);
  });
}

// ========== ADMIN PANEL (демо) ==========
function adminAddChips() {
  state.balance += 10000;
  updateBalance();
  toast('+10000 🪙');
}

function adminReset() {
  state.balance = 1000;
  state.xp = 0;
  state.level = 1;
  state.bet = 100;
  state.ownedGifts = new Set();
  state.selectedCharacter = 'default';
  state.gameState = 'idle';
  cancelAnimationFrame(animFrame);
  betInput.value = state.bet;
  updateBalance();
  updatePlayerStats();
  renderGifts();
  renderCollection();
  renderCharacters();
  crashActionBtn.disabled = false;
  crashActionBtn.textContent = 'СТАРТ';
  crashActionBtn.classList.remove('cashout');
  multiplierEl.textContent = '1.00x';
  multiplierEl.classList.remove('crashed');
  resetCanvas();
  drawGraph(0, 1, false);
  crashStatusEl.textContent = 'Сделайте ставку';
  toast('Сброс выполнен');
}

// ========== INIT ==========
loadState();
updateBalance();
updatePlayerStats();
renderGifts();
renderCollection();
renderCharacters();
resetCanvas();
drawGraph(0, 1, false);

window.addEventListener('resize', () => {
  resetCanvas();
  drawGraph(0, lastMultiplier, false);
});
