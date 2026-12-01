const fs = require('node:fs');

const source = fs.readFileSync('public/index.html', 'utf8');
const marker = '<script type="module">';
if (!source.includes(marker)) throw new Error('Game module entry point missing');

const page = source
  .replace(marker, `<style>#options { display: none }</style>
${marker}
import { demoFetch as fetch } from './demo.mjs';`)
  .replace('驚喜球機已連線 · 每次 10 示範 credits', '展示模式 · 每次 10 示範 credits · 重新整理重置');

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', page);
fs.copyFileSync('demo.mjs', 'dist/demo.mjs');
