// ========== ADMIN PANEL (скрытая, демо) ==========
const ADMIN_PASSWORD = 'lucky2024'; // ← поменяйте на свой

const adminOverlay = $('adminOverlay');
const adminLogin = $('adminLogin');
const adminPanel = $('adminPanel');
const adminPasswordInput = $('adminPassword');

function openAdmin() {
  adminOverlay.classList.remove('hidden');
  adminLogin.style.display = 'block';
  adminPanel.style.display = 'none';
  adminPasswordInput.value = '';
  setTimeout(() => adminPasswordInput.focus(), 100);
}

function closeAdmin() {
  adminOverlay.classList.add('hidden');
}

function refreshAdminStats() {
  $('adminBalance').textContent = state.balance;
  $('adminLevel').textContent = state.level;
  $('adminGifts').textContent = state.ownedGifts.size;
}

// Открытие: 5 тапов по логотипу
let logoClicks = 0;
let logoTimer = null;
document.querySelector('.logo').addEventListener('click', () => {
  logoClicks++;
  clearTimeout(logoTimer);
  logoTimer = setTimeout(() => { logoClicks = 0; }, 1500);
  if (logoClicks >= 5) {
    logoClicks = 0;
    openAdmin();
  }
});

// Открытие: ?admin=1 в URL
if (new URLSearchParams(location.search).get('admin') === '1') {
  openAdmin();
}

// Логин
$('adminLoginBtn').addEventListener('click', () => {
  if (adminPasswordInput.value === ADMIN_PASSWORD) {
    adminLogin.style.display = 'none';
    adminPanel.style.display = 'block';
    refreshAdminStats();
    toast('🔓 Админ-режим');
  } else {
    toast('Неверный пароль', true);
  }
});

$('adminPasswordInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('adminLoginBtn').click();
});

$('adminCancelBtn').addEventListener('click', closeAdmin);
$('adminClose').addEventListener('click', closeAdmin);

// Действия
$('adminAddChips').addEventListener('click', () => {
  state.balance += 10000;
  updateBalance();
  refreshAdminStats();
  toast('+10 000 🪙');
});

$('adminAddXP').addEventListener('click', () => {
  addXP(1000);
  refreshAdminStats();
  toast('+1 000 XP');
});

$('adminUnlockChars').addEventListener('click', () => {
  // Поднимаем уровень до максимального требования персонажа
  const maxReq = Math.max(...CHARACTERS.map(c => c.levelReq));
  state.level = Math.max(state.level, maxReq);
  state.xp = 0;
  updatePlayerStats();
  updateBalance();
  renderCharacters();
  refreshAdminStats();
  toast(`Уровень ${state.level}, все персонажи открыты`);
});

$('adminGiveGifts').addEventListener('click', () => {
  GIFTS.forEach(g => state.ownedGifts.add(g.id));
  saveState();
  renderGifts();
  renderCollection();
  refreshAdminStats();
  toast('Все подарки выданы');
});

$('adminReset').addEventListener('click', () => {
  if (!confirm('Точно сбросить весь прогресс?')) return;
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
  refreshAdminStats();
  toast('Сброс выполнен');
});