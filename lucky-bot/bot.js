const { Telegraf, Markup } = require('telegraf');

const BOT_TOKEN = '9207662909:AAFoPRHDEx9Oc572Du_YVomwAG5w9OKrRUI'; // получить у @BotFather
const ADMIN_IDS = [7378573053];       // замените на ваш ID из @userinfobot

const bot = new Telegraf(BOT_TOKEN);

function isAdmin(ctx) {
  return ADMIN_IDS.includes(ctx.from.id);
}

bot.command('admin', async (ctx) => {
  if (!isAdmin(ctx)) {
    return ctx.reply('⛔ У вас нет прав администратора.');
  }

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('📊 Статистика', 'admin_stats')],
    [Markup.button.callback('💰 Выдать фишки', 'admin_chips')],
    [Markup.button.callback('🔄 Сбросить прогресс', 'admin_reset')],
  ]);

  await ctx.reply('🔧 *Админ-панель Lucky*\nВыберите действие:', {
    parse_mode: 'Markdown',
    ...keyboard,
  });
});

bot.action('admin_stats', async (ctx) => {
  if (!isAdmin(ctx)) return ctx.answerCbQuery('Нет прав');
  await ctx.answerCbQuery();
  await ctx.reply('📊 Статистика: (здесь можно показать данные из БД)');
});

bot.action('admin_chips', async (ctx) => {
  if (!isAdmin(ctx)) return ctx.answerCbQuery('Нет прав');
  await ctx.answerCbQuery();
  await ctx.reply('💰 Введите сумму для выдачи: /give 10000');
});

bot.action('admin_reset', async (ctx) => {
  if (!isAdmin(ctx)) return ctx.answerCbQuery('Нет прав');
  await ctx.answerCbQuery();
  await ctx.reply('🔄 Прогресс сброшен (демо).');
});

bot.command('give', async (ctx) => {
  if (!isAdmin(ctx)) return ctx.reply('⛔ Нет прав.');
  const parts = ctx.message.text.split(' ');
  const amount = parseInt(parts[1]) || 0;
  if (amount <= 0) return ctx.reply('Укажите сумму: /give 10000');
  await ctx.reply(`✅ Выдано ${amount} фишек (демо).`);
});

bot.launch();
console.log('Бот запущен');