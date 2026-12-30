/* Kho ảnh, PDF chứng từ trong IndexedDB của trình duyệt. */
(function (root) {
  'use strict';
  const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif']; // không nhận SVG/HTML vì mở ra chạy được mã
  const MAX = 10 * 1024 * 1024;
  let opened;
  const open = () => (opened = opened || new Promise((ok, fail) => {
    const req = indexedDB.open('luong_phong_kham_files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  }));
  async function run(mode, work) {
    const t = (await open()).transaction('files', mode);
    const req = work(t.objectStore('files'));
    return new Promise((ok, fail) => {
      t.oncomplete = () => ok(req && req.result);
      t.onerror = t.onabort = () => fail(t.error);
    });
  }
  root.Files = {
    TYPES, MAX,
    all: () => run('readonly', (s) => s.getAll()),
    get: (id) => run('readonly', (s) => s.get(id)),
    put: (rec) => run('readwrite', (s) => s.put(rec)),
    remove: (id) => run('readwrite', (s) => s.delete(id)),
    replace: (list) => run('readwrite', (s) => { s.clear(); list.forEach((r) => s.put(r)); }),
  };
})(this);
