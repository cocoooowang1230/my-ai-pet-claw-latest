const fs = require('node:fs');
const { createHash } = require('node:crypto');
const demoVersion = createHash('sha256').update(fs.readFileSync('demo.mjs')).digest('hex').slice(0, 12);
const demoImport = `import { demoFetch } from './demo.mjs?v=${demoVersion}';\nconst fetch = demoFetch;`;

const source = fs.readFileSync('public/index.html', 'utf8');
const marker = '<script type="module">';
if (!source.includes(marker)) throw new Error('Game module entry point missing');

const page = source
  .replace('</head>', '<link rel="stylesheet" href="/demo-rewards.css"></head>')
  .replace(marker, `${marker}
${demoImport}
import { setupRewards } from './demo-rewards.mjs';`)
  .replace('驚喜球機已連線 · 每次 10 示範 credits', '展示模式 · 每次 10 示範 credits · 進度僅保留在此分頁');

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', page);
fs.copyFileSync('demo.mjs', 'dist/demo.mjs');
fs.copyFileSync('demo-rewards.mjs', 'dist/demo-rewards.mjs');
fs.copyFileSync('demo-rewards.css', 'dist/demo-rewards.css');
fs.copyFileSync('public/classic.html', 'dist/classic.html');

const admin = fs.readFileSync('public/admin.html', 'utf8')
  .replace('<h1>PetClaw 驚喜球後台</h1>', '<h1>PetClaw 展示後台</h1><p>免登入。設定與紀錄僅保留在此分頁，關閉分頁後重置。</p>')
  .replace('<button id="logout">登出</button>', '<button id="logout" hidden>登出</button>')
  .replace('匿名玩家依瀏覽器識別；伺服器保存全部紀錄。', '以下是此分頁的試玩紀錄。')
  .replace('<script src="/admin.js" defer>', '<script type="module" src="/demo-admin.mjs">');
fs.writeFileSync('dist/admin.html', admin);
fs.writeFileSync('dist/demo-admin.mjs', demoImport + '\n' + fs.readFileSync('public/admin.js', 'utf8'));
