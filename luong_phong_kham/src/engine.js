/* Bộ máy tính lương. Không đụng tới giao diện, chạy được cả trong trình duyệt và Node. */
(function (root) {
  'use strict';

  // Tham số pháp lý theo ngày hiệu lực. Khi luật đổi: thêm một dòng mới, không sửa dòng cũ.
  const LEGAL = [
    { from: '2026-01', baseSalary: 2340000, regionMin: [5310000, 4730000, 4140000, 3700000], lunchCap: null, casualThreshold: 2000000 },
    { from: '2026-07', baseSalary: 2530000, lunchCap: 1200000, casualThreshold: 5000000 },
    { from: '2027-01', regionMin: [5700000, 5080000, 4450000, 4040000] },
  ];

  const COMMON = {
    selfDeduction: 15500000,
    dependentDeduction: 6200000,
    brackets: [[10000000, 0.05], [30000000, 0.10], [60000000, 0.20], [100000000, 0.30], [Infinity, 0.35]],
    casualRate: 0.10,
    empBHXH: 0.08, empBHYT: 0.015, empBHTN: 0.01,
    coBHXH: 0.175, coBHYT: 0.03, coBHTN: 0.01, coTNLD: 0.005,
    kpcd: 0.02, unionDues: 0.005,
    otLimit: 40,
    dividendTax: 0.05,
    mgrBHXH: 0.25, mgrBHYT: 0.045,
  };

  const TYPES = {
    hdld: 'Hợp đồng lao động từ 3 tháng trở lên',
    hdld_ngan: 'Hợp đồng lao động từ 1 đến dưới 3 tháng',
    thuviec: 'Thử việc (hợp đồng thử việc riêng)',
    ngoai: 'Ngoài hợp đồng lao động (khoán, cộng tác viên, thù lao)',
    quanly: 'Người quản lý không hưởng lương (HĐQT, điều hành)',
  };

  const INSURED = {
    du: 'Đóng đủ tại công ty',
    noi_khac: 'Đã đóng ở nơi khác (công ty chỉ đóng TNLĐ-BNN 0,5%)',
    khong: 'Không thuộc diện đóng (vd: đã nghỉ hưu)',
  };

  // Mã chấm công: paid = số công được trả lương, work = số công đi làm thực tế.
  const CODES = {
    X: { label: 'Đi làm cả ngày', paid: 1, work: 1 },
    N: { label: 'Làm nửa ngày', paid: 0.5, work: 0.5 },
    P: { label: 'Nghỉ phép hưởng lương', paid: 1, work: 0 },
    L: { label: 'Nghỉ lễ, Tết hưởng lương', paid: 1, work: 0 },
    O: { label: 'Nghỉ ốm (BHXH chi trả)', paid: 0, work: 0 },
    TS: { label: 'Nghỉ thai sản', paid: 0, work: 0 },
    KL: { label: 'Nghỉ không lương', paid: 0, work: 0 },
  };

  const OT_FIELDS = [
    ['ot150', 1.5, 'Làm thêm ngày thường (150%)'],
    ['ot200', 2.0, 'Làm thêm ngày nghỉ tuần (200%)'],
    ['ot300', 3.0, 'Làm thêm ngày lễ, Tết (300%)'],
    ['ot210', 2.1, 'Làm thêm đêm ngày thường (210%)'],
    ['ot270', 2.7, 'Làm thêm đêm ngày nghỉ (270%)'],
    ['ot390', 3.9, 'Làm thêm đêm ngày lễ (390%)'],
  ];

  const num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
  const round = (v) => Math.round(v);

  function legalFor(month, overrides) {
    const p = Object.assign({}, COMMON);
    for (const row of LEGAL) if (row.from <= month) Object.assign(p, row);
    if (p.baseSalary === undefined) Object.assign(p, LEGAL[0]);
    for (const [k, v] of Object.entries(overrides || {})) if (v !== '' && v !== null && v !== undefined) p[k] = v;
    return p;
  }

  function daysInMonth(month) {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }

  function weekday(month, day) {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, day).getDay(); // 0 = Chủ nhật
  }

  // Công chuẩn = số ngày trong tháng trừ ngày nghỉ hằng tuần (ngày lễ vẫn tính vào công chuẩn).
  function standardDays(month, restDays) {
    const rest = restDays || [0];
    let n = 0;
    for (let d = 1; d <= daysInMonth(month); d++) if (!rest.includes(weekday(month, d))) n++;
    return n;
  }

  // Mốc áp dụng: khoá "yyyy-mm" (khoá cũ chỉ có năm "yyyy" tính từ đầu năm).
  // Lấy giá trị của mốc gần nhất không muộn hơn kỳ lương.
  function latest(marks, month, read) {
    const key = Object.keys(marks || {}).filter((k) => k <= month && read(marks[k])).sort().pop();
    return key ? read(marks[key]) : undefined;
  }
  const degreeAt = (emp, month) => latest(emp.degreeChanges, month, (d) => d) || emp.degree || '';

  // Mức riêng của người được ưu tiên, rồi đến mức theo bằng cấp đang có tại kỳ lương.
  function yearConfig(emp, month, settings) {
    const degree = degreeAt(emp, month);
    const pick = (field) => latest(emp.years, month, (m) => num(m[field]))
      || latest(settings && settings.degreeRates, month, (t) => degree && t[degree] && num(t[degree][field])) || 0;
    return { hoursPerDay: pick('hours'), rate: pick('rate') };
  }

  function summarize(att) {
    let paid = 0, work = 0, marked = 0;
    for (const code of Object.values((att && att.days) || {})) {
      const c = CODES[code];
      if (!c) continue;
      marked++;
      paid += c.paid;
      work += c.work;
    }
    return { paid, work, marked };
  }

  function progressiveTax(taxable, brackets) {
    let tax = 0, low = 0;
    for (const [high, rate] of brackets) {
      if (taxable <= low) break;
      tax += (Math.min(taxable, high) - low) * rate;
      low = high;
    }
    return round(tax);
  }

  // Người quản lý không hưởng lương: tự đóng BHXH 25% và BHYT 4,5% trên mức đã chọn (mặc định mức thấp nhất).
  function computeManager(emp, month, settings) {
    const p = legalFor(month, settings.overrides);
    const ins = { base: 0, empBHXH: 0, empBHYT: 0, empBHTN: 0, coBHXH: 0, coBHYT: 0, coBHTN: 0, kpcd: 0 };
    if ((emp.insured || 'du') === 'du') {
      ins.base = Math.min(Math.max(num(emp.insBase), p.baseSalary), 20 * p.baseSalary);
      ins.empBHXH = round(ins.base * p.mgrBHXH);
      ins.empBHYT = round(ins.base * p.mgrBHYT);
    }
    const empIns = ins.empBHXH + ins.empBHYT;
    const zero = ['std', 'paid', 'work', 'duty', 'otHours', 'salary', 'allowIns', 'allowLunch', 'allowOther', 'allowFree', 'dutyPay', 'otPay', 'nightPay', 'bonus', 'revenue', 'commission', 'hours', 'casePay', 'cdhaPay', 'ptttPay', 'gross', 'coIns', 'kpcd', 'dues', 'exempt', 'deduction', 'assessable', 'pit', 'otherDeduct', 'advance', 'companyCost'];
    return Object.assign(Object.fromEntries(zero.map((k) => [k, 0])), {
      ins, empIns, net: -empIns, cases: [],
      warnings: empIns ? ['Người quản lý không hưởng lương: thu lại tiền bảo hiểm (thực lĩnh âm).'] : [],
    });
  }

  function compute(emp, att, month, settings) {
    if (emp.type === 'quanly') return computeManager(emp, month, settings || {});
    att = att || {};
    settings = settings || {};
    const p = legalFor(month, settings.overrides);
    const region = (settings.region || 1) - 1;
    const std = standardDays(month, settings.restDays);
    const s = summarize(att);
    const warnings = [];

    const daily = emp.salaryMode === 'ngay';
    const fixed = emp.salaryMode === 'khoan'; // trả trọn gói, không chia theo công
    let paid = s.paid;
    if (!daily && !fixed && paid > std) {
      warnings.push('Số công vượt công chuẩn; ngày làm thêm phải nhập ở ô giờ làm thêm.');
      paid = std;
    }
    const ratio = fixed ? 1 : std ? paid / std : 0;
    const workRatio = std ? Math.min(s.work / std, 1) : 0;

    const byHour = emp.salaryMode === 'gio';
    const year = yearConfig(emp, month, settings);
    const perDay = year.hoursPerDay || 8;
    // Không nhập tay thì giờ = ngày chấm công × giờ mỗi ngày (chỉ khi đã khai giờ cho năm đó).
    // Người có hợp đồng được tính cả ngày phép, lễ; người ngoài hợp đồng chỉ tính ngày đi làm.
    const contractDays = emp.type === 'hdld' || emp.type === 'hdld_ngan' ? s.paid : s.work;
    const hours = num(att.hours) || (byHour ? contractDays * year.hoursPerDay : 0);
    const rate = (byHour && year.rate) || num(emp.baseSalary);
    const salary = round(byHour ? rate * hours : daily ? rate * paid : rate * ratio);
    const allowIns = round(num(emp.allowIns) * ratio);
    const allowLunch = round(num(emp.allowLunch) * workRatio);
    const allowOther = round(num(emp.allowOther) * ratio);
    const allowFree = round(num(emp.allowFree) * ratio);
    const dutyPay = round(num(emp.dutyRate) * num(att.duty));

    const monthlyContract = byHour ? rate * std * perDay : daily ? rate * std : rate;
    const hourly = std ? (monthlyContract + num(emp.allowIns)) / std / perDay : 0;
    let otHours = 0, otPay = 0;
    for (const [key, mult] of OT_FIELDS) {
      otHours += num(att[key]);
      otPay += num(att[key]) * mult * hourly;
    }
    otPay = round(otPay);
    const nightPay = round(num(att.night) * 0.3 * hourly);
    if (otHours > p.otLimit) warnings.push(`Làm thêm ${otHours} giờ, vượt ${p.otLimit} giờ/tháng; phần vượt bị tính thuế.`);

    const bonus = num(att.bonus);
    const revenue = num(att.revenue);
    const commission = round(revenue * num(emp.revenueRate) / 100);
    // Ca chụp hình, PTTT: mỗi dòng = số ca × giá × %. Giá và % lưu theo dòng nên đổi danh mục không sửa số cũ.
    const cases = (att.cases || []).map((c) => Object.assign({}, c, { amount: round(num(c.qty) * num(c.price) * num(c.pct) / 100) }));
    const casePay = cases.reduce((a, c) => a + c.amount, 0);
    const ofGroup = (g) => cases.reduce((a, c) => a + (c.group === g ? c.amount : 0), 0);
    const cdhaPay = ofGroup('CĐHA'), ptttPay = ofGroup('PTTT');
    const gross = salary + allowIns + allowLunch + allowOther + allowFree + dutyPay + otPay + nightPay + bonus + commission + casePay;

    // ---- Bảo hiểm ----
    const contract = emp.type === 'hdld' || emp.type === 'hdld_ngan';
    const insMode = contract ? emp.insured || 'du' : 'khong';
    let insBase = num(emp.insBase) || monthlyContract + num(emp.allowIns);
    // Trả theo giờ/ngày có thể làm theo lịch bán thời gian, nên ô trống không phải là nghỉ không lương.
    const notPaidDays = byHour || daily ? Object.values(att.days || {}).filter((c) => CODES[c] && CODES[c].paid === 0).length : std - s.paid;
    const skipMonth = insMode !== 'khong' && s.marked > 0 && notPaidDays >= 14;
    if (skipMonth) warnings.push('Nghỉ không hưởng lương từ 14 ngày làm việc: tháng này không đóng bảo hiểm.');

    const ins = { base: 0, empBHXH: 0, empBHYT: 0, empBHTN: 0, coBHXH: 0, coBHYT: 0, coBHTN: 0, kpcd: 0 };
    if (insMode !== 'khong' && !skipMonth && insBase > 0) {
      const cap = 20 * p.baseSalary;
      const capBHTN = 20 * p.regionMin[region];
      const base = Math.min(insBase, cap);
      const baseTN = Math.min(insBase, capBHTN);
      ins.base = base;
      if (insMode === 'du') {
        ins.empBHXH = round(base * p.empBHXH);
        ins.empBHYT = round(base * p.empBHYT);
        ins.empBHTN = round(baseTN * p.empBHTN);
        ins.coBHXH = round(base * p.coBHXH);
        ins.coBHYT = round(base * p.coBHYT);
        ins.coBHTN = round(baseTN * p.coBHTN);
        if (settings.kpcd !== false) ins.kpcd = round(base * p.kpcd);
        if (!daily && !byHour && insBase < p.regionMin[region]) warnings.push('Mức đóng bảo hiểm thấp hơn lương tối thiểu vùng.');
      } else {
        ins.coBHXH = round(base * p.coTNLD);
      }
    }
    const empIns = ins.empBHXH + ins.empBHYT + ins.empBHTN;
    const coIns = ins.coBHXH + ins.coBHYT + ins.coBHTN;
    const dues = emp.unionMember && ins.empBHXH ? round(Math.min(ins.base * p.unionDues, p.baseSalary * 0.1)) : 0;

    if (contract && !daily && !byHour && rate > 0 && rate < p.regionMin[region]) warnings.push('Lương hợp đồng thấp hơn lương tối thiểu vùng (bỏ qua nếu làm bán thời gian).');

    // ---- Thuế TNCN ----
    const lunchExempt = p.lunchCap === null ? allowLunch : Math.min(allowLunch, p.lunchCap);
    const otExempt = otHours > p.otLimit ? round(otPay * p.otLimit / otHours) : otPay;
    const exempt = lunchExempt + allowFree + otExempt + nightPay;
    const taxableIncome = Math.max(gross - exempt, 0);
    let deduction = 0, assessable = 0, pit = 0;
    if (emp.type === 'hdld') {
      deduction = (emp.selfDeduction === false ? 0 : p.selfDeduction) + num(emp.dependents) * p.dependentDeduction;
      assessable = Math.max(taxableIncome - empIns - deduction, 0);
      pit = progressiveTax(assessable, p.brackets);
    } else if (!emp.commitment && taxableIncome >= p.casualThreshold) {
      assessable = taxableIncome;
      pit = round(taxableIncome * p.casualRate);
    }

    const otherDeduct = num(att.deduct);
    const advance = num(att.advance);
    const net = gross - empIns - dues - pit - otherDeduct - advance;
    if (net < 0) warnings.push('Thực lĩnh âm: kiểm tra lại tạm ứng và khấu trừ.');
    const byRevenueOnly = (num(emp.revenueRate) > 0 || cases.length > 0) && rate === 0;
    if (byHour && hours === 0) warnings.push('Chưa có giờ làm: khai giờ mỗi ngày cho năm này rồi chấm công, hoặc nhập số giờ.');
    if (s.marked === 0 && !fixed && !byHour && !byRevenueOnly) warnings.push('Chưa chấm công.');
    if (num(emp.revenueRate) > 0 && revenue === 0) warnings.push('Chưa nhập thực thu.');
    if (contract && byRevenueOnly && !num(emp.insBase)) warnings.push('Hợp đồng lao động chỉ hưởng %: cần nhập "Mức đóng BH riêng" và bảo đảm không thấp hơn lương tối thiểu vùng.');

    return {
      std, paid: s.paid, work: s.work, duty: num(att.duty), otHours,
      salary, allowIns, allowLunch, allowOther, allowFree, dutyPay, otPay, nightPay, bonus, revenue, commission, hours, casePay, cdhaPay, ptttPay, cases, gross,
      ins, empIns, coIns, kpcd: ins.kpcd, dues,
      exempt, deduction, assessable, pit, otherDeduct, advance, net,
      companyCost: gross + coIns + ins.kpcd,
      warnings,
    };
  }

  // Mức theo hợp đồng nếu làm đủ công, không tính ca, trực, làm thêm, thưởng. Chỉ dùng để so với thực trả.
  function contractGross(emp, month, settings) {
    // Ngoài hợp đồng, trả theo ngày hoặc giờ: không cam kết đủ công nên không có mức để so.
    if (emp.type === 'ngoai' && (emp.salaryMode === 'ngay' || emp.salaryMode === 'gio')) return null;
    const days = {};
    for (let d = 1; d <= daysInMonth(month); d++) if (!((settings && settings.restDays) || [0]).includes(weekday(month, d))) days[d] = 'X';
    const hours = standardDays(month, settings && settings.restDays) * (yearConfig(emp, month, settings).hoursPerDay || 8);
    return compute(emp, { days, hours }, month, settings).gross;
  }

  // Chia cổ tức theo số cổ phần; phần lẻ làm tròn dồn cho người cuối để tổng khớp tuyệt đối.
  function dividends(holders, total, taxRate) {
    const list = holders.filter((h) => num(h.shares) > 0);
    const shares = list.reduce((a, h) => a + num(h.shares), 0);
    const rate = taxRate === undefined ? COMMON.dividendTax : taxRate;
    let left = round(num(total));
    return list.map((h, i) => {
      const gross = i === list.length - 1 ? left : Math.floor(num(total) * num(h.shares) / shares);
      left -= gross;
      const tax = round(gross * rate);
      return { id: h.id, name: h.name, shares: num(h.shares), ratio: num(h.shares) / shares, gross, tax, net: gross - tax, bank: h.bank || '', account: h.account || '' };
    });
  }

  const api = { LEGAL, COMMON, TYPES, INSURED, CODES, OT_FIELDS, legalFor, daysInMonth, weekday, standardDays, yearConfig, degreeAt, summarize, progressiveTax, compute, contractGross, dividends };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
