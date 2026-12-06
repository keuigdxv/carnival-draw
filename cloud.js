/* 本地数据层：用 localStorage 替代云数据库，接口与 DrawDB 保持一致 */
(function (global) {
  'use strict';

  const EVENTS_KEY = 'carnival.draw.events.v3';
  const RECORDS_KEY = 'carnival.draw.records.v3';

  /* 预置比赛项目：新设备打开时自动出现，和原云端版本一致 */
  const DEFAULT_EVENTS = [
    { id: 'ev_basketball_men', name: '篮球男子', capacity: 16, active: true },
    { id: 'ev_basketball_women', name: '篮球女子', capacity: 8, active: true },
    { id: 'ev_pickleball', name: '匹克球', capacity: 8, active: true },
    { id: 'ev_tabletennis', name: '乒乓球', capacity: 16, active: true },
    { id: 'ev_badminton_men', name: '羽毛球男子', capacity: 16, active: true },
    { id: 'ev_badminton_women', name: '羽毛球女子', capacity: 16, active: true }
  ];

  /* 预置抽签记录：按之前截图中的队伍顺序还原（签号从上到下 1-16） */
  const PRESET_TEAMS = {
    ev_basketball_men: ['八桂青年','亚洲勇士','朝气队','草飞','横不愣梗','野马队','出汗队','壮马队','草根队','磐石队','川渝暴龙队','广西狼兵','针锋相对','雄峰','BC队','门当户队'],
    ev_tabletennis: ['魔灵灵魂队','旅游团队','打不中队','你说的队','接不住就…','致远队','海底小纵队','呱呱奶娃队','莱狗混分队','南北战队','先抢联队','上海少妇队','搓不转队','左右乒乓','她说的队','什么队'],
    ev_badminton_men: ['崔尧','梁奕邦','黄献洲','黄海优','李云飞','韦维','陈家城','米昭仁','莫慎学','梁昌辉','谭礼政','李廖飞翔','陆泽番','黄智佳','韦宫宏','黄胜胜'],
    ev_badminton_women: ['李心艳','唐菲','何美连','','钟文霜','陈颖','罗佳媛','黄韦珊','吴思炫','','陆柳杉','凌子夕','王冬兰','梁慧贞','邓荷','梁彬'],
    ev_pickleball: ['不知道队','带飞队','第一梯队','咸鱼有梦','运训队','双子星','登峰对','双鱼队']
  };

  const FIXED_TEAMS = {
    ev_tabletennis: PRESET_TEAMS.ev_tabletennis.slice(),
    ev_badminton_men: PRESET_TEAMS.ev_badminton_men.slice()
  };

  function looksLikeTeamName(value) {
    return /队|团|组|班|联|会|战队|小队/.test(String(value || ''));
  }
  function nameMatchesEvent(eventId, value) {
    const name = String(value || '').trim();
    if (!name) return false;
    if (eventId === 'ev_tabletennis') return looksLikeTeamName(name);
    if (eventId === 'ev_badminton_men') return !looksLikeTeamName(name) && name.length <= 8;
    return true;
  }
  function normalizeRecords(rows) {
    if (!Array.isArray(rows)) return [];
    const used = {};
    return rows.map(function (row) {
      const copy = Object.assign({}, row);
      const id = String(copy.event_id || '');
      const fixed = FIXED_TEAMS[id];
      if (!fixed || nameMatchesEvent(id, copy.team_name)) return copy;
      const no = Number(copy.draw_no) || 0;
      let index = no >= 1 && no <= fixed.length ? no - 1 : (used[id] || 0);
      used[id] = index + 1;
      if (index >= fixed.length) index = index % fixed.length;
      copy.team_name = fixed[index];
      return copy;
    });
  }
  function makePresetRecords() {
    const rows = [];
    Object.keys(PRESET_TEAMS).forEach(function (evId) {
      PRESET_TEAMS[evId].forEach(function (team, i) {
        if (!team) return;
        rows.push({ id: 'preset_' + evId + '_' + (i + 1), event_id: evId, draw_no: i + 1, team_name: team, user_id: 'preset', created_at: '' });
      });
    });
    return rows;
  }

  function read(key) {
    try {
      const raw = localStorage.getItem(key);
      const data = JSON.parse(raw || '[]') || [];
      if (key === EVENTS_KEY && (!Array.isArray(data) || data.length === 0)) return DEFAULT_EVENTS.slice();
      if (key === RECORDS_KEY) {
        const rows = normalizeRecords(Array.isArray(data) ? data.slice() : []);
        const presets = normalizeRecords(makePresetRecords());
        /* 某项目一条记录都没有时，自动补上预置队伍（避免旧缓存导致空比拼图） */
        Object.keys(PRESET_TEAMS).forEach(function (evId) {
          const exists = rows.some(function (r) { return String(r.event_id) === String(evId); });
          if (!exists) rows.push.apply(rows, presets.filter(function (r) { return r.event_id === evId; }));
        });
        return rows;
      }
      return Array.isArray(data) ? data : [];
    } catch (e) {
      if (key === EVENTS_KEY) return DEFAULT_EVENTS.slice();
      if (key === RECORDS_KEY) return normalizeRecords(makePresetRecords());
      return [];
    }
  }
  function write(key, value) {
    const payload = key === RECORDS_KEY ? normalizeRecords(value || []) : (value || []);
    localStorage.setItem(key, JSON.stringify(payload));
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
