/* 本地数据层：用 localStorage 替代云数据库，接口与 DrawDB 保持一致 */
(function (global) {
  'use strict';

  const EVENTS_KEY = 'carnival.draw.events.v1';
  const RECORDS_KEY = 'carnival.draw.records.v1';

  /* 预置比赛项目：新设备打开时自动出现，和原云端版本一致 */
  const DEFAULT_EVENTS = [
    { id: 'ev_basketball_men', name: '篮球男子', capacity: 16, active: true },
    { id: 'ev_basketball_women', name: '篮球女子', capacity: 8, active: true },
    { id: 'ev_pickleball', name: '匹克球', capacity: 8, active: true },
    { id: 'ev_tabletennis', name: '乒乓球', capacity: 16, active: true },
    { id: 'ev_badminton_men', name: '羽毛球男子', capacity: 16, active: true },
    { id: 'ev_badminton_women', name: '羽毛球女子', capacity: 16, active: true }
  ];

  function read(key) {
    try {
      const raw = localStorage.getItem(key);
      const data = JSON.parse(raw || '[]') || [];
      if (key === EVENTS_KEY && (!Array.isArray(data) || data.length === 0)) return DEFAULT_EVENTS.slice();
      return Array.isArray(data) ? data : [];
    } catch (e) { return key === EVENTS_KEY ? DEFAULT_EVENTS.slice() : []; }
  }
  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value || []));
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function listEvents() {
    return Promise.resolve(read(EVENTS_KEY).sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh')));
  }
  function upsertEvent(event) {
    const all = read(EVENTS_KEY);
    const payload = {
      id: event.id || ('ev_' + uid()),
      name: event.name,
      capacity: Number(event.capacity),
      active: event.active !== false,
      updated_at: new Date().toISOString()
    };
    const i = all.findIndex(e => String(e.id) === String(payload.id));
    if (i >= 0) all[i] = Object.assign({}, all[i], payload);
    else all.push(payload);
    write(EVENTS_KEY, all);
    return Promise.resolve(payload);
  }
  function deleteEvent(id) {
    write(EVENTS_KEY, read(EVENTS_KEY).filter(e => String(e.id) !== String(id)));
    write(RECORDS_KEY, read(RECORDS_KEY).filter(r => String(r.event_id) !== String(id)));
    return Promise.resolve();
  }
  function listRecords(eventId) {
    let rows = read(RECORDS_KEY);
    if (eventId) rows = rows.filter(r => String(r.event_id) === String(eventId));
    rows.sort((a, b) => Number(a.draw_no) - Number(b.draw_no));
    return Promise.resolve(rows);
  }
  function insertRecord(record) {
    const all = read(RECORDS_KEY);
    const row = Object.assign({ id: uid(), created_at: new Date().toISOString() }, record);
    all.push(row);
    write(RECORDS_KEY, all);
    return Promise.resolve(row);
  }
  function updateRecord(id, patch) {
    const all = read(RECORDS_KEY);
    const i = all.findIndex(r => String(r.id) === String(id));
    if (i >= 0) all[i] = Object.assign({}, all[i], patch);
    write(RECORDS_KEY, all);
    return Promise.resolve(all[i] || patch);
  }
  function deleteRecords(eventId) {
    const all = read(RECORDS_KEY);
    write(RECORDS_KEY, eventId ? all.filter(r => String(r.event_id) !== String(eventId)) : []);
    return Promise.resolve();
  }
  function listUserRecord(userId) {
    return Promise.resolve(read(RECORDS_KEY).filter(r => r.user_id === userId));
  }
  function getApp() {
    return Promise.resolve(null);
  }
  /* 导出/导入，方便管理员把本机的签号汇总后发给大家 */
  function exportAll() {
    return JSON.stringify({ events: read(EVENTS_KEY), records: read(RECORDS_KEY) }, null, 2);
  }
  function importAll(text) {
    const data = JSON.parse(text);
    if (Array.isArray(data.events)) write(EVENTS_KEY, data.events);
    if (Array.isArray(data.records)) write(RECORDS_KEY, data.records);
  }

  global.DrawDB = {
    listEvents, upsertEvent, deleteEvent, listRecords, insertRecord,
    updateRecord, deleteRecords, listUserRecord, getApp,
    exportAll, importAll,
    get env() { return 'local-storage'; }
  };
})(window);
