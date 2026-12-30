(function () {
  'use strict';
  const E = window.Engine;
  const KEY = 'luong_phong_kham_v1';

  const blank = () => ({
    version: 1,
    settings: { company: 'Công ty Cổ phần Phòng khám ...', address: '', taxCode: '', region: 1, restDays: [0], kpcd: true, holidays: ['01-01', '04-30', '05-01', '09-02'], overrides: {}, degreeRates: {},
      degrees: ['Bác sĩ CKII', 'Bác sĩ CKI', 'Bác sĩ', 'Kỹ thuật viên, điều dưỡng đại học', 'Cao đẳng', 'Trung cấp', 'Khác'] },
    employees: [], attendance: {}, payrolls: {}, holders: [], dividends: [], internal: {}, services: [], cases: {},
  });

  let db = load();
  let tab = 'employees';
  let month = new Date().toISOString().slice(0, 7);
  let editing = null; // id nhân viên / cổ đông đang sửa

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? normalize(JSON.parse(raw)) : blank();
    } catch (e) {
      alert('Không đọc được dữ liệu đã lưu: ' + e.message + '\nHãy phục hồi từ file sao lưu.');
      return blank();
    }
  }
  function normalize(data) {
    const base = blank();
    return Object.assign(base, data, { settings: Object.assign(base.settings, data.settings) });
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { alert('KHÔNG LƯU ĐƯỢC dữ liệu: ' + e.message + '\nHãy tải file sao lưu ngay.'); }
  }

  // ---------- tiện ích ----------
  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => Math.round(v || 0).toLocaleString('vi-VN');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const today = () => new Date().toLocaleDateString('sv-SE');
  const viMonth = (m) => m.slice(5) + '/' + m.slice(0, 4);
  const locked = () => db.payrolls[month];
  const record = (id) => {
    db.attendance[month] = db.attendance[month] || {};
    return (db.attendance[month][id] = db.attendance[month][id] || { days: {} });
  };

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function csv(name, rows) {
    const cell = (v) => {
      let s = String(v === undefined || v === null ? '' : v);
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // chặn công thức độc khi mở bằng Excel
      return '"' + s.replace(/"/g, '""') + '"';
    };
    download(name, '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  }
  const xlsx = (name, rows) => download(name, window.Xlsx.build(rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  function print(html, landscape) {
    $('#printArea').innerHTML = `<style>@page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:10mm}</style>` + html;
    window.print();
  }

  // Bảng lương của tháng: đã chốt thì dùng bản lưu, chưa chốt thì tính trực tiếp.
  function payrollRows() {
    if (locked()) return locked().rows;
    return db.employees.filter((e) => e.active !== false).map((e) => ({
      emp: Object.assign({}, e),
      r: E.compute(e, Object.assign({}, (db.attendance[month] || {})[e.id], { cases: (db.cases[month] || []).filter((c) => c.empId === e.id).map((c) => Object.assign({}, c, { group: c.group || (db.services.find((x) => x.name === c.name) || {}).group })) }), month, db.settings),
    }));
  }

  // ---------- khung ----------
  const TABS = [['employees', 'Nhân sự'], ['attendance', 'Chấm công'], ['internal', 'Công nội bộ'], ['cases', 'Ca chụp & PTTT'], ['docs', 'Nạp bảng kê & chứng từ'], ['payroll', 'Tính & chi lương'], ['holders', 'Cổ đông'], ['reports', 'Báo cáo'], ['settings', 'Cài đặt']];
  const VIEWS = { employees: viewEmployees, attendance: viewAttendance, internal: viewInternal, cases: viewCases, docs: viewDocs, payroll: viewPayroll, holders: viewHolders, reports: viewReports, settings: viewSettings };

  function render() {
    const scroll = [...document.querySelectorAll('.scroll')].map((x) => [x.scrollLeft, x.scrollTop]);
    $('#title').textContent = db.settings.company;
    $('#month').value = month;
    $('#tabs').innerHTML = TABS.map(([k, v]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-id="${k}">${v}</button>`).join('');
    $('#main').innerHTML = VIEWS[tab]();
    document.querySelectorAll('.scroll').forEach((x, i) => { if (scroll[i]) [x.scrollLeft, x.scrollTop] = scroll[i]; });
  }

  const field = (label, name, value, type = 'text', extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const select = (label, name, value, options) => `<label>${label}<select name="${name}">${Object.entries(options).map(([k, v]) => `<option value="${k}" ${k === String(value) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  const check = (label, name, on) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${label}</label>`;
  const num = (name, label, v) => field(label, name, v || '', 'number', 'min="0" step="any"');

  // ---------- nhân sự ----------
  function viewEmployees() {
    const e = editing && (db.employees.find((x) => x.id === editing) || { id: 'new', type: 'hdld', insured: 'du', selfDeduction: true, active: true });
    const form = !e ? '' : `<form id="empForm" class="card">
      <h3>${e.id === 'new' ? 'Thêm người' : 'Sửa: ' + esc(e.name)}</h3>
      <div class="grid">
        ${field('Mã NV', 'code', e.code)}${field('Họ và tên', 'name', e.name, 'text', 'required')}
        ${field('Chức danh', 'title', e.title)}${select('Bằng cấp', 'degree', e.degree || '', Object.fromEntries([['', '(chưa ghi)'], ...db.settings.degrees.map((d) => [esc(d), d])]))}
        ${select('Bằng cấp mới (nếu có nâng bằng)', 'newDegree', '', Object.fromEntries([['', '(không đổi)'], ...db.settings.degrees.map((d) => [esc(d), d])]))}${field('Bằng mới áp dụng từ tháng', 'newDegreeFrom', '', 'month')}${field('Bộ phận', 'dept', e.dept)}
        ${select('Loại hợp đồng', 'type', e.type, E.TYPES)}${select('Bảo hiểm (chỉ với HĐLĐ)', 'insured', e.insured, E.INSURED)}
        ${select('Cách trả lương', 'salaryMode', e.salaryMode || 'thang', { thang: 'Theo tháng (chia theo công)', ngay: 'Theo ngày công', khoan: 'Khoán trọn tháng (không chia theo công)', gio: 'Theo giờ làm' })}
        ${num('baseSalary', 'Lương (tháng, ngày hoặc giờ)', e.baseSalary)}
        ${num('allowIns', 'Phụ cấp tính đóng BH (chức vụ, trách nhiệm, độc hại)', e.allowIns)}
        ${num('allowLunch', 'Ăn giữa ca (chi tiền, /tháng)', e.allowLunch)}
        ${num('allowOther', 'Phụ cấp khác chịu thuế (xăng xe...)', e.allowOther)}
        ${num('allowFree', 'Khoản miễn thuế (theo quy chế công ty)', e.allowFree)}
        ${num('dutyRate', 'Đơn giá 1 ca trực', e.dutyRate)}
        ${num('revenueRate', '% hưởng trên thực thu', e.revenueRate)}
        ${num('insBase', 'Mức đóng BH riêng (trống = lương + PC đóng BH)', e.insBase)}
        ${num('dependents', 'Số người phụ thuộc', e.dependents)}
        ${field('Mã số thuế / CCCD', 'taxId', e.taxId)}${field('Số sổ BHXH', 'siNo', e.siNo)}
        ${field('Ngân hàng', 'bank', e.bank)}${field('Số tài khoản', 'account', e.account)}
      </div>
      ${Object.keys(e.degreeChanges || {}).length ? `<p class="note">Đã khai nâng bằng: ${Object.entries(e.degreeChanges).sort().map(([m, d]) => `${esc(d)} từ ${viMonth(m)} <button type="button" data-act="delDegree" data-id="${esc(m)}">Xoá mốc</button>`).join(' · ')}</p>` : ''}
      ${check('Giảm trừ bản thân tại công ty này', 'selfDeduction', e.selfDeduction !== false)}
      ${check('Có cam kết thu nhập chưa đến mức nộp thuế (không khấu trừ 10%)', 'commitment', e.commitment)}
      ${check('Là đoàn viên công đoàn (trừ đoàn phí)', 'unionMember', e.unionMember)}
      ${check('Đang làm việc', 'active', e.active !== false)}
      <p><button class="primary">Lưu</button> <button type="button" data-act="cancel">Huỷ</button>
      ${e.id !== 'new' ? `<button type="button" class="danger" data-act="delEmp" data-id="${e.id}">Xoá</button>` : ''}</p>
    </form>`;
    const rows = db.employees.map((x) => `<tr class="${x.active === false ? 'muted' : ''}">
      <td>${esc(x.code)}</td><td>${esc(x.name)}</td><td>${esc(x.title)}</td><td>${esc(x.dept)}</td>
      <td>${esc(E.TYPES[x.type])}</td><td class="r">${money(x.baseSalary)}${x.salaryMode === 'ngay' ? '/ngày' : x.salaryMode === 'gio' ? '/giờ' : ''}</td>
      <td><button data-act="edit" data-id="${x.id}">Sửa</button></td></tr>`).join('');
    return `<div class="bar"><button class="primary" data-act="edit" data-id="new">+ Thêm người</button>
      ${db.employees.length ? '' : '<button data-act="demo">Nạp dữ liệu mẫu để dùng thử</button>'}</div>${form}
      ${degreeTable()}
      ${yearTable()}
      <div class="scroll"><table><tr><th>Mã</th><th>Họ tên</th><th>Chức danh</th><th>Bộ phận</th><th>Hợp đồng</th><th>Lương</th><th></th></tr>${rows || '<tr><td colspan="7">Chưa có ai.</td></tr>'}</table></div>`;
  }

  function marks() {
    const all = new Set(Object.keys(db.settings.degreeRates));
    db.employees.forEach((e) => [e.years, e.degreeChanges].forEach((m) => Object.keys(m || {}).forEach((k) => all.add(k))));
    const list = [...all].map((k) => (k.length === 4 ? k + '-01' : k)).filter((k) => /^\d{4}-\d{2}$/.test(k)).sort();
    return list.length ? `<p class="note">Các mốc đã khai: ${[...new Set(list)].map((k) => `<button data-act="goMonth" data-id="${k}">${viMonth(k)}</button>`).join(' ')}</p>` : '';
  }
  function degreeTable() {
    const input = (d, n, key, label) => {
      const own = ((db.settings.degreeRates[month] || {})[d] || {})[key];
      const inherited = E.yearConfig({ degree: d }, month, db.settings)[key === 'hours' ? 'hoursPerDay' : 'rate'];
      return `<input type="number" min="0" step="any" ${key === 'hours' ? 'max="24"' : ''} data-degkey="${key}" data-degree="${n}" value="${esc(own || '')}" placeholder="${inherited || 'chưa khai'}" aria-label="${label} ${esc(d)}">`;
    };
    return `<div class="card"><h3>Giờ làm và đơn giá theo bằng cấp, áp dụng từ ${viMonth(month)}</h3>
      ${marks()}
      <p class="note">Áp dụng cho mọi người có bằng cấp đó. Ai có mức riêng ở bảng theo từng người thì dùng mức riêng. Sửa danh sách bằng cấp ở tab Cài đặt.</p>
      <div class="scroll"><table><tr><th>Bằng cấp</th><th>Số người</th><th>Số giờ 1 ngày công</th><th>Đơn giá 1 giờ (đ)</th></tr>
      ${db.settings.degrees.map((d, n) => `<tr><td>${esc(d)}</td><td class="r">${db.employees.filter((e) => e.active !== false && E.degreeAt(e, month) === d).length}</td><td>${input(d, n, 'hours', 'Giờ bằng cấp')}</td><td>${input(d, n, 'rate', 'Đơn giá bằng cấp')}</td></tr>`).join('')}</table></div></div>`;
  }

  function yearTable() {
    const list = db.employees.filter((e) => e.active !== false && e.type !== 'quanly');
    if (!list.length) return '';
    const input = (e, key, label) => {
      const own = ((e.years || {})[month] || {})[key];
      const inherited = E.yearConfig(e, month, db.settings)[key === 'hours' ? 'hoursPerDay' : 'rate'];
      return `<input type="number" min="0" step="any" ${key === 'hours' ? 'max="24"' : ''} data-year="${key}" data-id="${e.id}" value="${esc(own || '')}" placeholder="${inherited || (key === 'hours' ? 'chưa khai' : e.salaryMode === 'gio' ? +e.baseSalary || 0 : '')}" aria-label="${label} ${esc(e.name)}">`;
    };
    return `<div class="card"><h3>Mức riêng từng người, áp dụng từ ${viMonth(month)}</h3>
      <p class="note">Đổi mốc áp dụng ở ô Kỳ lương. Để trống thì theo mốc trước đó hoặc theo bằng cấp (số mờ). Đơn giá giờ chỉ dùng cho người trả "Theo giờ làm"; trống thì lấy ô Lương.</p>
      <div class="scroll"><table><tr><th>Họ tên</th><th>Cách trả</th><th>Số giờ 1 ngày công</th><th>Đơn giá 1 giờ (đ)</th></tr>
      ${list.map((e) => `<tr><td>${esc(e.name)}</td><td>${{ ngay: 'Theo ngày', gio: 'Theo giờ', khoan: 'Khoán' }[e.salaryMode] || 'Theo tháng'}</td><td>${input(e, 'hours', 'Giờ một ngày')}</td><td>${e.salaryMode === 'gio' ? input(e, 'rate', 'Đơn giá giờ') : '—'}</td></tr>`).join('')}</table></div></div>`;
  }

  // ---------- chấm công ----------
  function viewAttendance() {
    const snap = locked();
    const emps = snap ? snap.rows.map((x) => x.emp) : db.employees.filter((e) => e.active !== false);
    const data = snap ? snap.attendance : db.attendance[month] || {};
    const n = E.daysInMonth(month);
    const dis = snap ? 'disabled' : '';
    const days = Array.from({ length: n }, (_, i) => i + 1);
    const names = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const off = (d) => db.settings.restDays.includes(E.weekday(month, d));
    const head = days.map((d) => `<th class="${off(d) ? 'off' : ''}">${d}<br><small>${names[E.weekday(month, d)]}</small></th>`).join('');
    const body = emps.map((e) => {
      const a = data[e.id] || { days: {} };
      const s = E.summarize(a);
      return `<tr><td class="sticky">${esc(e.name)}</td>${days.map((d) => `<td class="${off(d) ? 'off' : ''}"><select ${dis} data-day="${d}" data-id="${e.id}" aria-label="${esc(e.name)} ngày ${d}">
        <option></option>${Object.keys(E.CODES).map((c) => `<option ${a.days[d] === c ? 'selected' : ''}>${c}</option>`).join('')}</select></td>`).join('')}<td class="r"><b>${s.paid}</b></td></tr>`;
    }).join('');

    const extra = [['hours', 'Số giờ làm (trả theo giờ)'], ['revenue', 'Thực thu (đ)'], ['duty', 'Số ca trực'], ['night', 'Giờ làm đêm (+30%)'], ...E.OT_FIELDS.map(([k, , l]) => [k, l]), ['bonus', 'Thưởng (đ)'], ['advance', 'Tạm ứng (đ)'], ['deduct', 'Khấu trừ khác (đ)']];
    const extraRows = emps.map((e) => {
      const a = data[e.id] || {};
      const auto = e.salaryMode === 'gio' ? E.compute(e, Object.assign({}, a, { hours: 0 }), month, db.settings).hours : 0;
      return `<tr><td class="sticky">${esc(e.name)}</td>${extra.map(([k]) => `<td><input ${dis} type="number" min="0" step="any" data-field="${k}" data-id="${e.id}" value="${esc(a[k] || '')}" ${k === 'hours' && auto ? `placeholder="tự tính ${auto}"` : ''}></td>`).join('')}</tr>`;
    }).join('');

    return `<div class="bar">${snap ? '<b class="tag">Tháng đã chốt lương, không sửa được</b>' : '<button class="primary" data-act="fill">Điền tự động ngày đi làm và ngày lễ</button><button data-act="clearAtt">Xoá chấm công tháng</button>'}
      <button data-act="csvAtt">Xuất Excel (CSV)</button></div>
      <p class="note">${Object.entries(E.CODES).map(([k, v]) => `<b>${k}</b> ${v.label}`).join(' · ')}. Công chuẩn tháng ${viMonth(month)}: <b>${E.standardDays(month, db.settings.restDays)}</b>. Đi làm vào ngày nghỉ/lễ: nhập giờ làm thêm ở bảng dưới.</p>
      <div class="scroll"><table class="att"><tr><th class="sticky">Họ tên</th>${head}<th>Công</th></tr>${body}</table></div>
      <h3>Thực thu, ca trực, làm thêm giờ, thưởng, tạm ứng</h3>
      <div class="scroll"><table class="extra"><tr><th class="sticky">Họ tên</th>${extra.map(([, l]) => `<th>${l}</th>`).join('')}</tr>${extraRows}</table></div>`;
  }

  // ---------- công nội bộ: chỉ theo dõi, không đi vào lương, bảo hiểm hay thuế ----------
  function internalPeople() {
    const key = (x) => String(x || '').trim().toLowerCase();
    const emps = db.employees.filter((e) => e.active !== false);
    const names = emps.map((e) => key(e.name));
    return [...emps, ...db.holders.filter((h) => !names.includes(key(h.name)))];
  }
  const INTERNAL = { X: 1, N: 0.5 };
  const internalTotal = (days) => Object.values(days || {}).reduce((s, c) => s + (INTERNAL[c] || 0), 0);
  function viewInternal() {
    const data = db.internal[month] || {};
    const days = Array.from({ length: E.daysInMonth(month) }, (_, i) => i + 1);
    const off = (d) => (db.settings.restDays.includes(E.weekday(month, d)) ? 'off' : '');
    return `<div class="bar"><button data-act="csvInternal">Xuất Excel</button></div>
      <p class="note">Bảng theo dõi nội bộ tháng ${viMonth(month)}: <b>X</b> cả ngày, <b>N</b> nửa ngày. Bảng này không tính ra tiền. Đã trả tiền cho công việc thì khoản đó phải vào bảng lương.</p>
      <div class="scroll"><table class="att"><tr><th class="sticky">Họ tên</th>${days.map((d) => `<th class="${off(d)}">${d}</th>`).join('')}<th>Công</th></tr>
      ${internalPeople().map((p) => `<tr><td class="sticky">${esc(p.name)}</td>${days.map((d) => `<td class="${off(d)}"><select data-inday="${d}" data-id="${p.id}" aria-label="Nội bộ ${esc(p.name)} ngày ${d}"><option></option>${Object.keys(INTERNAL).map((c) => `<option ${(data[p.id] || {})[d] === c ? 'selected' : ''}>${c}</option>`).join('')}</select></td>`).join('')}<td class="r"><b>${internalTotal(data[p.id])}</b></td></tr>`).join('')}</table></div>`;
  }

  // ---------- ca chụp hình, phẫu thuật thủ thuật ----------
  const GROUPS = { 'CĐHA': 'Chẩn đoán hình ảnh (CĐHA)', PTTT: 'Phẫu thuật, thủ thuật (PTTT)', 'Khác': 'Dịch vụ khác' };
  let lastCase = {};
  function viewCases() {
    const snap = locked();
    const s = editing && (db.services.find((x) => x.id === editing) || { id: 'new' });
    const emps = db.employees.filter((e) => e.active !== false && e.type !== 'quanly');
    const lines = (snap ? snap.rows.flatMap((x) => (x.r.cases || []).map((c) => Object.assign({ empName: x.emp.name }, c))) : (db.cases[month] || []))
      .slice().sort((a, b) => a.day - b.day);
    const amount = (c) => Math.round(c.qty * c.price * c.pct / 100);
    const first = db.services.find((x) => x.id === lastCase.serviceId) || db.services[0];
    const entry = snap ? '<p><b class="tag">Tháng đã chốt lương, không nhập thêm được</b></p>'
      : !emps.length || !first ? '<p class="note">Cần có nhân sự và ít nhất một dịch vụ trong danh mục.</p>'
      : `<form id="caseForm" class="card"><h3>Nhập ca tháng ${viMonth(month)}</h3><div class="grid">
          ${field('Ngày', 'day', lastCase.day || 1, 'number', `min="1" max="${E.daysInMonth(month)}" required`)}
          ${select('Người thực hiện', 'empId', lastCase.empId, Object.fromEntries(emps.map((e) => [e.id, e.name])))}
          ${select('Dịch vụ', 'serviceId', first.id, Object.fromEntries(db.services.map((x) => [x.id, x.name])))}
          ${field('Số ca', 'qty', 1, 'number', 'min="1" step="any" required')}
          ${field('Giá 1 ca (đ)', 'price', first.price, 'number', 'min="0" step="any" required')}
          ${field('% được hưởng', 'pct', first.pct, 'number', 'min="0" max="100" step="any" required')}</div>
          <p><button class="primary">Thêm</button></p></form>`;
    return `<div class="bar"><button class="primary" data-act="edit" data-id="new">+ Thêm dịch vụ vào danh mục</button><button data-act="csvCases">Xuất Excel</button></div>
      ${!s ? '' : `<form id="svcForm" class="card"><div class="grid">${field('Tên dịch vụ (vd: X-quang phổi; PTTT ... - người phụ)', 'name', s.name, 'text', 'required')}${select('Nhóm', 'group', s.group || 'CĐHA', GROUPS)}${num('price', 'Giá 1 ca (đ)', s.price)}${num('pct', '% được hưởng', s.pct)}</div>
        <p><button class="primary">Lưu</button> <button type="button" data-act="cancel">Huỷ</button> ${s.id !== 'new' ? `<button type="button" class="danger" data-act="delSvc" data-id="${s.id}">Xoá</button>` : ''}</p></form>`}
      <div class="scroll"><table><tr><th>Dịch vụ</th><th>Nhóm</th><th>Giá 1 ca</th><th>% hưởng</th><th>Tiền hưởng 1 ca</th><th></th></tr>${db.services.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.group || 'Khác')}</td><td class="r">${money(x.price)}</td><td class="r">${x.pct}%</td><td class="r">${money(x.price * x.pct / 100)}</td><td><button data-act="edit" data-id="${x.id}">Sửa</button></td></tr>`).join('') || '<tr><td colspan="6">Chưa có dịch vụ.</td></tr>'}</table></div>
      ${entry}
      <div class="scroll"><table><tr><th>Ngày</th><th>Người thực hiện</th><th>Dịch vụ</th><th>Số ca</th><th>Giá</th><th>%</th><th>Tiền hưởng</th><th></th></tr>
        ${lines.map((c) => `<tr><td>${c.day}</td><td>${esc(c.empName)}</td><td>${esc(c.name)}</td><td class="r">${c.qty}</td><td class="r">${money(c.price)}</td><td class="r">${c.pct}</td><td class="r">${money(amount(c))}</td><td>${snap ? '' : `<button data-act="delCase" data-id="${c.id}">Xoá</button>`}</td></tr>`).join('')}
        <tr class="sum"><td colspan="3">Tổng</td><td class="r">${lines.reduce((a, c) => a + c.qty, 0)}</td><td></td><td></td><td class="r">${money(lines.reduce((a, c) => a + amount(c), 0))}</td><td></td></tr></table></div>${pivot(lines)}`;
  }

  // ---------- bảng tổng hợp người × dịch vụ ----------
  function pivot(lines) {
    if (!lines.length) return '';
    const services = [...new Set(lines.map((c) => c.name))], people = new Map(lines.map((c) => [c.empId, c.empName]));
    const sum = (f) => lines.filter(f).reduce((a, c) => a + Math.round(c.qty * c.price * c.pct / 100), 0);
    const qty = (f) => lines.filter(f).reduce((a, c) => a + +c.qty, 0);
    const cell = (f) => (qty(f) ? `${money(sum(f))} <small>(${qty(f)} ca)</small>` : '');
    return `<h3>Tổng hợp theo người và dịch vụ, tháng ${viMonth(month)}</h3><div class="scroll"><table><tr><th>Người thực hiện</th>${services.map((s) => `<th>${esc(s)}</th>`).join('')}<th>Tổng</th></tr>
      ${[...people].map(([id, name]) => `<tr><td>${esc(name)}</td>${services.map((s) => `<td class="r">${cell((c) => c.empId === id && c.name === s)}</td>`).join('')}<td class="r"><b>${cell((c) => c.empId === id)}</b></td></tr>`).join('')}
      <tr class="sum"><td>Tổng</td>${services.map((s) => `<td class="r">${cell((c) => c.name === s)}</td>`).join('')}<td class="r">${cell(() => true)}</td></tr></table></div>`;
  }
  const monthLines = () => (locked() ? locked().rows.flatMap((x) => (x.r.cases || []).map((c) => Object.assign({ empName: x.emp.name }, c))) : db.cases[month] || []);

  // Tổng lượt trong bảng đang xem trước, để đối chiếu với tổng trên báo cáo HIS.
  function totals(items) {
    const groups = new Map();
    for (const i of items) {
      const who = (db.employees.find((e) => e.id === i.empId) || {}).name || (i.person ? i.person + ' (chưa nhận ra)' : '(không ghi người)');
      const key = who + '\u0000' + i.name;
      const g = groups.get(key) || { who, name: i.name, all: 0, chosen: 0 };
      const q = i.qty > 0 ? i.qty : 0;
      g.all += q;
      if (i.use && i.empId && !i.errors.length) g.chosen += q;
      groups.set(key, g);
    }
    const list = [...groups.values()].sort((a, b) => a.who.localeCompare(b.who, 'vi') || a.name.localeCompare(b.name, 'vi'));
    const sum = (k) => list.reduce((a, g) => a + g[k], 0);
    return `<h3>Tổng lượt trong file (đối chiếu với HIS)</h3><div class="scroll"><table id="totals"><tr><th>Người thực hiện</th><th>Dịch vụ</th><th>Lượt trong file</th><th>Lượt sẽ nạp</th></tr>
      ${list.map((g) => `<tr><td>${esc(g.who)}</td><td>${esc(g.name)}</td><td class="r">${g.all}</td><td class="r">${g.chosen}</td></tr>`).join('')}
      <tr class="sum"><td colspan="2">Tổng cộng</td><td class="r">${sum('all')}</td><td class="r">${sum('chosen')}</td></tr></table></div>`;
  }

  // ---------- nạp bảng kê, lưu chứng từ ----------
  let preview = null; // { month, items }
  let files = [];     // thông tin chứng từ (không giữ nội dung)
  const activePeople = () => db.employees.filter((e) => e.active !== false && e.type !== 'quanly');

  async function reloadFiles() {
    try { files = (await window.Files.all()).map(({ blob, ...info }) => info); }
    catch (e) { console.warn('Không mở được kho chứng từ', e); }
    render();
  }

  // tables: [{ rows, source }] - một hoặc nhiều file, gộp chung một bảng xem trước.
  function analyzeTables(tables) {
    const items = [], problems = [];
    const sig = (i) => [i.day, i.empId, window.Import.plain(i.name), i.qty, i.price, i.pct].join('|');
    for (const { rows, source } of tables) {
      const earlier = new Set(items.map(sig)); // cùng nội dung ở hai file khác nhau cũng coi là trùng
      try {
        const found = window.Import.analyze(rows, { employees: activePeople(), services: db.services, month, existing: db.cases[month] || [] });
        if (!found.length) problems.push(`${source}: không có dòng dữ liệu dưới tiêu đề.`);
        items.push(...found.map((i) => Object.assign(i, { source, duplicate: i.duplicate || (!!i.empId && earlier.has(sig(i))) }, { use: false })));
      } catch (e) { problems.push(`${source}: ${e.message}`); }
    }
    items.forEach((i) => { i.use = !i.errors.length && !i.duplicate; });
    if (items.length) preview = { month, items };
    render();
    if (problems.length) alert(problems.join('\n'));
  }

  async function readSheet(file) {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      analyzeTables([{ source: file.name, rows: /\.xlsx?$/i.test(file.name) ? await window.Import.readXlsx(bytes) : window.Import.readText(new TextDecoder().decode(bytes)) }]);
    } catch (e) { alert('Không đọc được file: ' + e.message); }
  }

  async function addDocs(list, empId) {
    const skipped = [], tables = [], notes = [];
    for (const file of list) {
      if (!window.Files.TYPES.includes(file.type) || file.size > window.Files.MAX) { skipped.push(file.name); continue; }
      // PDF có chữ: đọc luôn bảng kê bên trong.
      if (file.type === 'application/pdf' && !locked()) {
        try {
          const rows = await window.Import.readPdf(new Uint8Array(await file.arrayBuffer()), window.pdfjsLib);
          if (rows) tables.push({ source: file.name, rows });
          else notes.push(`${file.name}: là bản scan/ảnh, không có chữ để nhận diện (vẫn được lưu).`);
        } catch (e) { notes.push(`${file.name}: không đọc được nội dung (${e.message}), vẫn được lưu.`); }
      }
      if (files.some((f) => f.month === month && f.name === file.name && f.size === file.size)) { notes.push(`${file.name}: đã lưu trước đó, không lưu thêm bản nữa.`); continue; }
      // Không chọn người thì nhận theo tên file, ví dụ "Nguyen Van Mau - phieu mo.pdf".
      const stem = ' ' + window.Import.plain(file.name.replace(/\.\w+$/, '')).replace(/[_\-.]+/g, ' ') + ' ';
      const found = db.employees.filter((e) => {
        const n = window.Import.plain(e.name).replace(/^(bs|ths|ts|dd|ktv)\.? /, '');
        return stem.includes(' ' + n + ' ') || (e.code && stem.includes(' ' + window.Import.plain(e.code) + ' '));
      });
      try {
        await window.Files.put({ id: uid(), month, empId: empId || (found.length === 1 ? found[0].id : ''), name: file.name, type: file.type, size: file.size, date: today(), blob: file });
      } catch (e) { alert('KHÔNG LƯU ĐƯỢC ' + file.name + ': ' + (e && e.message)); break; }
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    if (skipped.length) notes.push('Bỏ qua (chỉ nhận PDF, JPG, PNG, WEBP, GIF dưới 10 MB): ' + skipped.join(', '));
    await reloadFiles();
    if (tables.length) analyzeTables(tables);
    if (notes.length) alert(notes.join('\n'));
  }

  function viewDocs() {
    const people = Object.fromEntries([['', '(chưa gán / tự nhận theo tên file)'], ...db.employees.map((e) => [e.id, e.name])]);
    const nameOf = (id) => (db.employees.find((e) => e.id === id) || {}).name || '—';
    const stale = preview && preview.month !== month;
    const shown = preview && !stale ? preview.items : null;
    const options = (sel) => `<option value="">-- chọn người --</option>${activePeople().map((e) => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}`;
    const table = !shown ? '' : `<div class="card"><h3>Xem trước: kiểm tra rồi mới nạp</h3>
      <p class="note">Vàng: nhận gần đúng, cần xem lại. Đỏ: thiếu hoặc sai, chưa nạp được. Dòng trùng với số đã có được bỏ chọn sẵn.</p>
      ${totals(shown)}
      <div class="scroll"><table><tr><th>Nạp</th><th>Dòng</th><th>Ngày</th><th>Tên trong file</th><th>Nhận là</th><th>Dịch vụ</th><th>Số ca</th><th>Giá</th><th>%</th><th>Tiền hưởng</th><th>Ghi chú</th></tr>
      ${shown.map((i, n) => {
        const bad = i.errors.length || !i.empId;
        const note = [...i.errors, i.empId ? '' : 'chưa nhận ra người', i.match === 'gan' ? 'tên gần đúng' : '', i.duplicate ? 'có thể đã nạp' : ''].filter(Boolean).join('; ');
        const v = (x) => (Number.isFinite(x) ? money(x) : '?');
        return `<tr class="${bad ? 'bad' : i.match === 'gan' || i.duplicate ? 'check-row' : ''}"><td><input type="checkbox" data-pick="${n}" ${i.use && !bad ? 'checked' : ''} ${i.errors.length ? 'disabled' : ''}></td>
          <td title="${esc(i.source)}">${i.line}</td><td>${Number.isFinite(i.day) ? i.day : '?'}</td><td>${esc(i.person)}</td><td><select data-who="${n}">${options(i.empId)}</select></td><td>${esc(i.name)}</td>
          <td class="r">${Number.isFinite(i.qty) ? i.qty : '?'}</td><td class="r">${v(i.price)}</td><td class="r">${Number.isFinite(i.pct) ? i.pct : '?'}</td><td class="r">${v(Math.round(i.qty * i.price * i.pct / 100))}</td><td>${esc(note)}</td></tr>`;
      }).join('')}</table></div>
      <p><button class="primary" data-act="doImport">Nạp các dòng đã chọn</button> <button data-act="dropImport">Bỏ</button></p></div>`;
    const input = locked() ? '<p><b class="tag">Tháng đã chốt lương, không nạp thêm ca được</b></p>' : `<div class="card"><h3>1. Nạp bảng kê ca đã thực hiện, tháng ${viMonth(month)}</h3>
      <p class="note">Báo cáo xuất từ HIS nạp được ở đây. Cột cần có: <b>Người thực hiện</b>, <b>Dịch vụ</b> (hoặc tên tương đương); thêm Ngày, Số ca, Giá, %. Thiếu Giá và % thì lấy theo danh mục. Nhận file .xlsx, .csv (trang tính đầu tiên).</p>
      <p><label class="file">Chọn file bảng kê <input type="file" id="sheetFile" accept=".xlsx,.csv,.txt"></label> <button data-act="template">Tải file mẫu</button></p>
      <p><textarea id="pasteBox" rows="4" aria-label="Dán bảng kê" placeholder="Hoặc dán vùng đã copy từ Excel (cả dòng tiêu đề) vào đây"></textarea></p>
      <button data-act="paste">Đọc nội dung đã dán</button></div>`;
    const docs = files.filter((f) => f.month === month);
    return `${input}${stale ? `<p class="note">Bảng xem trước thuộc kỳ ${viMonth(preview.month)}; chọn lại kỳ đó để nạp.</p>` : ''}${table}
      <div class="card"><h3>2. Lưu ảnh, PDF chứng từ tháng ${viMonth(month)}</h3>
        <p class="note">Ảnh và PDF được lưu làm bằng chứng đối chiếu; PDF có chữ (xuất từ Excel, phần mềm phòng khám) được <b>đọc luôn</b> và hiện bảng xem trước ở trên. PDF scan và ảnh chỉ được lưu, không đọc chữ. Chứng từ có thông tin người bệnh: chỉ lưu khi cần và giữ kín file sao lưu.</p>
        <div class="grid"><label>Gán cho<select id="docPerson">${Object.entries(people).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Chọn ảnh hoặc PDF (nhiều file)<input type="file" id="docFiles" multiple accept=".pdf,image/jpeg,image/png,image/webp,image/gif"></label></div>
        <div class="scroll"><table><tr><th>Tên file</th><th>Người</th><th>Ngày lưu</th><th>Dung lượng</th><th></th></tr>${docs.map((f) => `<tr><td>${esc(f.name)}</td><td>${esc(nameOf(f.empId))}</td><td>${esc(f.date)}</td><td class="r">${money(f.size / 1024)} KB</td><td><button data-act="openDoc" data-id="${f.id}">Mở</button> <button class="danger" data-act="delDoc" data-id="${f.id}">Xoá</button></td></tr>`).join('') || '<tr><td colspan="5">Chưa có chứng từ.</td></tr>'}</table></div></div>
      ${pivot(monthLines())}`;
  }

  // ---------- tính & chi lương ----------
  const COLS = [
    ['Công', (r) => r.paid], ['Lương công', (r) => r.salary], ['Phụ cấp', (r) => r.allowIns + r.allowLunch + r.allowOther + r.allowFree],
    ['Trực', (r) => r.dutyPay], ['Làm thêm/đêm', (r) => r.otPay + r.nightPay], ['Thưởng', (r) => r.bonus], ['Thực thu', (r) => r.revenue || 0], ['Lương theo %', (r) => r.commission || 0], ['CĐHA %', (r) => r.cdhaPay || 0], ['PTTT %', (r) => r.ptttPay || 0], ['DV khác %', (r) => (r.casePay || 0) - (r.cdhaPay || 0) - (r.ptttPay || 0)], ['Tổng thu nhập', (r) => r.gross],
    ['BH người LĐ', (r) => r.empIns], ['Đoàn phí', (r) => r.dues], ['Thuế TNCN', (r) => r.pit], ['Tạm ứng', (r) => r.advance], ['Khấu trừ khác', (r) => r.otherDeduct], ['Thực lĩnh', (r) => r.net],
  ];
  const total = (rows, f) => rows.reduce((a, x) => a + f(x.r), 0);

  function payTable(rows, interactive) {
    const paid = (locked() && locked().paid) || {};
    return `<table><tr><th>Họ tên</th>${COLS.map(([l]) => `<th>${l}</th>`).join('')}${interactive ? '<th>Chi lương</th><th></th>' : '<th>Ký nhận</th>'}</tr>
      ${rows.map(({ emp, r }) => `<tr><td>${esc(emp.name)}${interactive && r.warnings.length ? ` <span class="warn" title="${esc(r.warnings.join('\n'))}">⚠</span>` : ''}</td>
        ${COLS.map(([l, f]) => `<td class="r">${l === 'Công' ? f(r) : money(f(r))}</td>`).join('')}
        ${interactive ? `<td>${!locked() ? '—' : paid[emp.id] ? `<span class="ok">Đã chi ${esc(paid[emp.id].date)} (${esc(paid[emp.id].method)})</span> <button data-act="unpay" data-id="${emp.id}">Huỷ</button>` : `<button data-act="pay" data-id="${emp.id}" data-method="Chuyển khoản">CK</button> <button data-act="pay" data-id="${emp.id}" data-method="Tiền mặt">Tiền mặt</button>`}</td><td><button data-act="slip" data-id="${emp.id}">Phiếu lương</button></td>` : '<td style="min-width:25mm"></td>'}</tr>`).join('')}
      <tr class="sum"><td>Tổng cộng (${rows.length} người)</td>${COLS.map(([l, f]) => `<td class="r">${l === 'Công' ? '' : money(total(rows, f))}</td>`).join('')}<td></td>${interactive ? '<td></td>' : ''}</tr></table>`;
  }

  function viewPayroll() {
    const rows = payrollRows();
    const warns = rows.filter((x) => x.r.warnings.length).map((x) => `<li><b>${esc(x.emp.name)}</b>: ${esc(x.r.warnings.join(' '))}</li>`).join('');
    const coIns = total(rows, (r) => r.coIns), kpcd = total(rows, (r) => r.kpcd);
    return `<div class="bar">
        ${locked() ? `<b class="tag">Đã chốt ngày ${esc(locked().lockedAt)}</b><button data-act="unlock">Mở khoá</button><button data-act="payAll">Đánh dấu đã chuyển khoản tất cả</button>` : '<button class="primary" data-act="lock">Chốt lương tháng ' + viMonth(month) + '</button>'}
        <button data-act="printPay">In bảng lương</button><button data-act="printSlips">In tất cả phiếu lương</button>
        <button data-act="csvPay">Xuất Excel (CSV)</button><button data-act="csvBank">Danh sách chuyển khoản (Excel)</button></div>
      <div class="stats">
        <div><small>Tổng thu nhập</small><b>${money(total(rows, (r) => r.gross))}</b></div>
        <div><small>Thực lĩnh</small><b>${money(total(rows, (r) => r.net))}</b></div>
        <div><small>Công ty đóng BH + KPCĐ</small><b>${money(coIns + kpcd)}</b></div>
        <div><small>Tổng chi phí nhân sự</small><b>${money(total(rows, (r) => r.companyCost))}</b></div>
      </div>
      <div class="scroll">${payTable(rows, true)}</div>
      ${warns ? `<div class="card warnbox"><b>Cần kiểm tra</b><ul>${warns}</ul></div>` : ''}`;
  }

  function slip({ emp, r }) {
    const s = db.settings;
    const line = (l, v, always) => (v || always ? `<tr><td>${l}</td><td class="r">${money(v)}</td></tr>` : '');
    return `<section class="slip"><p><b>${esc(s.company)}</b><br>${esc(s.address)}${s.taxCode ? ' · MST ' + esc(s.taxCode) : ''}</p>
      <h2>PHIẾU LƯƠNG THÁNG ${viMonth(month)}</h2>
      <p>Họ tên: <b>${esc(emp.name)}</b> · Mã: ${esc(emp.code)} · ${esc(emp.title)} ${esc(emp.dept)}<br>${esc(E.TYPES[emp.type])}<br>Công hưởng lương: ${r.paid}/${r.std}${emp.salaryMode === 'gio' ? ' · Giờ làm: ' + r.hours : ''} · Ca trực: ${r.duty} · Giờ làm thêm: ${r.otHours}</p>
      <table>
        <tr><th colspan="2">Thu nhập</th></tr>${line('Lương theo công', r.salary, true)}${line('Phụ cấp tính đóng BH', r.allowIns)}${line('Ăn giữa ca', r.allowLunch)}${line('Phụ cấp khác', r.allowOther)}${line('Khoản miễn thuế', r.allowFree)}${line('Tiền trực', r.dutyPay)}${line('Làm thêm giờ', r.otPay)}${line('Phụ trội làm đêm', r.nightPay)}${line('Thưởng', r.bonus)}${(r.cases || []).map((c) => line(`${esc(c.name)}: ${c.qty} ca × ${money(c.price)} × ${c.pct}%`, c.amount)).join('')}${r.commission ? line(`Theo thực thu ${money(r.revenue)} × ${emp.revenueRate}%`, r.commission) : ''}${line('<b>Tổng thu nhập</b>', r.gross, true)}
        <tr><th colspan="2">Khấu trừ</th></tr>${line('BHXH (8%)', r.ins.empBHXH)}${line('BHYT (1,5%)', r.ins.empBHYT)}${line('BHTN (1%)', r.ins.empBHTN)}${line('Đoàn phí', r.dues)}${line('Thuế TNCN', r.pit, true)}${line('Tạm ứng', r.advance)}${line('Khấu trừ khác', r.otherDeduct)}
        <tr class="sum"><td>THỰC LĨNH</td><td class="r">${money(r.net)}</td></tr>
        <tr><th colspan="2">Công ty đóng thêm cho bạn</th></tr>${line('BHXH, BHYT, BHTN, TNLĐ', r.coIns, true)}
      </table>
      <div class="sign"><div>Người lập</div><div>Kế toán trưởng</div><div>Người nhận</div></div></section>`;
  }

  // ---------- cổ đông ----------
  // Ghép cổ đông với người trong bảng lương theo CCCD/MST, không có thì theo đúng họ tên.
  function holderIncome(year) {
    const key = (x) => String(x || '').trim().toLowerCase();
    const same = (h, e) => (key(h.taxId) && key(e.taxId) ? key(h.taxId) === key(e.taxId) : key(h.name) === key(e.name));
    return db.holders.map((h) => {
      const t = { name: h.name, works: db.employees.some((e) => same(h, e)), gross: 0, ins: 0, pit: 0, net: 0, div: 0, divTax: 0 };
      for (const m of Object.keys(db.payrolls).filter((k) => k.startsWith(year)))
        for (const { emp, r } of db.payrolls[m].rows) if (same(h, emp)) { t.gross += r.gross; t.ins += r.empIns; t.pit += r.pit; t.net += r.net; }
      for (const d of db.dividends.filter((x) => x.date.startsWith(year)))
        for (const r of d.rows) if (r.id === h.id) { t.div += r.gross; t.divTax += r.tax; }
      return t;
    });
  }
  function holderTable() {
    const year = month.slice(0, 4);
    if (!db.holders.length) return '';
    return `<h3>Thu nhập của cổ đông năm ${year} (lương từ các tháng đã chốt, cổ tức theo ngày chia)</h3>
      <p class="note">Cổ đông có đi làm được nhận ra khi CCCD/MST (hoặc họ tên) trùng với tab Nhân sự.</p>
      <div class="scroll"><table><tr><th>Cổ đông</th><th>Đi làm</th><th>Lương, thù lao</th><th>BH đã trừ</th><th>Thuế lương</th><th>Lương thực lĩnh</th><th>Cổ tức</th><th>Thuế cổ tức</th><th>Tổng thực nhận</th></tr>
      ${holderIncome(year).map((t) => `<tr><td>${esc(t.name)}</td><td>${t.works ? 'Có' : '—'}</td>${[t.gross, t.ins, t.pit, t.net, t.div, t.divTax, t.net + t.div - t.divTax].map((v) => `<td class="r">${money(v)}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }

  function viewHolders() {
    const h = editing && (db.holders.find((x) => x.id === editing) || { id: 'new' });
    const totalShares = db.holders.reduce((a, x) => a + (+x.shares || 0), 0);
    return `<div class="bar"><button class="primary" data-act="edit" data-id="new">+ Thêm cổ đông</button></div>
      ${!h ? '' : `<form id="holderForm" class="card"><div class="grid">${field('Họ tên', 'name', h.name, 'text', 'required')}${num('shares', 'Số cổ phần', h.shares)}${field('CCCD / MST', 'taxId', h.taxId)}${field('Ngân hàng', 'bank', h.bank)}${field('Số tài khoản', 'account', h.account)}</div>
        <p><button class="primary">Lưu</button> <button type="button" data-act="cancel">Huỷ</button> ${h.id !== 'new' ? `<button type="button" class="danger" data-act="delHolder" data-id="${h.id}">Xoá</button>` : ''}</p></form>`}
      <div class="scroll"><table><tr><th>Cổ đông</th><th>Số cổ phần</th><th>Tỷ lệ</th><th></th></tr>${db.holders.map((x) => `<tr><td>${esc(x.name)}</td><td class="r">${money(x.shares)}</td><td class="r">${totalShares ? (100 * x.shares / totalShares).toFixed(2) : 0}%</td><td><button data-act="edit" data-id="${x.id}">Sửa</button></td></tr>`).join('') || '<tr><td colspan="4">Chưa có cổ đông.</td></tr>'}</table></div>
      ${holderTable()}
      <form id="divForm" class="card"><h3>Chia cổ tức (thuế TNCN 5%)</h3>
        <p class="note">Công ty cổ phần chỉ được trả cổ tức từ lợi nhuận sau thuế, sau khi hoàn thành nghĩa vụ thuế, trích quỹ, bù lỗ và vẫn trả đủ nợ đến hạn; cần nghị quyết Đại hội đồng cổ đông. Cổ tức không phải tiền lương. Cổ đông đi làm thì thêm ở tab Nhân sự để nhận lương; thù lao HĐQT không có hợp đồng lao động thì chọn loại "Ngoài hợp đồng"; người quản lý không hưởng lương thì chọn "Người quản lý không hưởng lương".</p>
        <div class="grid">${field('Ngày chia', 'date', today(), 'date', 'required')}${field('Nội dung', 'note', 'Cổ tức năm ' + (+month.slice(0, 4) - 1))}${field('Tổng cổ tức trước thuế', 'total', '', 'number', 'min="1" required')}</div>
        <p><button class="primary">Lập bảng chia</button></p></form>
      ${db.dividends.slice().reverse().map((d) => `<div class="card"><b>${esc(d.note)}</b> · ${esc(d.date)} · Tổng ${money(d.total)}
        <div class="scroll"><table><tr><th>Cổ đông</th><th>Cổ phần</th><th>Trước thuế</th><th>Thuế 5%</th><th>Thực nhận</th></tr>${d.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="r">${money(r.shares)}</td><td class="r">${money(r.gross)}</td><td class="r">${money(r.tax)}</td><td class="r">${money(r.net)}</td></tr>`).join('')}</table></div>
        <button data-act="csvDiv" data-id="${d.id}">Xuất Excel</button> <button class="danger" data-act="delDiv" data-id="${d.id}">Xoá</button></div>`).join('')}`;
  }

  // ---------- báo cáo ----------
  // Bảng nộp báo cáo thuế, BHXH: cùng số liệu với bảng thực trả, chỉ trình bày theo cột của cơ quan quản lý.
  const TAX_COLS = [
    ['Tổng thu nhập thực trả', (r) => r.gross], ['Thu nhập miễn thuế', (r) => r.exempt], ['Mức đóng BH', (r) => r.ins.base],
    ['BH người LĐ', (r) => r.empIns], ['BH + KPCĐ công ty', (r) => r.coIns + r.kpcd], ['Giảm trừ gia cảnh', (r) => r.deduction],
    ['Thu nhập tính thuế', (r) => r.assessable], ['Thuế TNCN', (r) => r.pit], ['Thực lĩnh', (r) => r.net],
  ];
  function taxTable(rows) {
    return `<div class="scroll"><table id="taxTable"><tr><th>Họ tên</th><th>MST/CCCD</th>${TAX_COLS.map(([l]) => `<th>${l}</th>`).join('')}</tr>
      ${rows.map(({ emp, r }) => `<tr><td>${esc(emp.name)}</td><td>${esc(emp.taxId)}</td>${TAX_COLS.map(([, f]) => `<td class="r">${money(f(r))}</td>`).join('')}</tr>`).join('')}
      <tr class="sum"><td colspan="2">Tổng cộng</td>${TAX_COLS.map(([, f]) => `<td class="r">${money(total(rows, f))}</td>`).join('')}</tr></table></div>`;
  }

  const COMPARE_COLS = [
    ['Theo hợp đồng (đủ công)', (x) => x.plan], ['Thực trả', (x) => x.actual], ['Chênh lệch', (x) => (x.plan === null ? null : x.actual - x.plan)],
    ['Do ngày công, giờ làm', (x) => x.time], ['CĐHA, PTTT, % thực thu', (x) => x.services], ['Trực, làm thêm, đêm', (x) => x.extra], ['Thưởng', (x) => x.bonus],
  ];
  function compareRows() {
    return payrollRows().map(({ emp, r }) => {
      const x = {
        emp, plan: E.contractGross(emp, month, db.settings), actual: r.gross,
        services: (r.casePay || 0) + (r.commission || 0), extra: r.dutyPay + r.otPay + r.nightPay, bonus: r.bonus,
      };
      x.time = x.plan === null ? null : x.actual - x.services - x.extra - x.bonus - x.plan;
      return x;
    });
  }
  function compareTable(list) {
    const sum = (f) => list.reduce((a, x) => a + f(x), 0);
    return `<div class="scroll"><table id="compareTable"><tr><th>Họ tên</th>${COMPARE_COLS.map(([l]) => `<th>${l}</th>`).join('')}</tr>
      ${list.map((x) => `<tr><td>${esc(x.emp.name)}</td>${COMPARE_COLS.map(([, f]) => `<td class="r">${f(x) === null ? '—' : money(f(x))}</td>`).join('')}</tr>`).join('')}
      <tr class="sum"><td>Tổng cộng</td>${COMPARE_COLS.map(([, f]) => `<td class="r">${money(sum(f))}</td>`).join('')}</tr></table></div>`;
  }

  function viewReports() {
    const rows = payrollRows();
    const sum = (f) => money(total(rows, f));
    const tr = (l, a, b) => `<tr><td>${l}</td><td class="r">${a}</td><td class="r">${b}</td></tr>`;
    const year = month.slice(0, 4);
    const annual = {};
    const months = Object.keys(db.payrolls).filter((m) => m.startsWith(year)).sort();
    for (const m of months) {
      for (const { emp, r } of db.payrolls[m].rows) {
        const a = (annual[emp.id] = annual[emp.id] || { name: emp.name, taxId: emp.taxId, gross: 0, exempt: 0, ins: 0, pit: 0, net: 0 });
        a.gross += r.gross; a.exempt += r.exempt; a.ins += r.empIns; a.pit += r.pit; a.net += r.net;
      }
    }
    const depts = {};
    for (const { emp, r } of rows) depts[emp.dept || '(chưa ghi)'] = (depts[emp.dept || '(chưa ghi)'] || 0) + r.companyCost;
    return `<h3>So sánh theo hợp đồng và thực trả, tháng ${viMonth(month)}</h3>
      <p class="note">Cột "Theo hợp đồng" là mức dự kiến để đối chiếu; dấu — là người không có mức cố định. Thuế và bảo hiểm tính trên số thực trả.${locked() ? ' Mức hợp đồng tính theo cài đặt hiện tại.' : ''}</p>
      <p><button data-act="xlsxCompare">Xuất Excel bảng so sánh</button></p>${compareTable(compareRows())}
      <h3>Bảng lương báo cáo thuế, BHXH tháng ${viMonth(month)} ${locked() ? '' : '(tạm tính, chưa chốt)'}</h3>
      <p class="note">Lấy từ cùng số liệu với bảng thực trả ở tab Tính & chi lương, nên tổng thu nhập và thực lĩnh luôn khớp.</p>
      <p><button data-act="xlsxTax">Xuất Excel</button></p>${taxTable(rows)}
      <h3>Bảo hiểm, công đoàn, thuế phải nộp tháng ${viMonth(month)} ${locked() ? '' : '(tạm tính, chưa chốt)'}</h3>
      <div class="scroll"><table><tr><th>Khoản</th><th>Người lao động</th><th>Công ty</th></tr>
        ${tr('BHXH (gồm TNLĐ-BNN phía công ty)', sum((r) => r.ins.empBHXH), sum((r) => r.ins.coBHXH))}
        ${tr('BHYT', sum((r) => r.ins.empBHYT), sum((r) => r.ins.coBHYT))}
        ${tr('BHTN', sum((r) => r.ins.empBHTN), sum((r) => r.ins.coBHTN))}
        ${tr('Công đoàn (đoàn phí / kinh phí)', sum((r) => r.dues), sum((r) => r.kpcd))}
        ${tr('Thuế TNCN khấu trừ', sum((r) => r.pit), '—')}</table></div>
      <h3>Chi phí nhân sự theo bộ phận</h3>
      <div class="scroll"><table><tr><th>Bộ phận</th><th>Chi phí</th></tr>${Object.entries(depts).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r">${money(v)}</td></tr>`).join('')}</table></div>
      <h3>Tổng hợp năm ${year} theo người (từ ${months.length} tháng đã chốt)</h3>
      <p><button data-act="csvYear">Xuất Excel (CSV)</button></p>
      <div class="scroll"><table><tr><th>Họ tên</th><th>MST/CCCD</th><th>Tổng thu nhập</th><th>Miễn thuế</th><th>BH đã trừ</th><th>Thuế đã khấu trừ</th><th>Thực lĩnh</th></tr>
        ${Object.values(annual).map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.taxId)}</td>${[a.gross, a.exempt, a.ins, a.pit, a.net].map((v) => `<td class="r">${money(v)}</td>`).join('')}</tr>`).join('')}</table></div>`;
  }

  // ---------- cài đặt ----------
  function viewSettings() {
    const s = db.settings, p = E.legalFor(month, {});
    const o = s.overrides;
    const ov = (k, l) => field(`${l} <small>(mặc định ${money(p[k])})</small>`, k, o[k] === undefined ? '' : o[k], 'number', 'min="0"');
    return `<form id="setForm" class="card"><h3>Công ty</h3><div class="grid">
        ${field('Tên công ty', 'company', s.company, 'text', 'required')}${field('Địa chỉ', 'address', s.address)}${field('Mã số thuế', 'taxCode', s.taxCode)}
        ${select('Vùng lương tối thiểu', 'region', s.region, { 1: 'Vùng I', 2: 'Vùng II', 3: 'Vùng III', 4: 'Vùng IV' })}
        ${select('Ngày nghỉ hằng tuần', 'restDays', s.restDays.join(','), { 0: 'Chủ nhật', '0,6': 'Thứ Bảy và Chủ nhật' })}
        ${field('Ngày lễ (tháng-ngày, cách nhau dấu phẩy; tự thêm Tết âm, Giỗ Tổ...)', 'holidays', s.holidays.join(', '))}
        ${field('Danh sách bằng cấp (cách nhau dấu ;)', 'degrees', s.degrees.join('; '))}</div>
        ${check('Trích kinh phí công đoàn 2%', 'kpcd', s.kpcd)}
        <h3>Tham số pháp lý tháng ${viMonth(month)}</h3><p class="note">Để trống là dùng mức mặc định theo tháng đang chọn. Chỉ nhập khi luật thay đổi.</p>
        <div class="grid">${ov('selfDeduction', 'Giảm trừ bản thân')}${ov('dependentDeduction', 'Giảm trừ người phụ thuộc')}${ov('baseSalary', 'Lương cơ sở')}${ov('casualThreshold', 'Ngưỡng khấu trừ 10%')}</div>
        <p><button class="primary">Lưu cài đặt</button></p></form>
      <div class="card"><h3>Sao lưu dữ liệu</h3><p class="note">Dữ liệu chỉ nằm trong trình duyệt của máy này. Xoá lịch sử/dữ liệu trình duyệt sẽ mất. Hãy tải bản sao lưu sau mỗi kỳ lương và cất nơi an toàn (file chứa thông tin cá nhân).</p>
        <button class="primary" data-act="backup">Tải file sao lưu</button> <label class="file">Phục hồi từ file <input type="file" id="restore" accept=".json"></label></div>`;
  }

  // ---------- hành động ----------
  function demo() {
    const mk = (o) => Object.assign({ id: uid(), active: true, insured: 'du', selfDeduction: true, salaryMode: 'thang', type: 'hdld' }, o);
    db.employees = [
      mk({ code: 'BS01', name: 'BS. Nguyễn Văn Mẫu', title: 'Bác sĩ phụ trách chuyên môn', dept: 'Khám bệnh', baseSalary: 30000000, allowIns: 5000000, allowLunch: 730000, dutyRate: 500000, dependents: 2 }),
      mk({ code: 'DD01', name: 'Trần Thị Mẫu', title: 'Điều dưỡng', dept: 'Điều dưỡng', baseSalary: 8000000, allowIns: 800000, allowLunch: 730000, dutyRate: 200000, unionMember: true }),
      mk({ code: 'BS02', name: 'BS. Lê Văn Thử', title: 'Bác sĩ ngoài giờ', dept: 'Khám bệnh', type: 'ngoai', salaryMode: 'ngay', baseSalary: 1500000 }),
      mk({ code: 'LT01', name: 'Phạm Thị Thử', title: 'Lễ tân', dept: 'Hành chính', type: 'thuviec', baseSalary: 6000000 }),
    ];
    db.services = [{ id: uid(), name: 'Chụp X-quang (ví dụ)', group: 'CĐHA', price: 150000, pct: 10 }, { id: uid(), name: 'Thủ thuật (ví dụ)', group: 'PTTT', price: 2000000, pct: 20 }];
    db.holders = [{ id: uid(), name: 'Cổ đông A', shares: 6000 }, { id: uid(), name: 'Cổ đông B', shares: 4000 }];
  }

  const actions = {
    tab: (id) => { tab = id; editing = null; },
    edit: (id) => { editing = id; setTimeout(() => window.scrollTo(0, 0)); },
    cancel: () => { editing = null; },
    demo,
    delEmp: (id) => {
      if (!confirm('Xoá người này? Bảng lương đã chốt vẫn giữ nguyên. Nếu chỉ nghỉ việc, nên bỏ chọn "Đang làm việc".')) return;
      db.employees = db.employees.filter((x) => x.id !== id); editing = null;
    },
    delHolder: (id) => { if (confirm('Xoá cổ đông này?')) { db.holders = db.holders.filter((x) => x.id !== id); editing = null; } },
    delDegree: (id) => { const emp = db.employees.find((x) => x.id === editing); if (emp && confirm('Xoá mốc nâng bằng này?')) delete emp.degreeChanges[id]; },
    goMonth: (id) => { month = id; },
    delSvc: (id) => { if (confirm('Xoá dịch vụ này? Các ca đã nhập vẫn giữ nguyên.')) { db.services = db.services.filter((x) => x.id !== id); editing = null; } },
    delCase: (id) => { if (!locked() && confirm('Xoá dòng này?')) db.cases[month] = db.cases[month].filter((x) => x.id !== id); },
    csvCases: () => {
      const rows = payrollRows().flatMap(({ emp, r }) => (r.cases || []).map((c) => [c.day, emp.name, c.name, +c.qty, +c.price, +c.pct, c.amount]));
      xlsx(`ca-chup-pttt-${month}.xlsx`, [['Ngày', 'Người thực hiện', 'Dịch vụ', 'Số ca', 'Giá', '%', 'Tiền hưởng'], ...rows.sort((a, b) => a[0] - b[0])]);
    },
    paste: () => { const t = $('#pasteBox').value; if (t.trim()) analyzeTables([{ source: 'Nội dung dán', rows: window.Import.readText(t) }]); },
    template: () => xlsx('mau-bang-ke.xlsx', [['Ngày', 'Người thực hiện', 'Dịch vụ', 'Số ca', 'Giá', '%'],
      [1, (activePeople()[0] || {}).name || 'Nguyễn Văn A', (db.services[0] || {}).name || 'Chụp X-quang', 1, '', '']]),
    dropImport: () => { preview = null; },
    doImport: () => {
      if (locked() || !preview || preview.month !== month) return;
      const chosen = preview.items.filter((i) => i.use && i.empId && !i.errors.length);
      if (!chosen.length) return alert('Chưa chọn dòng nào hợp lệ.');
      const list = (db.cases[month] = db.cases[month] || []);
      for (const i of chosen) list.push({ id: uid(), day: i.day, empId: i.empId, empName: db.employees.find((e) => e.id === i.empId).name, name: i.name, group: i.group, qty: i.qty, price: i.price, pct: i.pct });
      const left = preview.items.length - chosen.length;
      preview = null;
      alert(`Đã nạp ${chosen.length} dòng.` + (left ? ` Bỏ lại ${left} dòng.` : ''));
    },
    openDoc: (id) => {
      const tabRef = window.open('', '_blank'); // mở ngay khi bấm để không bị chặn
      window.Files.get(id).then((f) => {
        const url = URL.createObjectURL(f.blob);
        if (tabRef) tabRef.location = url; else download(f.name, f.blob, f.type);
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      });
    },
    delDoc: (id) => { if (confirm('Xoá chứng từ này? Không lấy lại được nếu chưa sao lưu.')) window.Files.remove(id).then(reloadFiles); },
    delDiv: (id) => { if (confirm('Xoá bảng chia cổ tức này?')) db.dividends = db.dividends.filter((x) => x.id !== id); },
    fill: () => {
      for (const e of db.employees.filter((x) => x.active !== false)) {
        // Người trả theo ngày công (cộng tác viên) phải chấm tay.
        if (e.salaryMode === 'ngay' || (e.salaryMode === 'gio' && !E.yearConfig(e, month, db.settings).hoursPerDay) || e.type === 'quanly') continue;
        const a = record(e.id);
        for (let d = 1; d <= E.daysInMonth(month); d++) {
          if (a.days[d] || db.settings.restDays.includes(E.weekday(month, d))) continue;
          const md = month.slice(5) + '-' + String(d).padStart(2, '0');
          a.days[d] = db.settings.holidays.includes(md) ? 'L' : 'X';
        }
      }
    },
    clearAtt: () => { if (confirm('Xoá toàn bộ chấm công, trực, thưởng, tạm ứng tháng ' + viMonth(month) + '?')) delete db.attendance[month]; },
    lock: () => {
      const rows = payrollRows();
      if (!rows.length) return alert('Chưa có nhân sự.');
      const n = rows.filter((x) => x.r.warnings.length).length;
      if (!confirm(`Chốt lương tháng ${viMonth(month)}?` + (n ? `\nCòn ${n} người có cảnh báo cần kiểm tra.` : ''))) return;
      db.payrolls[month] = JSON.parse(JSON.stringify({ lockedAt: today(), rows, attendance: db.attendance[month] || {}, paid: {} }));
    },
    unlock: () => {
      const paid = Object.keys(locked().paid).length;
      if (confirm('Mở khoá để tính lại?' + (paid ? `\nCÓ ${paid} NGƯỜI ĐÃ CHI LƯƠNG: thông tin đã chi của tháng này sẽ bị xoá.` : ''))) delete db.payrolls[month];
    },
    pay: (id, el) => { locked().paid[id] = { date: today(), method: el.dataset.method }; },
    unpay: (id) => { if (confirm('Huỷ đánh dấu đã chi?')) delete locked().paid[id]; },
    payAll: () => {
      if (!confirm('Đánh dấu mọi người chưa nhận là đã chuyển khoản hôm nay?')) return;
      for (const { emp, r } of locked().rows) if (!locked().paid[emp.id] && r.net > 0) locked().paid[emp.id] = { date: today(), method: 'Chuyển khoản' };
    },
    slip: (id) => print(slip(payrollRows().find((x) => x.emp.id === id))),
    printSlips: () => print(payrollRows().map(slip).join('')),
    printPay: () => print(`<p><b>${esc(db.settings.company)}</b></p><h2>BẢNG THANH TOÁN TIỀN LƯƠNG THÁNG ${viMonth(month)}${locked() ? '' : ' (TẠM TÍNH)'}</h2>${payTable(payrollRows(), false)}<div class="sign"><div>Người lập</div><div>Kế toán trưởng</div><div>Giám đốc</div></div>`, true),
    csvPay: () => csv(`bang-luong-${month}.csv`, [['Mã', 'Họ tên', 'Hợp đồng', ...COLS.map((c) => c[0]), 'BH + KPCĐ công ty', 'Chi phí công ty'],
      ...payrollRows().map(({ emp, r }) => [emp.code, emp.name, E.TYPES[emp.type], ...COLS.map(([, f]) => f(r)), r.coIns + r.kpcd, r.companyCost])]),
    csvBank: () => {
      const paid = (locked() && locked().paid) || {};
      // Lấy tài khoản mới nhất, để bổ sung sau khi chốt lương vẫn có hiệu lực.
      const due = payrollRows().filter((x) => x.r.net > 0 && !paid[x.emp.id])
        .map(({ emp, r }) => ({ emp: db.employees.find((e) => e.id === emp.id) || emp, net: r.net }));
      const ok = due.filter((x) => String(x.emp.account || '').trim());
      const missing = due.filter((x) => !ok.includes(x)).map((x) => x.emp.name);
      const notes = [];
      if (!locked()) notes.push('Tháng chưa chốt, đây là số tạm tính.');
      if (missing.length) notes.push('Chưa có số tài khoản, KHÔNG có trong file (trả tiền mặt hoặc bổ sung ở tab Nhân sự): ' + missing.join(', '));
      if (!ok.length) notes.push('Không có ai để chuyển khoản.');
      if (notes.length) alert(notes.join('\n'));
      if (!ok.length) return;
      xlsx(`chuyen-khoan-${month}.xlsx`, [['STT', 'Số tài khoản', 'Tên người hưởng', 'Ngân hàng', 'Số tiền', 'Nội dung'],
        ...ok.map(({ emp, net }, i) => [i + 1, String(emp.account).replace(/\s/g, ''), window.Xlsx.plain(emp.name).toUpperCase(), emp.bank || '', net, `Luong thang ${viMonth(month)}`])]);
    },
    csvAtt: () => {
      const n = E.daysInMonth(month);
      const data = locked() ? locked().attendance : db.attendance[month] || {};
      csv(`cham-cong-${month}.csv`, [['Mã', 'Họ tên', ...Array.from({ length: n }, (_, i) => i + 1), 'Công', 'Ca trực'],
        ...payrollRows().map(({ emp }) => { const a = data[emp.id] || { days: {} }; return [emp.code, emp.name, ...Array.from({ length: n }, (_, i) => a.days[i + 1] || ''), E.summarize(a).paid, a.duty || 0]; })]);
    },
    csvInternal: () => {
      const n = E.daysInMonth(month), data = db.internal[month] || {};
      xlsx(`cong-noi-bo-${month}.xlsx`, [['Họ tên', ...Array.from({ length: n }, (_, i) => String(i + 1)), 'Công'],
        ...internalPeople().map((p) => [p.name, ...Array.from({ length: n }, (_, i) => (data[p.id] || {})[i + 1] || ''), internalTotal(data[p.id])])]);
    },
    csvDiv: (id) => {
      const d = db.dividends.find((x) => x.id === id);
      xlsx(`co-tuc-${d.date}.xlsx`, [['Cổ đông', 'Cổ phần', 'Trước thuế', 'Thuế TNCN', 'Thực nhận', 'Ngân hàng', 'Số tài khoản'], ...d.rows.map((r) => [r.name, r.shares, r.gross, r.tax, r.net, r.bank, r.account])]);
    },
    xlsxCompare: () => xlsx(`so-sanh-luong-${month}.xlsx`, [['Mã', 'Họ tên', ...COMPARE_COLS.map((c) => c[0])],
      ...compareRows().map((x) => [x.emp.code, x.emp.name, ...COMPARE_COLS.map(([, f]) => (f(x) === null ? '' : f(x)))])]),
    xlsxTax: () => xlsx(`bao-cao-thue-bhxh-${month}.xlsx`, [['Mã', 'Họ tên', 'MST/CCCD', 'Số sổ BHXH', ...TAX_COLS.map((c) => c[0])],
      ...payrollRows().map(({ emp, r }) => [emp.code, emp.name, emp.taxId, emp.siNo, ...TAX_COLS.map(([, f]) => f(r))])]),
    csvYear: () => {
      const year = month.slice(0, 4);
      const out = [['Tháng', 'Mã', 'Họ tên', 'MST/CCCD', 'Tổng thu nhập', 'Miễn thuế', 'BH đã trừ', 'Thuế đã khấu trừ', 'Thực lĩnh']];
      for (const m of Object.keys(db.payrolls).filter((k) => k.startsWith(year)).sort())
        for (const { emp, r } of db.payrolls[m].rows) out.push([viMonth(m), emp.code, emp.name, emp.taxId || '', r.gross, r.exempt, r.empIns, r.pit, r.net]);
      csv(`tong-hop-${year}.csv`, out);
    },
    backup: async () => {
      try {
        const docs = await Promise.all((await window.Files.all()).map(({ blob, ...info }) => new Promise((ok, fail) => {
          const r = new FileReader();
          r.onload = () => ok(Object.assign(info, { data: r.result }));
          r.onerror = () => fail(r.error);
          r.readAsDataURL(blob);
        })));
        download(`sao-luu-luong-${today()}.json`, JSON.stringify(Object.assign({}, db, { files: docs })), 'application/json');
      } catch (e) { alert('Sao lưu lỗi: ' + (e && e.message)); }
    },
  };

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    actions[el.dataset.act](el.dataset.id, el);
    save(); render();
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.id === 'month') { if (el.value) month = el.value; return render(); }
    if (el.id === 'restore') return restore(el.files[0]);
    if (el.id === 'sheetFile') return readSheet(el.files[0]);
    if (el.id === 'docFiles') return addDocs([...el.files], $('#docPerson').value);
    if (el.dataset.pick !== undefined) { preview.items[el.dataset.pick].use = el.checked; return render(); }
    if (el.dataset.who !== undefined) {
      const item = preview.items[el.dataset.who];
      Object.assign(item, { empId: el.value, match: el.value ? 'dung' : '', use: !!el.value && !item.errors.length });
      return render();
    }
    if (el.name === 'serviceId') { // đổi dịch vụ thì lấy giá và % theo danh mục
      const svc = db.services.find((x) => x.id === el.value);
      el.form.price.value = svc.price; el.form.pct.value = svc.pct;
      return;
    }
    const { day, field: key, id, inday, year: yearKey } = el.dataset;
    const { degkey, degree } = el.dataset;
    if (degkey) {
      const name = db.settings.degrees[degree];
      const table = (db.settings.degreeRates[month] = db.settings.degreeRates[month] || {});
      table[name] = table[name] || {};
      table[name][degkey] = Math.min(Math.max(+el.value || 0, 0), degkey === 'hours' ? 24 : Infinity);
      save(); return render();
    }
    if (yearKey) {
      const emp = db.employees.find((x) => x.id === id);
      emp.years = emp.years || {};
      emp.years[month] = emp.years[month] || {};
      emp.years[month][yearKey] = Math.min(Math.max(+el.value || 0, 0), yearKey === 'hours' ? 24 : Infinity);
      save(); return render();
    }
    if (inday) {
      const m = (db.internal[month] = db.internal[month] || {});
      const days = (m[id] = m[id] || {});
      if (el.value) days[inday] = el.value; else delete days[inday];
      save(); return render();
    }
    if (!id || locked()) return;
    if (day) {
      const a = record(id);
      if (el.value) a.days[day] = el.value; else delete a.days[day];
      save(); render(); // cập nhật cột tổng công
    } else if (key) {
      record(id)[key] = Math.max(+el.value || 0, 0);
      save();
    }
  });

  function restore(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.version !== 1 || !Array.isArray(data.employees)) throw new Error('Không phải file sao lưu của phần mềm này.');
        // id được chèn vào HTML nên chỉ chấp nhận ký tự an toàn.
        const ids = [data.employees, data.holders || [], data.dividends || [], data.services || [], ...Object.values(data.cases || {}), ...Object.values(data.payrolls || {}).map((p) => p.rows.map((r) => r.emp))].flat().map((x) => x.id);
        if (ids.some((i) => !/^[\w-]+$/.test(i))) throw new Error('File sao lưu có mã không hợp lệ.');
        const docs = data.files;
        delete data.files;
        if (docs && docs.some((f) => !/^[\w-]+$/.test(f.id) || !window.Files.TYPES.includes(f.type) || !String(f.data).startsWith(`data:${f.type};base64,`))) throw new Error('Chứng từ trong file sao lưu không hợp lệ.');
        if (!confirm('Thay toàn bộ dữ liệu hiện tại bằng file này?')) return;
        if (docs) {
          const list = docs.map(({ data: url, ...info }) => {
            const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
            return Object.assign(info, { blob: new Blob([bytes], { type: info.type }) });
          });
          await window.Files.replace(list);
        }
        preview = null;
        db = normalize(data); save(); await reloadFiles();
      } catch (e) { alert('Không phục hồi được: ' + e.message); }
    };
    reader.readAsText(file);
  }

  document.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const data = Object.fromEntries(new FormData(form));
    if (form.id === 'empForm' || form.id === 'holderForm') {
      const list = form.id === 'empForm' ? db.employees : db.holders;
      for (const box of form.querySelectorAll('[type=checkbox]')) data[box.name] = box.checked;
      for (const input of form.querySelectorAll('[type=number]')) data[input.name] = +input.value || 0;
      const found = list.find((x) => x.id === editing);
      if (form.id === 'empForm') {
        if (data.newDegree && !data.newDegreeFrom) return alert('Hãy chọn tháng áp dụng cho bằng cấp mới.');
        if (data.newDegree) data.degreeChanges = Object.assign({}, found && found.degreeChanges, { [data.newDegreeFrom]: data.newDegree });
        delete data.newDegree; delete data.newDegreeFrom;
      }
      if (found) Object.assign(found, data); else list.push(Object.assign({ id: uid() }, data));
      editing = null;
    } else if (form.id === 'svcForm') {
      const item = { name: data.name, group: data.group, price: +data.price || 0, pct: +data.pct || 0 };
      const found = db.services.find((x) => x.id === editing);
      if (found) Object.assign(found, item); else db.services.push(Object.assign({ id: uid() }, item));
      editing = null;
    } else if (form.id === 'caseForm') {
      const emp = db.employees.find((x) => x.id === data.empId);
      const svc = db.services.find((x) => x.id === data.serviceId);
      if (locked() || !emp || !svc) return;
      lastCase = data;
      (db.cases[month] = db.cases[month] || []).push({ id: uid(), day: +data.day, empId: emp.id, empName: emp.name, name: svc.name, group: svc.group, qty: +data.qty, price: +data.price, pct: +data.pct });
    } else if (form.id === 'divForm') {
      const rows = E.dividends(db.holders, +data.total);
      if (!rows.length) return alert('Hãy nhập cổ đông và số cổ phần trước.');
      db.dividends.push({ id: uid(), date: data.date, note: data.note, total: +data.total, rows });
    } else if (form.id === 'setForm') {
      const s = db.settings;
      Object.assign(s, { company: data.company, address: data.address, taxCode: data.taxCode, region: +data.region, kpcd: !!data.kpcd, restDays: data.restDays.split(',').map(Number) });
      s.holidays = data.holidays.split(',').map((x) => x.trim()).filter((x) => /^\d\d-\d\d$/.test(x));
      s.degrees = data.degrees.split(';').map((x) => x.trim()).filter(Boolean);
      s.overrides = {};
      for (const k of ['selfDeduction', 'dependentDeduction', 'baseSalary', 'casualThreshold']) if (data[k] !== '') s.overrides[k] = +data[k];
      alert('Đã lưu.');
    }
    save(); render();
  });

  render();
  reloadFiles();
})();
