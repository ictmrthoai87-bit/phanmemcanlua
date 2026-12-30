// Gộp src/ thành một file HTML duy nhất để chép đi và mở trực tiếp: node build.js
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${read('styles.css')}</style>`)
  // pdf.js (Apache-2.0, xem vendor/LICENSE-pdfjs) được nhúng thẳng để chạy không cần mạng.
  .replace(/<script src="((?:\.\.\/vendor\/)?[\w.-]+\.js)"><\/script>/g, (m, f) => `<script>\n${read(f)}</script>`);
fs.writeFileSync(path.join(__dirname, 'PhanMemLuong.html'), html);
