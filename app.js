// ========== FIREBASE INIT ==========
const firebaseConfig = {
  apiKey: "AIzaSyBQu18P04Kc94k4ID73iu2NYaDyNqbh1Bg",
  authDomain: "lucky-crash-7c362.firebaseapp.com",
  databaseURL: "https://lucky-crash-7c362-default-rtdb.firebaseio.com", // УБЕДИТЕСЬ, ЧТО ЭТОТ URL ВАШ
  projectId: "lucky-crash-7c362",
  storageBucket: "lucky-crash-7c362.firebasestorage.app",
  messagingSenderId: "6688802108",
  appId: "1:6688802108:web:d98610fea736c681930a39"
};

let db = null;
try {
  if (typeof firebase !== 'undefined' && firebaseConfig.apiKey !== "ЗАМЕНИТЕ_НА_ВАШ_API_KEY") {
    firebase.initializeApp(firebaseConfig);
    db = firebase.database();
    console.log("Firebase подключен");
  } else {
    console.warn("Firebase НЕ подключен (вставьте ваши ключи в firebaseConfig)");
  }
} catch (e) { console.warn("Firebase error:", e); }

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
  
  // Новые поля
  streak: 0,
  lastLoginDate: '',
  lastChestTime: 0,
  lastSpinTime: 0,
  claimedBonuses: [],
  tasks: {
    playCrash: { current: 0, target: 3, claimed: false },
    winCrash: { current: 0, target: 5, claimed: false },
    giftBuy: { current: 0, target: 1, claimed: false }
  },
  achievements: {
    totalGames: { current: 0, target: 10, claimed: false },
    totalWins: { current: 0, target: 5, claimed: false },
    totalGifts: { current: 0, target: 3, claimed: false }
  }
};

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
const onlineFeed = $('onlineFeed');

// ========== TELEGRAM ==========
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor('#0a0a14');
  tg.setBackgroundColor('#0a0a14');
}

// ========== ONLINE MULTIPLAYER ==========
const myName = tg?.initDataUnsafe?.user?.first_name || 'Игрок' + Math.floor(Math.random() * 1000);

function sendOnlineEvent(type, data) {
  if (!db) return;
  db.ref('events').push().set({
    type: type,
    user: myName,
    data: data,
    timestamp: Date.now()
  });
}

if (db) {
  const cutoff = Date.now() - 60000;
  db.ref('events').orderByChild('timestamp').startAt(cutoff).on('child_added', (snapshot) => {
    const event = snapshot.val();
    if (!event) return;
    let text = '';
    if (event.type === 'bet') text = `🎲 ${event.user} поставил ${event.data.amount}`;
    if (event.type === 'crash') text = `💥 ${event.user} крашнулся на ${event.data.multiplier}x`;
    if (event.type === 'cashout') text = `💰 ${event.user} забрал ${event.data.win} 🪙 (${event.data.multiplier}x)`;

    if (text && onlineFeed) {
      if (onlineFeed.innerText.includes('Ожидание')) onlineFeed.innerHTML = '';
      const div = document.createElement('div');
      div.className = 'online-event';
      div.textContent = text;
      onlineFeed.prepend(div);
      while (onlineFeed.children.length > 5) onlineFeed.lastChild.remove();
    }
  });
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
    const dataToSave = {
      balance: state.balance,
      ownedGifts: [...state.ownedGifts],
      xp: state.xp,
      level: state.level,
      selectedCharacter: state.selectedCharacter,
      streak: state.streak,
      lastLoginDate: state.lastLoginDate,
      lastChestTime: state.lastChestTime,
      lastSpinTime: state.lastSpinTime,
      claimedBonuses: state.claimedBonuses,
      tasks: state.tasks,
      achievements: state.achievements
    };
    localStorage.setItem('lucky_crash_v2', JSON.stringify(dataToSave));
  } catch (e) { console.warn('Save failed:', e); }
}

function loadState() {
  try {
    const data = JSON.parse(localStorage.getItem('lucky_crash_v2') || '{}');
    if (typeof data.balance === 'number' && data.balance >= 0) state.balance = data.balance;
    if (Array.isArray(data.ownedGifts)) state.ownedGifts = new Set(data.ownedGifts);
    if (typeof data.xp === 'number' && data.xp >= 0) state.xp = data.xp;
    if (typeof data.level === 'number' && data.level >= 1) state.level = data.level;
    if (data.selectedCharacter && CHARACTERS.some(c => c.id === data.selectedCharacter)) state.selectedCharacter = data.selectedCharacter;
    
    if (typeof data.streak === 'number') state.streak = data.streak;
    if (data.lastLoginDate) state.lastLoginDate = data.lastLoginDate;
    if (typeof data.lastChestTime === 'number') state.lastChestTime = data.lastChestTime;
    if (typeof data.lastSpinTime === 'number') state.lastSpinTime = data.lastSpinTime;
    if (Array.isArray(data.claimedBonuses)) state.claimedBonuses = data.claimedBonuses;
    if (data.tasks) state.tasks = data.tasks;
    if (data.achievements) state.achievements = data.achievements;
  } catch {}
}

// ========== XP / LEVEL ==========
function xpForLevel(level) { return Math.floor(100 * Math.pow(1.4, level - 1)); }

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
    toast(`🎉 Уровень ${state.level}!`);
    const unlocked = CHARACTERS.find(c => c.levelReq === state.level);
    if (unlocked) setTimeout(() => toast(`🔓 Открыт персонаж: ${unlocked.emoji} ${unlocked.name}`), 800);
    renderCharacters();
  }
  updateBalance();
}

// ========== BALANCE ==========
function updateBalance() {
  const old = balanceEl.textContent;
  balanceEl.textContent = state.balance;
  if (old !== String(state.balance)) {
    const parent = balanceEl.parentElement;
    parent.classList.remove('changed');
    void parent.offsetWidth;
    parent.classList.add('changed');
  }
  saveState();
  updateMyLeaderboardEntry();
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

  // Обновление заданий и достижений
  updateTaskProgress('playCrash');
  updateAchievementProgress('totalGames');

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

  sendOnlineEvent('bet', { amount: state.bet });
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
  
  sendOnlineEvent('crash', { multiplier: state.multiplier });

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
  
  updateTaskProgress('winCrash');
  updateAchievementProgress('totalWins');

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
  sendOnlineEvent('cashout', { win: win, multiplier: state.multiplier });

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
  if (gift.price > state.balance) { toast('Недостаточно фишек', true); return; }
  state.balance -= gift.price;
  updateBalance();
  state.ownedGifts.add(gift.id);
  saveState();
  showGiftModal(gift);
  renderGifts();
  renderCollection();
  
  updateTaskProgress('giftBuy');
  updateAchievementProgress('totalGifts');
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

// ========== НОВЫЕ МЕХАНИКИ ==========

function getToday() {
  return new Date().toISOString().split('T')[0];
}

function checkDailyReset() {
  const today = getToday();
  if (state.lastLoginDate !== today) {
    state.tasks.playCrash.current = 0;
    state.tasks.winCrash.current = 0;
    state.tasks.giftBuy.current = 0;
    state.tasks.playCrash.claimed = false;
    state.tasks.winCrash.claimed = false;
    state.tasks.giftBuy.claimed = false;
    
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    if (state.lastLoginDate === yesterday) {
      state.streak++;
    } else if (state.lastLoginDate !== today) {
      state.streak = 1;
    }
    state.lastLoginDate = today;
    saveState();
  }
}

function renderBonuses() {
  const grid = $('dailyBonusGrid');
  if (!grid) return;
  grid.innerHTML = '';
  
  const rewards = [100, 200, 300, 500, 800, 1200, 2000];
  const streakDay = Math.min(state.streak, 7);

  for (let i = 1; i <= 7; i++) {
    const div = document.createElement('div');
    const isCurrent = (i === streakDay);
    const isClaimed = (i < streakDay) || (state.claimedBonuses.includes(i));
    
    div.className = `bonus-card ${isCurrent && !isClaimed ? 'active' : ''} ${isClaimed ? 'claimed' : ''}`;
    div.innerHTML = `
      <span class="bonus-emoji">${isClaimed ? '✅' : '🎁'}</span>
      <div class="bonus-day">День ${i}</div>
      <div class="bonus-val">🪙 ${rewards[i-1]}</div>
    `;
    
    if (isCurrent && !isClaimed) {
      div.onclick = () => claimDailyBonus(i, rewards[i-1]);
    }
    grid.appendChild(div);
  }
  const streakCountEl = $('streakCount');
  const streakDayEl = $('streakDay');
  if (streakCountEl) streakCountEl.textContent = state.streak;
  if (streakDayEl) streakDayEl.textContent = streakDay;
}

function claimDailyBonus(day, reward) {
  state.balance += reward;
  state.claimedBonuses.push(day);
  updateBalance();
  renderBonuses();
  toast(`Получено ${reward} 🪙!`);
  sendOnlineEvent('bonus', { amount: reward });
}

function checkChest() {
  const btn = $('chestBtn');
  const timerText = $('chestTimer');
  if (!btn) return;

  const now = Date.now();
  const cooldown = 4 * 60 * 60 * 1000;
  const timeLeft = state.lastChestTime + cooldown - now;

  if (timeLeft <= 0) {
    btn.disabled = false;
    btn.textContent = 'Открыть 🎁';
    timerText.textContent = 'Доступен!';
    btn.onclick = () => {
      state.lastChestTime = Date.now();
      const reward = Math.floor(Math.random() * 500) + 100;
      state.balance += reward;
      updateBalance();
      toast(`Из сундука выпало ${reward} 🪙!`);
      saveState();
      checkChest();
      sendOnlineEvent('chest', { amount: reward });
    };
  } else {
    btn.disabled = true;
    btn.textContent = 'Закрыт';
    const h = Math.floor(timeLeft / 3600000);
    const m = Math.floor((timeLeft % 3600000) / 60000);
    timerText.textContent = `Доступен через ${h}ч ${m}м`;
  }
}

function renderTasks() {
  const grid = $('tasksGrid');
  if (!grid) return;
  grid.innerHTML = '';
  
  const taskDefs = [
    { key: 'playCrash', title: 'Сыграй в Краш', desc: '3 раза', reward: 200 },
    { key: 'winCrash', title: 'Победи в Краш', desc: '5 раз', reward: 500 },
    { key: 'giftBuy', title: 'Купи подарок', desc: '1 раз', reward: 300 },
  ];

  taskDefs.forEach(t => {
    const data = state.tasks[t.key];
    const div = document.createElement('div');
    div.className = 'task-card';
    div.innerHTML = `
      <div class="task-info">
        <div class="task-title">${t.title}</div>
        <div class="task-desc">${t.desc}</div>
        <div class="task-progress">${data.current} / ${data.target}</div>
      </div>
      <button class="task-btn" ${data.claimed || data.current < data.target ? 'disabled' : ''}>
        ${data.claimed ? 'Получено' : `🪙 ${t.reward}`}
      </button>
    `;
    div.querySelector('button').onclick = () => {
      if (!data.claimed && data.current >= data.target) {
        data.claimed = true;
        state.balance += t.reward;
        updateBalance();
        renderTasks();
        toast(`Задание выполнено! +${t.reward} 🪙`);
      }
    };
    grid.appendChild(div);
  });
}

function renderAchievements() {
  const grid = $('achievementsGrid');
  if (!grid) return;
  grid.innerHTML = '';
  
  const achDefs = [
    { key: 'totalGames', title: 'Новичок', desc: 'Сыграй 10 игр', reward: 500 },
    { key: 'totalWins', title: 'Везунчик', desc: 'Выиграй 5 раз', reward: 1000 },
    { key: 'totalGifts', title: 'Коллекционер', desc: 'Купи 3 подарка', reward: 800 },
  ];

  achDefs.forEach(a => {
    const data = state.achievements[a.key];
    const div = document.createElement('div');
    div.className = 'task-card';
    div.innerHTML = `
      <div class="task-info">
        <div class="task-title">${a.title}</div>
        <div class="task-desc">${a.desc}</div>
        <div class="task-progress">${data.current} / ${data.target}</div>
      </div>
      <button class="task-btn" ${data.claimed || data.current < data.target ? 'disabled' : ''}>
        ${data.claimed ? 'Получено' : `🪙 ${a.reward}`}
      </button>
    `;
    div.querySelector('button').onclick = () => {
      if (!data.claimed && data.current >= data.target) {
        data.claimed = true;
        state.balance += a.reward;
        updateBalance();
        renderAchievements();
        toast(`Достижение получено! +${a.reward} 🪙`);
      }
    };
    grid.appendChild(div);
  });
}

function updateMyLeaderboardEntry() {
  if (!db) return;
  const userId = tg?.initDataUnsafe?.user?.id;
  if (!userId) return; // Do not publish anonymous/random identities as real players.
  db.ref('leaderboard/' + userId).update({
    name: myName,
    balance: state.balance,
    level: state.level,
    updated: Date.now()
  }).catch((error) => console.warn('Leaderboard update failed:', error));
}

// ========== LUCKY ARENA DAILY SPIN ==========
function updateArenaSpin() {
  const button = $('arenaSpin');
  const label = $('arenaSpinStatus');
  if (!button || !label) return;
  const cooldown = 24 * 60 * 60 * 1000;
  const left = state.lastSpinTime + cooldown - Date.now();
  if (left <= 0) {
    button.disabled = false;
    button.textContent = '🎡 КРУТИТЬ КОЛЕСО';
    label.textContent = 'Бесплатная попытка доступна';
  } else {
    button.disabled = true;
    button.textContent = '⏳ УЖЕ ИСПОЛЬЗОВАНО';
    const hours = Math.floor(left / 3600000);
    const minutes = Math.floor((left % 3600000) / 60000);
    label.textContent = `Следующая попытка через ${hours}ч ${minutes}м`;
  }
}

const arenaSpinButton = $('arenaSpin');
if (arenaSpinButton) {
  arenaSpinButton.addEventListener('click', () => {
    if (Date.now() - state.lastSpinTime < 24 * 60 * 60 * 1000) return;
    const prizes = [50, 100, 150, 250, 400, 750, 1000];
    const prize = prizes[Math.floor(Math.random() * prizes.length)];
    state.lastSpinTime = Date.now();
    state.balance += prize;
    updateBalance();
    const result = $('arenaSpinResult');
    if (result) result.textContent = `🎉 Выпало ${prize.toLocaleString('ru-RU')} 🪙`;
    if (tg) tg.HapticFeedback?.notificationOccurred('success');
    toast(`Колесо принесло ${prize} 🪙!`);
    sendOnlineEvent('spin', { amount: prize });
    updateArenaSpin();
  });
}

function renderTopPlayers() {
  const grid = $('topGrid');
  if (!grid || !db) return;
  
  updateMyLeaderboardEntry();

  db.ref('leaderboard').orderByChild('balance').limitToLast(10).on('value', (snapshot) => {
    grid.innerHTML = '';
    const players = [];
    snapshot.forEach(child => players.push(child.val()));
    players.sort((a, b) => b.balance - a.balance);

    players.forEach((p, index) => {
      const div = document.createElement('div');
      div.className = 'task-card';
      const info = document.createElement('div');
      info.className = 'task-info';
      const title = document.createElement('div');
      title.className = 'task-title';
      title.textContent = `${index + 1}. ${p.name || 'Игрок'}`;
      const score = document.createElement('div');
      score.className = 'task-progress';
      score.textContent = `🪙 ${Number(p.balance || 0).toLocaleString('ru-RU')}`;
      info.append(title, score);
      div.appendChild(info);
      grid.appendChild(div);
    });
  });
}

function updateTaskProgress(key, amount = 1) {
  if (state.tasks[key] && state.tasks[key].current < state.tasks[key].target) {
    state.tasks[key].current += amount;
    if (state.tasks[key].current > state.tasks[key].target) state.tasks[key].current = state.tasks[key].target;
    renderTasks();
  }
}

function updateAchievementProgress(key, amount = 1) {
  if (state.achievements[key] && state.achievements[key].current < state.achievements[key].target) {
    state.achievements[key].current += amount;
    if (state.achievements[key].current > state.achievements[key].target) state.achievements[key].current = state.achievements[key].target;
    renderAchievements();
  }
}

// ========== INIT ==========
loadState();
updateBalance();
updatePlayerStats();
renderGifts();
renderCollection();
renderCharacters();

checkDailyReset();
renderBonuses();
checkChest();
renderTasks();
renderAchievements();
if (typeof renderTopPlayers === 'function') renderTopPlayers();

setInterval(checkChest, 60000);
updateArenaSpin();
setInterval(updateArenaSpin, 60000);

resetCanvas();
drawGraph(0, 1, false);

window.addEventListener('resize', () => {
  resetCanvas();
  drawGraph(0, lastMultiplier, false);
});