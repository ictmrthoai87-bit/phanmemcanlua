// Kiểm thử phép tính lương: node --test test.js
const test = require('node:test');
const assert = require('node:assert');
const E = require('./src/engine.js');

const settings = { region: 1, restDays: [0], kpcd: true };
const full = (month, extra) => {
  const days = {};
  for (let d = 1; d <= E.daysInMonth(month); d++) if (E.weekday(month, d) !== 0) days[d] = 'X';
  return Object.assign({ days }, extra);
};
const emp = (o) => Object.assign({ type: 'hdld', insured: 'du', baseSalary: 30000000 }, o);

test('tham số đổi theo thời điểm', () => {
  assert.equal(E.legalFor('2026-06').baseSalary, 2340000);
  assert.equal(E.legalFor('2026-12').baseSalary, 2530000);
  assert.equal(E.legalFor('2026-12').regionMin[0], 5310000);
  assert.equal(E.legalFor('2027-01').regionMin[0], 5700000);
});

test('biểu thuế 5 bậc', () => {
  const b = E.COMMON.brackets;
  assert.equal(E.progressiveTax(10000000, b), 500000);
  assert.equal(E.progressiveTax(30000000, b), 2500000);
  assert.equal(E.progressiveTax(60000000, b), 8500000);
  assert.equal(E.progressiveTax(100000000, b), 20500000);
  assert.equal(E.progressiveTax(120000000, b), 27500000);
});

test('hợp đồng chính thức: bảo hiểm và thuế luỹ tiến', () => {
  const r = E.compute(emp({ dependents: 1 }), full('2026-12'), '2026-12', settings);
  assert.equal(r.gross, 30000000);
  assert.equal(r.empIns, 3150000); // 10,5%
  assert.equal(r.coIns, 6450000); // 21,5%
  assert.equal(r.kpcd, 600000);
  assert.equal(r.assessable, 30000000 - 3150000 - 15500000 - 6200000);
  assert.equal(r.pit, 257500);
  assert.equal(r.net, 30000000 - 3150000 - 257500);
});

test('trần đóng BHXH 20 lần lương cơ sở, BHTN 20 lần lương tối thiểu', () => {
  const r = E.compute(emp({ baseSalary: 200000000 }), full('2026-12'), '2026-12', settings);
  assert.equal(r.ins.empBHXH, 4048000); // 50.600.000 x 8%
  assert.equal(r.ins.empBHTN, 1062000); // 106.200.000 x 1%
});

test('ngoài hợp đồng: không bảo hiểm, khấu trừ 10% từ ngưỡng', () => {
  const at = (rate, extra) => E.compute(emp({ type: 'ngoai', baseSalary: rate, ...extra }), full('2026-12'), '2026-12', settings);
  assert.equal(at(5000000).pit, 500000);
  assert.equal(at(4999999).pit, 0);
  assert.equal(at(8000000, { commitment: true }).pit, 0);
  assert.equal(at(8000000).empIns, 0);
  assert.equal(at(8000000).coIns, 0);
});

test('đã đóng nơi khác: công ty chỉ đóng 0,5%', () => {
  const r = E.compute(emp({ insured: 'noi_khac' }), full('2026-12'), '2026-12', settings);
  assert.equal(r.empIns, 0);
  assert.equal(r.coIns, 150000);
  assert.equal(r.kpcd, 0);
});

test('nghỉ từ 14 ngày không lương thì không đóng bảo hiểm', () => {
  const att = full('2026-12');
  Object.keys(att.days).slice(0, 14).forEach((d) => { att.days[d] = 'KL'; });
  const r = E.compute(emp(), att, '2026-12', settings);
  assert.equal(r.empIns, 0);
  assert.equal(r.paid, E.standardDays('2026-12') - 14);
});

test('làm thêm giờ: trả theo hệ số, miễn thuế trong giới hạn', () => {
  const std = E.standardDays('2026-12');
  const base = std * 8 * 100000; // 100.000đ/giờ
  const r = E.compute(emp({ baseSalary: base }), full('2026-12', { ot150: 10, night: 8 }), '2026-12', settings);
  assert.equal(r.otPay, 1500000);
  assert.equal(r.nightPay, 240000);
  assert.equal(r.exempt, 1740000);
  const over = E.compute(emp({ baseSalary: base }), full('2026-12', { ot150: 50 }), '2026-12', settings);
  assert.equal(over.exempt, 6000000);
  assert.ok(over.warnings.length);
});

test('ăn giữa ca miễn thuế tối đa 1,2 triệu; trực và tạm ứng', () => {
  const r = E.compute(emp({ allowLunch: 2000000, dutyRate: 300000 }), full('2026-12', { duty: 4, advance: 1000000 }), '2026-12', settings);
  assert.equal(r.dutyPay, 1200000);
  assert.equal(r.exempt, 1200000);
  assert.equal(r.net, r.gross - r.empIns - r.pit - 1000000);
});

test('cổ tức: tổng khớp tuyệt đối, thuế 5%', () => {
  const rows = E.dividends([{ shares: 1 }, { shares: 1 }, { shares: 1 }], 100000000);
  assert.equal(rows.reduce((a, r) => a + r.gross, 0), 100000000);
  assert.equal(rows[0].tax, Math.round(rows[0].gross * 0.05));
});

test('người quản lý không hưởng lương: tự đóng 29,5% trên mức thấp nhất', () => {
  const r = E.compute({ type: 'quanly', insured: 'du' }, {}, '2026-12', settings);
  assert.equal(r.empIns, 632500 + 113850);
  assert.equal(r.net, -r.empIns);
  assert.equal(r.gross + r.coIns + r.pit, 0);
});

test('khoán tháng: trả trọn gói, không bảo hiểm, khấu trừ 10%', () => {
  const r = E.compute(emp({ type: 'ngoai', salaryMode: 'khoan', baseSalary: 8000000 }), {}, '2026-12', settings);
  assert.equal(r.gross, 8000000);
  assert.equal(r.pit, 800000);
  assert.equal(r.net, 7200000);
  assert.equal(r.empIns + r.coIns, 0);
  assert.equal(r.warnings.length, 0);
});

test('lương theo thực thu cộng lương cố định', () => {
  const r = E.compute(emp({ baseSalary: 10000000, revenueRate: 20 }), full('2026-12', { revenue: 100000000 }), '2026-12', settings);
  assert.equal(r.commission, 20000000);
  assert.equal(r.gross, 30000000);
  assert.equal(r.empIns, 1050000);
});

test('lương giờ, ca chụp và PTTT theo giá', () => {
  const cases = [{ name: 'X-quang', qty: 30, price: 150000, pct: 10 }, { name: 'PTTT', qty: 2, price: 2000000, pct: 20 }];
  const r = E.compute(emp({ type: 'ngoai', salaryMode: 'gio', baseSalary: 100000 }), { hours: 50, cases }, '2026-12', settings);
  assert.equal(r.salary, 5000000);
  assert.equal(r.casePay, 450000 + 800000);
  assert.equal(r.gross, 6250000);
  assert.equal(r.pit, 625000);
  assert.equal(r.warnings.length, 0);
});

const I = require('./src/import.js');
const X = require('./src/xlsx.js');
const people = [{ id: 'a', code: 'BS01', name: 'BS. Nguyễn Văn Mẫu' }, { id: 'b', name: 'Trần Thị Lan' }, { id: 'c', name: 'Lê Thị Lân' }];
const services = [{ name: 'Chụp X-quang', price: 150000, pct: 10 }];
const ctx = { employees: people, services, month: '2026-12' };

test('nhận tên người làm, không đoán khi mơ hồ', () => {
  assert.deepEqual(I.matchPerson('nguyen van mau', people), { id: 'a', match: 'dung' });
  assert.deepEqual(I.matchPerson('bs01', people), { id: 'a', match: 'dung' });
  assert.deepEqual(I.matchPerson('BS Mẫu', people), { id: 'a', match: 'gan' });
  assert.deepEqual(I.matchPerson('lan', people), { id: '', match: '' });
  assert.equal(I.matchPerson('Lê Thị Lân', people).id, 'c');
});

test('đọc bảng dán từ Excel, bổ sung giá và % từ danh mục', () => {
  const rows = I.readText('Ngày\tNgười thực hiện\tDịch vụ\tSố ca\tGiá\t%\n05/12/2026\tNguyễn Văn Mẫu\tchup x-quang\t3\t\t\n1\tTrần Thị Lan\tPTTT A\t1\t2.000.000\t20%\n05/11/2026\tTrần Thị Lan\tChụp X-quang\t1\t\t\nTổng\t\t\t5');
  const out = I.analyze(rows, ctx);
  assert.equal(out.length, 3);
  assert.deepEqual([out[0].day, out[0].price, out[0].pct, out[0].errors.length], [5, 150000, 10, 0]);
  assert.deepEqual([out[1].price, out[1].pct], [2000000, 20]);
  assert.ok(out[2].errors.includes('khác kỳ lương đang chọn'));
  const again = I.analyze(rows, Object.assign({ existing: [{ day: 5, empId: 'a', name: 'Chụp X-quang', qty: 3, price: 150000, pct: 10 }] }, ctx));
  assert.ok(again[0].duplicate);
});

test('đọc lại được file xlsx', async () => {
  const data = [['Ngày', 'Người thực hiện', 'Dịch vụ'], [2, 'A & <B>', 'x']];
  assert.deepEqual(await I.readXlsx(X.build(data)), data);
});

test('dựng bảng từ vị trí chữ trong PDF', () => {
  const t = (str, x, y, w) => ({ str, x, y, w, h: 10, page: 1 });
  const rows = I.pdfRows([
    t('BẢNG KÊ', 200, 800, 60),
    t('Ngày', 40, 760, 25), t('Người thực hiện', 100, 760, 80), t('Dịch vụ', 260, 760, 40), t('Số ca', 400, 760, 28),
    t('5', 50, 740, 6), t('Nguyễn Văn', 100, 740, 55), t('Mẫu', 158, 740, 22), t('Chụp X-quang', 240, 740, 70), t('3', 412, 740, 6),
  ]);
  assert.deepEqual(rows, [['Ngày', 'Người thực hiện', 'Dịch vụ', 'Số ca'], ['5', 'Nguyễn Văn Mẫu', 'Chụp X-quang', '3']]);
});

test('báo cáo HIS: chọn đúng cột người thực hiện, ngày kèm giờ', () => {
  const rows = [
    ['Mã BN', 'Họ tên', 'Bác sĩ chỉ định', 'Ngày chỉ định', 'Ngày thực hiện', 'Bác sĩ thực hiện', 'Tên dịch vụ kỹ thuật', 'Số lượt'],
    ['BN1', 'Trần Thị Lan', 'Ai Đó', '01/12/2026', '03/12/2026 08:30', 'Nguyễn Văn Mẫu', 'Chụp X-quang', 2],
  ];
  const [r] = I.analyze(rows, ctx);
  assert.deepEqual([r.empId, r.day, r.qty, r.errors.length], ['a', 3, 2, 0]);
  assert.equal(I.findColumns([['Mã BN', 'Họ tên', 'Tên dịch vụ']]), null);
});

test('giờ làm cấu hình theo nhân viên theo năm', () => {
  const e = emp({ type: 'ngoai', salaryMode: 'gio', baseSalary: 100000, years: { 2026: { hours: 4 }, 2028: { hours: 6, rate: 120000 } } });
  const days = { 1: 'X', 2: 'X', 3: 'N', 4: 'P' };
  const r26 = E.compute(e, { days }, '2026-12', settings);
  assert.deepEqual([r26.hours, r26.salary], [10, 1000000]);
  assert.equal(E.compute(e, { days }, '2027-01', settings).hours, 10); // theo năm trước
  assert.deepEqual(E.yearConfig(e, '2028-03'), { hoursPerDay: 6, rate: 120000 });
  assert.equal(E.compute(e, { days, hours: 7 }, '2026-12', settings).hours, 7); // nhập tay được ưu tiên
});

test('đơn giá giờ theo bằng cấp, mức riêng được ưu tiên', () => {
  const s = Object.assign({ degreeRates: { 2026: { 'Bác sĩ CKI': { hours: 8, rate: 200000 } } } }, settings);
  const e = emp({ type: 'ngoai', salaryMode: 'gio', baseSalary: 50000, degree: 'Bác sĩ CKI' });
  const att = { days: { 1: 'X', 2: 'X' } };
  assert.equal(E.compute(e, att, '2026-12', s).salary, 16 * 200000);
  assert.equal(E.compute(e, att, '2027-01', s).salary, 16 * 200000);
  assert.equal(E.compute(Object.assign({}, e, { years: { 2026: { rate: 250000 } } }), att, '2026-12', s).salary, 16 * 250000);
});

test('mốc áp dụng: tăng đơn giá và nâng bằng giữa năm', () => {
  const s = Object.assign({ degreeRates: { '2027-01': { BS: { hours: 8, rate: 100000 }, CKI: { rate: 150000 } }, '2027-07': { BS: { rate: 120000 }, CKI: { rate: 180000, hours: 8 } } } }, settings);
  const e = { degree: 'BS', degreeChanges: { '2027-09': 'CKI' } };
  const rate = (m) => E.yearConfig(e, m, s).rate;
  assert.deepEqual([rate('2026-12'), rate('2027-06'), rate('2027-07'), rate('2027-09')], [0, 100000, 120000, 180000]);
});

test('bán thời gian theo giờ: ngày không xếp lịch không tính là nghỉ không lương', () => {
  const e = emp({ type: 'hdld_ngan', salaryMode: 'gio', baseSalary: 40000, insBase: 6000000 });
  const days = {};
  for (let d = 1; d <= 10; d++) days[d] = 'X';
  assert.equal(E.compute(e, { days, hours: 80 }, '2026-12', settings).empIns, 630000);
  for (let d = 11; d <= 24; d++) days[d] = 'KL';
  assert.equal(E.compute(e, { days, hours: 80 }, '2026-12', settings).empIns, 0);
});

test('bốn nhóm nhân viên đều được cộng % CĐHA và PTTT', () => {
  const cases = [{ group: 'CĐHA', qty: 30, price: 150000, pct: 10 }, { group: 'PTTT', qty: 2, price: 2000000, pct: 20 }];
  const run = (o, extra) => E.compute(emp(o), full('2026-12', Object.assign({ cases }, extra)), '2026-12', settings);
  const out = [
    run({ baseSalary: 20000000 }),
    run({ baseSalary: 8000000 }),
    run({ type: 'ngoai', salaryMode: 'khoan', baseSalary: 8000000 }),
    run({ type: 'ngoai', salaryMode: 'gio', baseSalary: 50000 }, { hours: 160 }),
  ];
  for (const r of out) assert.deepEqual([r.cdhaPay, r.ptttPay], [450000, 800000]);
  assert.deepEqual(out.map((r) => r.net), [18967500, 8410000, 8325000, 8325000]);
});

test('mức theo hợp đồng không phụ thuộc chấm công', () => {
  assert.equal(E.contractGross(emp({ baseSalary: 8000000, dutyRate: 200000 }), '2026-12', settings), 8000000);
  assert.equal(E.contractGross(emp({ type: 'ngoai', salaryMode: 'gio', baseSalary: 50000 }), '2026-12', settings), null);
  assert.equal(E.contractGross(emp({ salaryMode: 'gio', baseSalary: 50000 }), '2026-12', settings), 50000 * 8 * 27);
});
