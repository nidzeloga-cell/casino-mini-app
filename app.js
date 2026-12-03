// ========== STATE ==========
const state = {
  balance: 1000,
  bet: 100,
  gameState: 'idle', // idle | running | crashed
  multiplier: 1.0,
  crashPoint: 0,
  cashoutAt: 0,
  ownedGifts: new Set(),
  nextGiftId: null,
};

const GIFTS = [
  { id: 1,  emoji: '🎁', name: 'Neon Box',      rarity: 'common',    price: 0    },
  { id: 2,  emoji: '💎', name: 'Diamond',       rarity: 'rare',      price: 250  },
  { id: 3,  emoji: '🚀', name: 'Rocket',        rarity: 'rare',      price: 300  },
  { id: 4,  emoji: '🔥', name: 'Flame',         rarity: 'epic',      price: 600  },
  { id: 5,  emoji: '👑', name: 'Crown',         rarity: 'epic',      price: 800  },
  { id: 6,  emoji: '🐉', name: 'Dragon',        rarity: 'legendary', price: 1500 },
  { id: 7,  emoji: '🌌', name: 'Galaxy',        rarity: 'legendary', price: 2000 },
  { id: 8,  emoji: '⭐', name: 'Star',          rarity: 'common',    price: 0    },
  { id: 9,  emoji: '🍀', name: 'Clover',        rarity: 'common',    price: 0    },
  { id: 10, emoji: '⚡', name: 'Lightning',     rarity: 'rare',      price: 280  },
  { id: 11, emoji: '🦄', name: 'Unicorn',       rarity: 'epic',      price: 700  },
  { id: 12, emoji: '🏆', name: 'Trophy',        rarity: 'legendary', price: 1800 },
];

// ========== TELEGRAM ==========
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#0a0a14');
  tg.setBackgroundColor('#0a0a14');
}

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

// ========== TABS ==========
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    $(`tab-${tab.dataset.tab}`).classList.add('active');
  });
});

// ========== BALANCE ==========
function updateBalance() {
  balanceEl.textContent = state.balance;
  saveState();
}

function saveState() {
  localStorage.setItem('neon_crash', JSON.stringify({
    balance: state.balance,
    ownedGifts: [...state.ownedGifts],
  }));
}

function loadState() {
  try {
    const data = JSON.parse(localStorage.getItem('neon_crash') || '{}');
    if (typeof data.balance === 'number') state.balance = data.balance;
    if (Array.isArray(data.ownedGifts)) state.ownedGifts = new Set(data.ownedGifts);
  } catch {}
}

// ========== TOAST ==========
let toastTimer;
function toast(msg, isError = false) {
  toastEl.textContent = msg;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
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
let crashHistory = [];

function generateCrashPoint() {
  // Provably-fair-ish: 3% instant crash, otherwise exponential
  const r = Math.random();
  if (r < 0.03) return 1.0;
  // E = 0.97 / (1 - r)
  return Math.max(1.0, Math.floor((0.97 / (1 - r)) * 100) / 100);
}

function resetCanvas() {
  canvas.width = canvas.clientWidth * 2;
  canvas.height = canvas.clientHeight * 2;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
}

function drawGraph(progress, multiplier, crashed) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);

  // Grid
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (h / 5) * i);
    ctx.lineTo(w, (h / 5) * i);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo((w / 5) * i, 0);
    ctx.lineTo((w / 5) * i, h);
    ctx.stroke();
  }

  // Curve points
  const points = [];
  const steps = 60;
  const maxMult = Math.max(multiplier, 2);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * progress;
    const m = 1 + (multiplier - 1) * Math.pow(t, 2);
    const x = (t / Math.max(progress, 0.01)) * (w * 0.85);
    const y = h - ((m - 1) / (maxMult - 1)) * (h * 0.8) - h * 0.1;
    points.push({ x: x + w * 0.075, y: Math.max(y, h * 0.1) });
  }

  if (points.length < 2) return;

  // Glow
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  if (crashed) {
    grad.addColorStop(0, '#ff3355');
    grad.addColorStop(1, '#ff00aa');
  } else {
    grad.addColorStop(0, '#00f0ff');
    grad.addColorStop(1, '#ff00aa');
  }

  ctx.shadowColor = crashed ? '#ff3355' : '#00f0ff';
  ctx.shadowBlur = 20;
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();

  // Fill under curve
  ctx.shadowBlur = 0;
  ctx.lineTo(points[points.length - 1].x, h);
  ctx.lineTo(points[0].x, h);
  ctx.closePath();
  const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
  fillGrad.addColorStop(0, crashed ? 'rgba(255,51,85,0.15)' : 'rgba(0,240,255,0.15)');
  fillGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fillGrad;
  ctx.fill();

  // Rocket dot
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
  state.crashPoint = generateCrashPoint();
  state.cashoutAt = 0;
  startTime = performance.now();
  multiplierEl.classList.remove('crashed');
  crashStatusEl.textContent = 'Игра идёт...';
  crashActionBtn.textContent = 'ЗАБРАТЬ';
  crashActionBtn.classList.add('cashout');

  animateCrash();
}

function animateCrash() {
  const elapsed = (performance.now() - startTime) / 1000;
  // Multiplier grows exponentially: 1.0 -> 2.0 at ~5s, then faster
  state.multiplier = Math.pow(1.06, elapsed * 10);
  state.multiplier = Math.round(state.multiplier * 100) / 100;

  if (state.multiplier >= state.crashPoint) {
    crash();
    return;
  }

  multiplierEl.textContent = state.multiplier.toFixed(2) + 'x';
  drawGraph(Math.min(elapsed / 6, 1), state.multiplier, false);

  animFrame = requestAnimationFrame(animateCrash);
}

function crash() {
  cancelAnimationFrame(animFrame);
  state.gameState = 'crashed';
  state.multiplier = state.crashPoint;
  multiplierEl.textContent = state.multiplier.toFixed(2) + 'x';
  multiplierEl.classList.add('crashed');
  drawGraph(1, state.multiplier, true);
  crashStatusEl.textContent = `Краш на ${state.multiplier.toFixed(2)}x!`;
  crashActionBtn.textContent = 'СТАРТ';
  crashActionBtn.classList.remove('cashout');
  state.gameState = 'idle';
  state.bet = Math.min(state.bet, state.balance);
  betInput.value = state.bet;
  setTimeout(() => {
    if (state.gameState === 'idle') {
      multiplierEl.textContent = '1.00x';
      multiplierEl.classList.remove('crashed');
      resetCanvas();
      drawGraph(0, 1, false);
      crashStatusEl.textContent = 'Сделайте ставку';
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
  multiplierEl.textContent = state.multiplier.toFixed(2) + 'x';
  crashStatusEl.textContent = `Забрано ${win} 🪙 (${state.multiplier.toFixed(2)}x)`;
  crashActionBtn.textContent = 'СТАРТ';
  crashActionBtn.classList.remove('cashout');
  state.gameState = 'idle';
  state.bet = Math.min(state.bet, state.balance);
  betInput.value = state.bet;
  setTimeout(() => {
    if (state.gameState === 'idle') {
      multiplierEl.textContent = '1.00x';
      resetCanvas();
      drawGraph(0, 1, false);
      crashStatusEl.textContent = 'Сделайте ставку';
    }
  }, 2000);
}

crashActionBtn.addEventListener('click', () => {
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
      <div class="gift-price">${owned ? 'В коллекции' : g.price === 0 ? 'Бесплатно' : `🪙 ${g.price}`}</div>
    `;
    if (!owned) div.addEventListener('click', () => buyGift(g));
    giftGrid.appendChild(div);
  });
}

function buyGift(gift) {
  if (gift.price > state.balance) { toast('Недостаточно фишек', true); return; }
  if (gift.price > 0) {
    state.balance -= gift.price;
    updateBalance();
  }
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
    collectionGrid.innerHTML = '<p style="color:var(--muted);grid-column:1/-1;text-align:center;padding:32px 0;">Коллекция пуста. Купите подарки во вкладке «Подарки».</p>';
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

// ========== INIT ==========
loadState();
updateBalance();
renderGifts();
renderCollection();
resetCanvas();
drawGraph(0, 1, false);

window.addEventListener('resize', () => {
  resetCanvas();
  drawGraph(0, state.multiplier, false);
});

// Easter egg: если в Telegram — сообщим
if (tg) {
  tg.MainButton?.hide();
  console.log('Telegram Mini App initialized', tg.initDataUnsafe?.user);
}