/* Tạo file .xlsx tối giản (zip không nén). Chuỗi luôn là ô văn bản nên số tài khoản giữ số 0 đầu. */
(function (root) {
  'use strict';
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = [];
    let offset = 0;
    const pack = (spec) => {
      const out = new Uint8Array(spec.reduce((a, [n]) => a + n, 0)), v = new DataView(out.buffer);
      let at = 0;
      for (const [n, val] of spec) { if (n === 2) v.setUint16(at, val, true); else v.setUint32(at, val, true); at += n; }
      return out;
    };
    for (const [name, text] of files) {
      const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data), len = data.length;
      const local = pack([[4, 0x04034b50], [2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc], [4, len], [4, len], [2, nb.length], [2, 0]]);
      dir.push(pack([[4, 0x02014b50], [2, 20], [2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc], [4, len], [4, len], [2, nb.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), nb);
      parts.push(local, nb, data);
      offset += local.length + nb.length + len;
    }
    const size = dir.reduce((a, x) => a + x.length, 0);
    const end = pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]]);
    const all = [...parts, ...dir, end];
    const out = new Uint8Array(all.reduce((a, x) => a + x.length, 0));
    all.reduce((at, x) => { out.set(x, at); return at + x.length; }, 0);
    return out;
  }

  const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const column = (i) => (i < 26 ? '' : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

  function build(rows) {
    const sheet = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => {
      const ref = column(x) + (y + 1);
      return typeof v === 'number' ? `<c r="${ref}" s="1"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr" s="2"><is><t>${xml(v === undefined || v === null ? '' : v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    return zip([
      ['[Content_Types].xml', `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`],
      ['_rels/.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${head}<styleSheet xmlns="${main}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="3" applyNumberFormat="1"/><xf numFmtId="49" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${head}<worksheet xmlns="${main}"><cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/><col min="3" max="40" width="14" customWidth="1"/></cols><sheetData>${sheet}</sheetData></worksheet>`],
    ]);
  }

  // Bỏ dấu tiếng Việt: nhiều ngân hàng yêu cầu tên và nội dung không dấu.
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

  const api = { build, plain };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Xlsx = api;
})(this);
