/* =====================================================
   LUCKY — Demo Casino · app.js
   Краш, подарки, коллекция, персонажи, бонусы,
   сундук, задания, достижения, топ игроков
   ===================================================== */

const $ = (s) => document.querySelector(s);

/* ---------- 1. Firebase ---------- */
const firebaseConfig = {
  apiKey: "AIzaSyBQu18P04Kc94k4ID73iu2NYaDyNqbh1Bg",
  authDomain: "lucky-crash-7c362.firebaseapp.com",
  databaseURL: "https://lucky-crash-7c362-default-rtdb.firebaseio.com",
  projectId: "lucky-crash-7c362",
  storageBucket: "lucky-crash-7c362.firebasestorage.app",
  messagingSenderId: "6688802108",
  appId: "1:6688802108:web:d98610fea736c681930a39"
};

let db = null;
try {
  firebase.initializeApp(firebaseConfig);
  db = firebase.database();
} catch (e) {
  console.warn("[Lucky] Firebase не запустился:", e);
}
/* ---------- 2. Telegram ---------- */
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  try {
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor("#0b0e14");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#0b0e14");
  } catch (e) { /* игнорируем */ }
}

let uid = "guest";
let myName = "Вы";
if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
  uid = "tg_" + tg.initDataUnsafe.user.id;
  myName = tg.initDataUnsafe.user.first_name || "Игрок";
} else {
  uid = localStorage.getItem("lucky_uid") || ("guest_" + Math.random().toString(36).slice(2, 10));
  localStorage.setItem("lucky_uid", uid);
}

/* ---------- 3. Состояние ---------- */
const STATE_KEY = "lucky_state_" + uid;
const DEFAULTS = {
  balance: 100, xp: 0,
  gifts: {},
  streak: 0, lastBonusDay: "",
  lastChest: 0,
  taskDate: "", taskProgress: {},
  achieved: [],
  gamesTotal: 0, winsTotal: 0
};

let state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STATE_KEY) || "{}") };

let saveTimer = null;
function save() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (db) {
      db.ref("users/" + uid).set({ ...state, name: myName, updated: Date.now() }).catch(() => {});
    }
  }, 500);
}

if (db) {
  db.ref("users/" + uid).once("value").then((snap) => {
    if (snap.exists()) {
      state = { ...DEFAULTS, ...snap.val() };
      saveLocal();
      renderAll();
    }
  }).catch(() => {});
}
function saveLocal() { localStorage.setItem(STATE_KEY, JSON.stringify(state)); }

/* ---------- 4. Утилиты ---------- */
function addBalance(n) {
  state.balance = Math.max(0, Math.round(state.balance + n));
  $("#balance").textContent = state.balance;
  save();
}
function levelOf(xp) { return Math.floor(Math.sqrt(xp / 50)) + 1; }

function addXP(n) {
  const before = levelOf(state.xp);
  state.xp += n;
  const after = levelOf(state.xp);
  $("#playerXP").textContent = state.xp;
  $("#playerLevel").textContent = after;
  if (after > before) toast(`Новый уровень: ${after}! 🎉`);
  save();
  renderCharacters();
}

function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 2200);
}

function showModal(emoji, title, sub) {
  $("#modalCard").textContent = emoji;
  $("#modalTitle").textContent = title;
  $("#modalRarity").textContent = sub;
  $("#modal").classList.remove("hidden");
}
$("#modalClose").addEventListener("click", () => $("#modal").classList.add("hidden"));

function dayKey(d = new Date()) {
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}

/* ---------- 5. Табы ---------- */
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((s) => s.classList.remove("active"));
    btn.classList.add("active");
    const target = $("#tab-" + btn.dataset.tab);
    if (target) target.classList.add("active");
    if (btn.dataset.tab === "top") renderTop();
    if (btn.dataset.tab === "tasks") renderTasks();
    if (btn.dataset.tab === "bonus") renderBonus();
  });
});

/* ---------- 6. Краш ---------- */
const RARITIES = {
  common:    { name: "Обычный",     chance: 55, color: "var(--r-common)" },
  rare:      { name: "Редкий",       chance: 25, color: "var(--r-rare)" },
  epic:      { name: "Эпический",    chance: 12, color: "var(--r-epic)" },
  legendary: { name: "Легендарный",  chance: 6,  color: "var(--r-legendary)" },
  mythic:    { name: "Мифический",   chance: 2,  color: "var(--r-mythic)" }
};

const crash = {
  phase: "idle", // idle | running
  bet: 0,
  mult: 1,
  crashPoint: 1,
  t0: 0,
  trace: [],
  justBusted: false
};

const cvs = $("#crashCanvas");
const ctx = cvs.getContext("2d");

function sizeCanvas() {
  const rect = cvs.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cvs.width = rect.width * dpr;
  cvs.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", sizeCanvas);

function genCrash() {
  // ~4% мгновенных крашей, средний домэдж ~5%
  if (Math.random() < 0.04) return 1.0;
  const r = Math.random();
  return Math.max(1.01, Math.floor((0.96 / (1 - r)) * 100) / 100);
}

function setBetControls(disabled) {
  ["#betMinus", "#betPlus"].forEach((s) => { $(s).disabled = disabled; });
  $("#betAmount").disabled = disabled;
  document.querySelectorAll(".quick-bets button").forEach((b) => { b.disabled = disabled; });
}

function startCrash() {
  const amt = Math.floor(Number($("#betAmount").value) || 0);
  if (amt < 10) return toast("Минимальная ставка — 10 🪙");
  if (amt > state.balance) return toast("Недостаточно монет 🪙");

  addBalance(-amt);
  addXP(3);
  state.gamesTotal++;
  bumpTask("games");

  crash.bet = amt;
  crash.crashPoint = genCrash();
  crash.mult = 1;
  crash.t0 = performance.now();
  crash.trace = [];
  crash.justBusted = false;
  crash.phase = "running";

  $("#multiplier").classList.remove("busted", "cashed");
  $("#crashStatus").textContent = "В полёте… забирай вовремя!";
  $("#crashAction").textContent = "ЗАБРАТЬ " + amt + " 🪙";
  $("#crashAction").classList.add("cashout");
  setBetControls(true);

  requestAnimationFrame(loop);
}

function cashOut() {
  if (crash.phase !== "running") return;
  const win = Math.floor(crash.bet * crash.mult);
  addBalance(win);
  addXP(5);
  state.winsTotal++;
  bumpTask("wins");

  $("#crashStatus").textContent = `Забрано на ${crash.mult.toFixed(2)}x · +${win} 🪙`;
  $("#multiplier").classList.add("cashed");
  endRound();
}

function bust() {
  crash.mult = crash.crashPoint;
  $("#crashStatus").textContent = `Краш на ${crash.crashPoint.toFixed(2)}x · −${crash.bet} 🪙`;
  $("#multiplier").classList.add("busted");
  crash.justBusted = true;
  endRound();
}

function endRound() {
  crash.phase = "idle";
  $("#crashAction").textContent = "СТАРТ";
  $("#crashAction").classList.remove("cashout");
  setBetControls(false);
  save();
  checkAchievements();
  draw();
}

function loop() {
  if (crash.phase !== "running") return;
  const t = (performance.now() - crash.t0) / 1000;
  crash.mult = Math.pow(1.0718, t); // ~+7% в секунду

  if (crash.mult >= crash.crashPoint) { bust(); return; }

  $("#multiplier").textContent = crash.mult.toFixed(2) + "x";
  const progress = Math.min(t / 8, 1);
  const yFrac = Math.min(Math.log(crash.mult) / Math.log(12), 0.95);
  crash.trace.push({ x: progress, y: yFrac });

  draw();
  requestAnimationFrame(loop);
}

function draw() {
  const w = cvs.clientWidth;
  const h = cvs.clientHeight;
  ctx.clearRect(0, 0, w, h);

  // сетка
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let gx = w / 8; gx < w; gx += w / 8) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
  }
  for (let gy = h / 4; gy < h; gy += h / 4) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }

  const trace = crash.trace;
  if (trace.length < 2) return;

  const color = crash.justBusted ? "#ff4d6d" : "#2ee6a8";
  const pts = trace.map((p) => ({ x: p.x * w, y: h - 10 - p.y * (h - 20) }));

  // заливка под кривой
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, crash.justBusted ? "rgba(255,77,109,.25)" : "rgba(46,230,168,.22)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.beginPath();
  ctx.moveTo(pts[0].x, h);
  pts.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineTo(pts[pts.length - 1].x, h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // линия
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // точка на конце
  const last = pts[pts.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/* ---------- 7. Управление ставкой ---------- */
$("#betMinus").addEventListener("click", () => {
  const inp = $("#betAmount");
  inp.value = Math.max(10, (Number(inp.value) || 10) - 10);
});
$("#betPlus").addEventListener("click", () => {
  const inp = $("#betAmount");
  inp.value = (Number(inp.value) || 0) + 10;
});
document.querySelectorAll(".quick-bets button").forEach((btn) => {
  btn.addEventListener("click", () => { $("#betAmount").value = btn.dataset.bet; });
});
$("#crashAction").addEventListener("click", () => {
  if (crash.phase === "idle") startCrash();
  else cashOut();
});

/* ---------- 8. Онлайн-лента (симуляция) ---------- */
const NAMES = ["Никита", "Алина", "Дмитрий", "Катя", "Максим", "София", "Артём", "Вика", "Глеб", "Настя"];
function feedEvent() {
  const el = $("#onlineFeed");
  if (el.querySelector(".online-event") && el.children.length === 1 && el.firstElementChild.textContent.includes("Ожидание")) {
    el.innerHTML = "";
  }
  const won = Math.random() < 0.55;
  const mult = (1 + Math.random() * 4).toFixed(2);
  const bet = (Math.floor(Math.random() * 20) + 1) * 50;
  const name = NAMES[Math.floor(Math.random() * NAMES.length)];
  const div = document.createElement("div");
  div.className = "online-event " + (won ? "win" : "lose");
  div.textContent = won
    ? `${name} забрал ${mult}x (+${Math.round(bet * mult)} 🪙)`
    : `${name} крашнулся на ${mult}x (−${bet} 🪙)`;
  el.prepend(div);
  while (el.children.length > 8) el.lastElementChild.remove();
}
setInterval(() => {
  if ($("#tab-crash").classList.contains("active")) feedEvent();
}, 3500);

/* ---------- 9. Подарки и коллекция ---------- */
const GIFTS = [
  { id: "g1",  name: "Розочка",    emoji: "🌹", price: 60,   rarity: "common" },
  { id: "g2",  name: "Леденец",    emoji: "🍭", price: 80,   rarity: "common" },
  { id: "g3",  name: "Мишка",      emoji: "🧸", price: 120,  rarity: "common" },
  { id: "g4",  name: "Свеча",      emoji: "🕯️", price: 180,  rarity: "rare" },
  { id: "g5",  name: "Подарок",    emoji: "🎁", price: 250,  rarity: "rare" },
  { id: "g6",  name: "Кубок",      emoji: "🏆", price: 450,  rarity: "epic" },
  { id: "g7",  name: "Алмаз",      emoji: "💎", price: 500,  rarity: "epic" },
  { id: "g8",  name: "Ракета",     emoji: "🚀", price: 900,  rarity: "legendary" },
  { id: "g9",  name: "Кольцо",     emoji: "💍", price: 1000, rarity: "legendary" },
  { id: "g10", name: "Джокер",     emoji: "🃏", price: 2200, rarity: "mythic" },
  { id: "g11", name: "Корона",     emoji: "👑", price: 2500, rarity: "mythic" }
];

function rollGift() {
  const total = Object.values(RARITIES).reduce((s, r) => s + r.chance, 0);
  let r = Math.random() * total;
  let rarity = "common";
  for (const [key, val] of Object.entries(RARITIES)) {
    if (r < val.chance) { rarity = key; break; }
    r -= val.chance;
  }
  const pool = GIFTS.filter((g) => g.rarity === rarity);
  return pool[Math.floor(Math.random() * pool.length)];
}

function buyGift(id) {
  const g = GIFTS.find((x) => x.id === id);
  if (!g) return;
  if (state.balance < g.price) return toast("Недостаточно монет 🪙");
  addBalance(-g.price);
  addXP(10);
  bumpTask("giftsBought");
  state.gifts[id] = (state.gifts[id] || 0) + 1;
  save();
  renderGifts();
  renderCollection();
  showModal(g.emoji, g.name, RARITIES[g.rarity].name + " · куплено");
}

function renderGifts() {
  const grid = $("#giftGrid");
  grid.innerHTML = "";
  GIFTS.forEach((g) => {
    const card = document.createElement("div");
    card.className = "gift-card rarity-" + g.rarity;
    card.innerHTML = `
      <div class="gift-emoji">${g.emoji}</div>
      <div class="gift-name">${g.name}</div>
      <div class="gift-rarity">${RARITIES[g.rarity].name}</div>
      <button class="gift-buy">Купить ${g.price} 🪙</button>`;
    card.querySelector(".gift-buy").addEventListener("click", () => buyGift(g.id));
    grid.appendChild(card);
  });
}

function renderCollection() {
  const grid = $("#collectionGrid");
  grid.innerHTML = "";
  let owned = 0;
  GIFTS.forEach((g) => {
    const count = state.gifts[g.id] || 0;
    if (count > 0) owned++;
    const card = document.createElement("div");
    card.className = "gift-card rarity-" + g.rarity + (count ? "" : " gift-locked");
    card.innerHTML = `
      ${count > 1 ? `<div class="gift-count">×${count}</div>` : ""}
      <div class="gift-emoji">${count ? g.emoji : "❔"}</div>
      <div class="gift-name">${g.name}</div>
      <div class="gift-rarity">${RARITIES[g.rarity].name}</div>`;
    grid.appendChild(card);
  });
  $("#collectionCount").textContent = `${owned} / ${GIFTS.length} собрано`;
}

/* ---------- 10. Персонажи ---------- */
const CHARACTERS = [
  { id: "c1", name: "Новичок", emoji: "🙂", lvl: 1 },
  { id: "c2", name: "Фортуна", emoji: "🍀", lvl: 3 },
  { id: "c3", name: "Туз",     emoji: "🃏", lvl: 5 },
  { id: "c4", name: "Акула",   emoji: "🦈", lvl: 8 },
  { id: "c5", name: "Король",  emoji: "👑", lvl: 12 }
];

function renderCharacters() {
  const lvl = levelOf(state.xp);
  const grid = $("#characterGrid");
  grid.innerHTML = "";
  CHARACTERS.forEach((c) => {
    const unlocked = lvl >= c.lvl;
    const card = document.createElement("div");
    card.className = "gift-card" + (unlocked ? "" : " gift-locked");
    card.innerHTML = `
      <div class="gift-emoji">${unlocked ? c.emoji : "🔒"}</div>
      <div class="gift-name">${c.name}</div>
      <div class="gift-rarity" style="color: var(--muted)">
        ${unlocked ? "Открыт" : "С уровня " + c.lvl}
      </div>`;
    grid.appendChild(card);
  });
  $("#playerLevel").textContent = lvl;
  $("#playerXP").textContent = state.xp;
}

/* ---------- 11. Ежедневный бонус и сундук ---------- */
const BONUS_REWARDS = [50, 75, 100, 125, 150, 200, 300];

function renderBonus() {
  const grid = $("#dailyBonusGrid");
  grid.innerHTML = "";
  const claimedToday = state.lastBonusDay === dayKey();
  for (let d = 1; d <= 7; d++) {
    const done = state.streak >= d && !(d === Math.min(state.streak, 7) && !claimedToday);
    const isToday = claimedToday ? state.streak === d : state.streak + 1 === d;
    const cell = document.createElement("div");
    cell.className = "bonus-day" + (done ? " done" : isToday ? " today" : "");
    cell.innerHTML = `
      <div class="day">День ${d}</div>
      <div class="reward">${done ? "✓" : "+" + BONUS_REWARDS[d - 1]}</div>`;
    grid.appendChild(cell);
  }
  $("#streakCount").textContent = state.streak;
  $("#streakDay").textContent = claimedToday ? state.streak : state.streak + 1;
}

function claimBonus() {
  const today = dayKey();
  if (state.lastBonusDay === today) return toast("Бонус уже получен сегодня");
  const yesterday = dayKey(new Date(Date.now() - 864e5));
  state.streak = state.lastBonusDay === yesterday ? state.streak + 1 : 1;
  state.lastBonusDay = today;
  const reward = BONUS_REWARDS[Math.min(state.streak, 7) - 1];
  addBalance(reward);
  addXP(15);
  bumpTask("bonus");
  save();
  renderBonus();
  toast(`Бонус дня: +${reward} 🪙`);
}

function chestReady() { return Date.now() - state.lastChest >= 3 * 3600e3; }

function renderChest() {
  const el = $("#chestTimer");
  const btn = $("#chestBtn");
  if (chestReady()) {
    el.textContent = "Доступен!";
    btn.disabled = false;
  } else {
    const left = 3 * 3600e3 - (Date.now() - state.lastChest);
    const h = Math.floor(left / 3600e3);
    const m = Math.floor((left % 3600e3) / 60e3);
    el.textContent = `Откроется через ${h} ч ${m} мин`;
    btn.disabled = true;
  }
}

function openChest() {
  if (!chestReady()) return;
  state.lastChest = Date.now();
  const g = rollGift();
  const coins = Math.floor(Math.random() * 200) + 50;
  addBalance(coins);
  addXP(20);
  bumpTask("chests");
  const owned = (state.gifts[g.id] || 0) + 1;
  state.gifts[g.id] = owned;
  save();
  renderCollection();
  renderChest();
  showModal(g.emoji, g.name, RARITIES[g.rarity].name + ` · +${coins} 🪙`);
}

$("#chestBtn").addEventListener("click", openChest);
setInterval(renderChest, 30e3);

/* ---------- 12. Задания и достижения ---------- */
const TASKS = [
  { id: "games3", text: "Сыграть 3 игры в Краш",     goal: 3, key: "games",      reward: 100 },
  { id: "win1",   text: "Победить в Краше",           goal: 1, key: "wins",       reward: 150 },
  { id: "buy1",   text: "Купить подарок",             goal: 1, key: "giftsBought", reward: 100 },
  { id: "bonus1", text: "Забрать ежедневный бонус",   goal: 1, key: "bonus",      reward: 75 },
  { id: "chest1", text: "Открыть сундук",             goal: 1, key: "chests",     reward: 100 }
];

function ensureTasks() {
  const d = dayKey();
  if (state.taskDate !== d) {
    state.taskDate = d;
    state.taskProgress = {};
  }
}

function bumpTask(key, n = 1) {
  ensureTasks();
  state.taskProgress[key] = (state.taskProgress[key] || 0) + n;
  save();
  renderTasks();
}

function claimTask(taskId) {
  ensureTasks();
  const t = TASKS.find((x) => x.id === taskId);
  const claimed = state.taskProgress["claimed_" + taskId];
  if (!t || claimed || (state.taskProgress[t.key] || 0) < t.goal) return;
  state.taskProgress["claimed_" + taskId] = 1;
  addBalance(t.reward);
  addXP(10);
  save();
  renderTasks();
  toast(`Задание выполнено: +${t.reward} 🪙`);
}

function renderTasks() {
  ensureTasks();
  const grid = $("#tasksGrid");
  grid.innerHTML = "";
  TASKS.forEach((t) => {
    const prog = Math.min(state.taskProgress[t.key] || 0, t.goal);
    const claimed = state.taskProgress["claimed_" + t.id];
    const done = prog >= t.goal;
    const row = document.createElement("div");
    row.className = "task-row" + (done && claimed ? " done" : "");
    row.innerHTML = `
      <div class="task-info">
        <div class="title">${t.text}</div>
        <div class="sub">${prog} / ${t.goal} · награда ${t.reward} 🪙</div>
        <div class="progress"><i style="width:${(prog / t.goal) * 100}%"></i></div>
      </div>
      <button class="gift-claim" style="width:auto; padding: 8px 14px;" ${done && !claimed ? "" : "disabled"}>
        ${claimed ? "✓" : "Забрать"}
      </button>`;
    row.querySelector(".gift-claim").addEventListener("click", () => claimTask(t.id));
    grid.appendChild(row);
  });
}

const ACHIEVEMENTS = [
  { id: "a1", title: "Первая победа",  desc: "Победить в Краше",            check: (s) => s.winsTotal >= 1 },
  { id: "a2", title: "Ветеран",        desc: "Сыграть 25 игр",              check: (s) => s.gamesTotal >= 25 },
  { id: "a3", title: "Коллекционер",   desc: "5 разных подарков",           check: (s) => Object.keys(s.gifts).length >= 5 },
  { id: "a4", title: "Состоятельный",  desc: "Иметь 1000 монет",            check: (s) => s.balance >= 1000 },
  { id: "a5", title: "Легенда",        desc: "Достичь 10 уровня",           check: (s) => levelOf(s.xp) >= 10 }
];

function renderAchievements() {
  const grid = $("#achievementsGrid");
  grid.innerHTML = "";
  ACHIEVEMENTS.forEach((a) => {
    const got = state.achieved.includes(a.id);
    const row = document.createElement("div");
    row.className = "task-row" + (got ? " done" : "");
    row.innerHTML = `
      <div class="task-info">
        <div class="title">${a.title}</div>
        <div class="sub">${a.desc} · награда 200 🪙</div>
      </div>`;
    grid.appendChild(row);
  });
}

function checkAchievements() {
  let changed = false;
  ACHIEVEMENTS.forEach((a) => {
    if (!state.achieved.includes(a.id) && a.check(state)) {
      state.achieved.push(a.id);
      changed = true;
      toast(`Достижение: ${a.title} (+200 🪙)`);
      addBalance(200);
    }
  });
  if (changed) { save(); renderAchievements(); }
}

/* ---------- 13. Топ игроков ---------- */
const BOTS = [
  { name: "Никита", bal: 5400 }, { name: "Алина", bal: 4300 },
  { name: "Дмитрий", bal: 3100 }, { name: "Катя", bal: 2500 },
  { name: "Максим", bal: 1800 }, { name: "София", bal: 1200 }
];

async function renderTop() {
  const grid = $("#topGrid");
  grid.innerHTML = "";
  let list = [];

  if (db) {
    try {
      const snap = await db.ref("users").orderByChild("balance").limitToLast(20).once("value");
      snap.forEach((ch) => {
        const v = ch.val();
        if (v && typeof v.balance === "number") {
          list.push({ name: v.name || "Игрок", bal: v.balance, uid: ch.key });
        }
      });
    } catch (e) { /* перейдём на заглушку */ }
  }

  if (!list.length) list = BOTS.map((b) => ({ ...b, uid: null }));
  if (!list.some((u) => u.uid === uid)) list.push({ name: myName, bal: state.balance, uid });

  list.sort((a, b) => b.bal - a.bal);
  list.slice(0, 10).forEach((u, i) => {
    const row = document.createElement("div");
    row.className = "top-row" + (u.uid === uid ? " me" : "");
    row.innerHTML = `
      <div class="rank">${i + 1}</div>
      <div class="name">${u.name}${u.uid === uid ? " (вы)" : ""}</div>
      <div class="score">${u.bal} 🪙</div>`;
    grid.appendChild(row);
  });
}

/* ---------- 14. Старт ---------- */
function renderAll() {
  $("#balance").textContent = state.balance;
  renderGifts();
  renderCollection();
  renderCharacters();
  renderBonus();
  renderChest();
  renderTasks();
  renderAchievements();
}

sizeCanvas();
draw();
renderAll();
toast("Добро пожаловать в Lucky! 🎉");
