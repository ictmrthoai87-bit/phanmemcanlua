/* Đọc bảng kê (xlsx, csv, dán từ Excel) và ghép tên người làm, dịch vụ. Không đụng giao diện. */
(function (root) {
  'use strict';
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

  // ---------- đọc file ----------
  const unxml = (s) => s.replace(/&(#x?[0-9a-fA-F]+|lt|gt|quot|apos|amp);/g, (m, e) => {
    if (e[0] !== '#') return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e];
    const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1);
    return code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });
  const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join('');

  async function unzip(bytes, wanted) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('Không phải file .xlsx (file .xls cũ cần lưu lại thành .xlsx).');
    const out = {};
    let at = v.getUint32(end + 16, true);
    for (let i = 0; i < v.getUint16(end + 10, true); i++) {
      const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), local = v.getUint32(at + 42, true);
      const nameLen = v.getUint16(at + 28, true);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
      if (wanted.test(name)) {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        let data = bytes.subarray(start, start + size);
        if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        out[name] = new TextDecoder().decode(data);
      }
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return out;
  }

  // Trang tính đầu tiên -> mảng dòng; ô số giữ kiểu số.
  async function readXlsx(bytes) {
    const files = await unzip(bytes, /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/);
    const shared = [...(files['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
    const name = Object.keys(files).filter((n) => n.includes('worksheets')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
    if (!name) throw new Error('File không có trang tính.');
    const rows = [];
    for (const row of files[name].matchAll(/<row[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const cells = [];
      for (const c of (row[1] || '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /r="([A-Z]+)/.exec(c[1]), type = (/t="(\w+)"/.exec(c[1]) || [])[1], body = c[2] || '';
        const col = ref ? [...ref[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cells.length;
        const val = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
        cells[col] = type === 's' ? shared[+val] || '' : type === 'inlineStr' ? texts(body) : type === 'str' ? unxml(val || '') : val === undefined ? '' : +val;
      }
      rows.push(Array.from(cells, (x) => (x === undefined ? '' : x)));
    }
    return rows;
  }

  function readText(text) {
    text = String(text).replace(/^\ufeff/, '');
    const first = text.split(/\r?\n/)[0];
    const sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === sep) { rows[rows.length - 1].push(cell); cell = ''; }
      else if (ch === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (ch !== '\r') cell += ch;
    }
    rows[rows.length - 1].push(cell);
    return rows;
  }

  // ---------- PDF: dựng lại bảng từ vị trí chữ ----------
  // items: { str, x, y, w, h, page }, y tính từ dưới lên như trong PDF.
  function pdfRows(items) {
    const lines = [];
    const sorted = items.filter((t) => t.str.trim()).sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    for (const t of sorted) {
      const last = lines[lines.length - 1];
      if (last && last.page === t.page && Math.abs(last.y - t.y) <= (t.h || 8) * 0.5) last.items.push(t);
      else lines.push({ page: t.page, y: t.y, items: [t] });
    }
    // Gộp các mảnh chữ sát nhau thành một ô.
    const cells = lines.map((l) => l.items.sort((a, b) => a.x - b.x).reduce((out, t) => {
      const c = out[out.length - 1], h = t.h || 8, gap = c ? t.x - c.end : 0;
      if (c && gap < h * 0.8) { c.text += (gap > h * 0.15 && !c.text.endsWith(' ') ? ' ' : '') + t.str; c.end = Math.max(c.end, t.x + t.w); }
      else out.push({ text: t.str, start: t.x, end: t.x + t.w });
      return out;
    }, []));
    const headAt = cells.findIndex((c) => findColumns([c.map((x) => x.text.trim())]));
    if (headAt < 0) return cells.map((c) => c.map((x) => x.text.trim()));
    // Cột = các dải ngang có chữ; khoảng trống xuyên suốt bảng là ranh giới.
    const spans = cells.slice(headAt).filter((c) => c.length >= 3).flat().map((c) => [c.start, c.end]).sort((a, b) => a[0] - b[0]);
    const columns = [];
    for (const [s, e] of spans) {
      const last = columns[columns.length - 1];
      if (last && s <= last[1]) last[1] = Math.max(last[1], e); else columns.push([s, e]);
    }
    return cells.slice(headAt).map((line) => {
      const row = columns.map(() => '');
      for (const c of line) {
        const mid = (c.start + c.end) / 2;
        let best = 0, dist = Infinity;
        columns.forEach(([s, e], n) => { const d = mid < s ? s - mid : mid > e ? mid - e : 0; if (d < dist) { best = n; dist = d; } });
        row[best] = (row[best] + ' ' + c.text.trim()).trim();
      }
      return row;
    });
  }

  async function readPdf(bytes, pdfjs) {
    // isEvalSupported:false chặn lỗi chạy mã qua phông chữ (CVE-2024-4367).
    const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
    const doc = await task.promise;
    const items = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent();
      for (const t of content.items) items.push({ str: t.str.normalize('NFC'), x: t.transform[4], y: t.transform[5], w: t.width, h: t.height, page });
    }
    await task.destroy();
    return items.some((t) => t.str.trim()) ? pdfRows(items) : null; // null = bản scan, không có chữ
  }

  // ---------- hiểu dữ liệu ----------
  // Mỗi cột có các tên theo thứ tự ưu tiên (báo cáo HIS thường có nhiều cột người, nhiều cột ngày).
  const HEADERS = {
    day: [/^(ngay|gio|thoi gian|ngay gio) (thuc hien|lam|tra ket qua|tra kq)$/, /^ngay( th)?$/],
    person: [/^(ten )?(nguoi|bac si|bs|ktv|ky thuat vien|phau thuat vien|ptv)( thuc hien| lam)( chinh)?$/, /^ten nguoi (thuc hien|lam)$/, /^(bac si|bs|ktv|ky thuat vien|phau thuat vien|ptv)( chinh)?$/, /^(nhan vien|ho( va)? ten( nhan vien)?)$/],
    service: [/^(ten )?(dich vu( ky thuat)?|dvkt|thu thuat|phau thuat|ky thuat|pttt)( thuc hien)?$/, /^noi dung$/],
    qty: [/^(so (ca|luong|luot|lan)( thuc hien)?|sl( thuc hien)?|luot)$/],
    price: [/^((don )?gia( dich vu| 1 ca)?|thanh tien 1 ca)( \((d|vnd)\))?$/],
    pct: [/^(%|ty le|ti le|% (duoc )?huong|ty le %|% hoa hong)$/],
  };

  function findColumns(rows) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const titles = rows[i].map(plain);
      const patientList = titles.some((t) => /^(ma (bn|benh nhan|y te)|ten benh nhan)$/.test(t));
      const cols = {};
      for (const [key, patterns] of Object.entries(HEADERS)) {
        // Trong danh sách bệnh nhân, "Họ tên" là tên người bệnh, không phải người thực hiện.
        const usable = key === 'person' && patientList ? patterns.slice(0, -1) : patterns;
        for (const re of usable) {
          const x = titles.findIndex((t) => re.test(t));
          if (x >= 0) { cols[key] = x; break; }
        }
      }
      if (cols.person !== undefined && cols.service !== undefined) return { at: i, cols };
    }
    return null;
  }

  // "1.500.000", "1,500,000", "1.500.000,5", 1500000
  function toNumber(v) {
    if (typeof v === 'number') return v;
    let s = String(v || '').replace(/[\s%đ]|vnd/gi, '');
    if (s === '') return NaN;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN;
  }

  // Trả về {day, month?}; month dạng yyyy-mm nếu file có ghi.
  function toDate(v) {
    const pad = (n) => String(n).padStart(2, '0');
    if (typeof v === 'number' && v > 20000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
      return { day: d.getUTCDate(), month: d.toISOString().slice(0, 7) };
    }
    const s = String(v).trim().replace(/^\d{1,2}[:h]\d{2}(:\d{2})?\s+/, '').replace(/\s+\d{1,2}[:h]\d{2}(:\d{2})?$/, ''); // bỏ giờ kèm theo
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (m) return { day: +m[3], month: `${m[1]}-${pad(m[2])}` };
    m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/.exec(s); // ngày/tháng/năm kiểu Việt Nam
    if (m) return { day: +m[1], month: m[3] ? `${m[3]}-${pad(m[2])}` : undefined, monthOnly: pad(m[2]) };
    return /^\d{1,2}$/.test(s) ? { day: +s } : { day: NaN };
  }

  const bare = (s) => plain(s).replace(/^((bs|bac si|ths|ts|cn|dd|ktv|ys|ds|dr|ckii|cki|ck2|ck1)\b\.?\s*)+/, '');

  // match: 'dung' (chắc chắn), 'gan' (cần xem lại), '' (không nhận ra).
  function matchPerson(text, employees) {
    const raw = String(text || '').trim().toLowerCase();
    if (!raw) return { id: '', match: '' };
    const one = (list, match) => (list.length === 1 ? { id: list[0].id, match } : null);
    const key = bare(text);
    return one(employees.filter((e) => e.code && e.code.trim().toLowerCase() === raw), 'dung')
      || one(employees.filter((e) => e.name.trim().toLowerCase() === raw), 'dung')
      || one(employees.filter((e) => bare(e.name) === key), 'dung')
      || (key && one(employees.filter((e) => (' ' + bare(e.name)).endsWith(' ' + key)), 'gan'))
      || { id: '', match: '' };
  }

  function analyze(rows, { employees, services, month, existing }) {
    const head = findColumns(rows);
    if (!head) throw new Error('Không tìm thấy dòng tiêu đề. Cần ít nhất cột "Người thực hiện" và "Dịch vụ".');
    const { cols } = head;
    const get = (r, k) => (cols[k] === undefined || r[cols[k]] === undefined ? '' : r[cols[k]]);
    const sig = (c) => [c.day, c.empId, plain(c.name), c.qty, c.price, c.pct].join('|');
    const seen = new Set((existing || []).map(sig));
    const out = [];
    rows.slice(head.at + 1).forEach((r, i) => {
      const person = String(get(r, 'person')).trim(), service = String(get(r, 'service')).trim();
      if (!person && !service) return;
      if (findColumns([r])) return; // tiêu đề lặp lại ở trang sau
      if (/^(tong|cong)\b/.test(plain(person || service))) return;
      const svc = services.find((s) => plain(s.name) === plain(service));
      const date = toDate(get(r, 'day'));
      const given = (k, fallback) => (String(get(r, k)).trim() === '' ? fallback : toNumber(get(r, k)));
      let pct = given('pct', svc ? +svc.pct : NaN);
      if (typeof get(r, 'pct') === 'number' && pct > 0 && pct < 1) pct = Math.round(pct * 10000) / 100; // ô định dạng % của Excel
      const item = {
        line: head.at + 2 + i, person, name: svc ? svc.name : service, group: svc ? svc.group : undefined, day: date.day,
        qty: given('qty', 1), price: given('price', svc ? +svc.price : NaN), pct,
      };
      Object.assign(item, matchPerson(person, employees));
      item.empId = item.id;
      delete item.id;
      const errors = [];
      const last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
      if (!(item.day >= 1 && item.day <= last)) errors.push('ngày không hợp lệ');
      if ((date.month && date.month !== month) || (date.monthOnly && date.monthOnly !== month.slice(5))) errors.push('khác kỳ lương đang chọn');
      if (!service) errors.push('thiếu dịch vụ');
      if (!(item.qty > 0)) errors.push('số ca không hợp lệ');
      if (!(item.price >= 0)) errors.push('thiếu giá (thêm dịch vụ vào danh mục)');
      if (!(item.pct >= 0 && item.pct <= 100)) errors.push('thiếu hoặc sai %');
      item.errors = errors;
      item.duplicate = !!item.empId && seen.has(sig(item));
      out.push(item);
    });
    return out;
  }

  const api = { plain, pdfRows, readPdf, readXlsx, readText, findColumns, toNumber, toDate, matchPerson, analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Import = api;
})(this);
