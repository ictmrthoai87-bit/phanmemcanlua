// Gộp src/ thành một file HTML duy nhất để chép đi và mở trực tiếp: node build.js
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${read('styles.css')}</style>`)
  .replace('<script src="engine.js"></script>', () => `<script>\n${read('engine.js')}</script>`)
  .replace('<script src="xlsx.js"></script>', () => `<script>\n${read('xlsx.js')}</script>`)
  .replace('<script src="app.js"></script>', () => `<script>\n${read('app.js')}</script>`);
fs.writeFileSync(path.join(__dirname, 'PhanMemLuong.html'), html);
