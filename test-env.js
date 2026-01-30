// test-env.mjs - ES Module
import 'dotenv/config';

console.log('🔍 Testing environment variables...\n');

const required = [
  'DATABASE_URL',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_ALERT_CHANNEL'
];

const optional = [
  'TWITTER_COOKIES',
  'TELEGRAM_API_ID',
  'TELEGRAM_API_HASH',
  'ETH_RPC_URL',
  'BSC_RPC_URL'
];

console.log('✅ REQUIRED Variables:');
required.forEach(key => {
  const value = process.env[key];
  if (value) {
    console.log(`  ${key}: ${key.includes('TOKEN') || key.includes('PASSWORD') ? '***SET***' : 'Set'}`);
  } else {
    console.log(`  ❌ ${key}: MISSING`);
  }
});

console.log('\n📊 OPTIONAL Variables:');
optional.forEach(key => {
  const value = process.env[key];
  console.log(`  ${key}: ${value ? 'Set' : 'Not set'}`);
});

console.log('\n📋 Current Configuration:');
console.log(`Database: ${process.env.DATABASE_URL?.includes('mysql') ? 'MySQL' : 'Unknown'}`);
console.log(`Telegram Bot: ${process.env.TELEGRAM_BOT_TOKEN ? '✅ Configured' : '❌ Not set'}`);
console.log(`Alert Channel: ${process.env.TELEGRAM_ALERT_CHANNEL || '❌ Not set'}`);
console.log(`Twitter: ${process.env.TWITTER_COOKIES ? '✅ Ready' : '⚠️ Not configured'}`);