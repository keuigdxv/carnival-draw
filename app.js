/* 选手端抽签逻辑：项目由管理员配置，号码唯一，结果仅显示本项目 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const SESSION_KEY = 'carnival.draw.session.v3';
  const USER_KEY = 'carnival.draw.user.v3';
  const ADMIN_VIEW_CODE = '20261130';
  const STATUS_GATE_KEY = 'carnival.draw.status.v1';
  const SPORT_MAP = {
    basketball_men: { sport: 'basketball', group: '男子' },
    basketball_women: { sport: 'basketball', group: '女子' },
    pickleball: { sport: 'pickleball', group: '全部' },
    tabletennis: { sport: 'tabletennis', group: '全部' },
    badminton_men: { sport: 'badminton', group: '男子' },
    badminton_women: { sport: 'badminton', group: '女子' }
  };
  let events = [];
  let toastTimer = null;
  let nameTimer = null;
  let statusEvents = [];
  let statusRecords = [];

  function showToast(message) {
    const t = $('toast');
    t.textContent = message;
    t.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-visible'), 2600);
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  function ensureBracket() {
    if (typeof Bracket !== 'undefined') return Promise.resolve(true);
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = '../bracket.js?v=' + Date.now();
      s.onload = () => resolve(typeof Bracket !== 'undefined');
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  function randomInt(max) {
    if (max <= 1) return 0;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const range = 0x100000000;
      const limit = range - (range % max);
      let x;
      do { x = crypto.getRandomValues(new Uint32Array(1))[0]; } while (x >= limit);
      return x % max;
    }
    return Math.floor(Math.random() * max);
  }

  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || '') || null; }
    catch (e) { return null; }
  }
  function writeSession(session) {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  }

  async function getUserId() {
    try {
      const app = await DrawDB.getApp();
      const auth = app.auth && app.auth();
      if (auth) {
        if (auth.currentUser && auth.currentUser.uid) return 'auth:' + auth.currentUser.uid;
        if (auth.signInAnonymously) {
          const res = await auth.signInAnonymously();
          const uid = res && (res.user && res.user.uid || res.uid);
          if (uid) return 'auth:' + uid;
        }
      }
    } catch (e) {}
    let id = localStorage.getItem(USER_KEY);
    if (!id) {
      id = 'u_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(USER_KEY, id);
    }
    return 'local:' + id;
  }

  function sessionFromRecord(rec) {
    return {
      recordId: rec.id,
      eventId: rec.event_id,
      teamName: rec.team_name,
      drawNo: Number(rec.draw_no),
      userId: rec.user_id || ''
    };
  }

  function groupCountFor(capacity) {
    const n = Number(capacity);
    if (n >= 32) return 8;
    if (n >= 16) return 4;
    return Math.max(1, Math.floor(n / 4));
  }

  async function loadEvents() {
    const all = await DrawDB.listEvents();
    events = all.filter(e => e.active !== false && Number(e.capacity) > 0);
    if (!events.length) {
      $('loadStatus').textContent = '管理员尚未设置比赛项目，请稍后再试';
      $('openDraw').disabled = true;
      return false;
    }
    $('loadStatus').textContent = `共 ${events.length} 个比赛项目可抽签`;
    $('openDraw').disabled = false;
    return true;
  }

  function openModal() {
    $('eventSelect').innerHTML = events.map(e => `
      <option value="${escapeHTML(e.id)}">${escapeHTML(e.name)}（${Number(e.capacity)} 人）</option>`).join('');
    $('teamName').value = '';
    $('formError').textContent = '';
    $('teamStatus').textContent = '';
    $('teamStatus').classList.remove('dup');
    $('submitDraw').disabled = true;
    updateRemaining();
    $('drawModal').hidden = false;
    setTimeout(() => $('teamName').focus(), 50);
  }

  function closeModal() {
    $('drawModal').hidden = true;
  }

  function selectedEvent() {
    return events.find(e => e.id === $('eventSelect').value) || null;
  }

  async function updateRemaining() {
    const ev = selectedEvent();
    if (!ev) { $('remaining').textContent = ''; return; }
    try {
      const records = await DrawDB.listRecords(ev.id);
      const left = Math.max(0, Number(ev.capacity) - records.length);
      $('remaining').textContent = left
        ? `本项目剩余 ${left} 个号码`
        : '本项目号码已全部抽完';
    } catch (e) {
      $('remaining').textContent = '暂时无法读取剩余号码，请稍后重试';
    }
  }

  async function checkTeamName() {
    const ev = selectedEvent();
    const name = $('teamName').value.trim();
    const status = $('teamStatus');
    const btn = $('submitDraw');
    if (!ev || !name) {
      status.textContent = '';
      status.classList.remove('dup');
      btn.disabled = !name;
      return;
    }
    try {
      const records = await DrawDB.listRecords(ev.id);
      const duplicated = records.some(r => r.team_name === name);
      status.textContent = duplicated ? '已抽签，请更换队名' : '队名可用';
      status.classList.toggle('dup', duplicated);
      btn.disabled = duplicated;
    } catch (e) {
      status.textContent = '';
      btn.disabled = false;
    }
  }

  async function submitDraw() {
    const ev = selectedEvent();
    const teamName = $('teamName').value.trim();
    const error = $('formError');
    if (!ev) { error.textContent = '请选择比赛项目'; return; }
    if (!teamName) { error.textContent = '请填写队伍名称'; return; }
    error.textContent = '';

    const btn = $('submitDraw');
    btn.disabled = true;
    btn.textContent = '抽签中…';

    try {
      const userId = await getUserId();
      const mine = await DrawDB.listUserRecord(userId);
      if (mine.length) {
        const existing = sessionFromRecord(mine[0]);
        writeSession(existing);
        closeModal();
        await renderResult(existing);
        showToast('该账号已完成抽签，已打开原结果');
        return;
      }

      let session = null;
      for (let attempt = 0; attempt < 8 && !session; attempt++) {
        const records = await DrawDB.listRecords(ev.id);
        if (records.some(r => r.team_name === teamName)) {
          error.textContent = '已抽签，不能再抽';
          return;
        }
        const used = new Set(records.map(r => Number(r.draw_no)));
        const capacity = Number(ev.capacity);
        const available = [];
        for (let n = 1; n <= capacity; n++) if (!used.has(n)) available.push(n);
        if (!available.length) {
          error.textContent = '本项目号码已全部抽完';
          return;
        }
        const drawNo = available[randomInt(available.length)];
        try {
          const inserted = await DrawDB.insertRecord({ event_id: ev.id, team_name: teamName, draw_no: drawNo, user_id: userId });
          session = sessionFromRecord(inserted || { event_id: ev.id, team_name: teamName, draw_no: drawNo, user_id: userId });
        } catch (e) {
          if (attempt === 7) throw e;
        }
      }
      if (!session) throw new Error('抽签失败，请重试');

      writeSession(session);
      closeModal();
      await renderResult(session);
      showToast('抽签完成，号码已锁定');
    } catch (e) {
      error.textContent = '抽签失败：' + (e.message || '请稍后重试');
    } finally {
      btn.disabled = false;
      btn.textContent = '确认抽签';
    }
  }

  async function renderResult(session) {
    const ev = events.find(e => e.id === session.eventId);
    if (!ev) { writeSession(null); showDrawPanel(); return; }
    const records = (await DrawDB.listRecords(ev.id))
      .slice()
      .sort((a, b) => Number(a.draw_no) - Number(b.draw_no));
    const own = (session.recordId && records.find(r => String(r.id) === String(session.recordId)))
      || (session.userId && records.find(r => r.user_id === session.userId))
      || records.find(r => r.team_name === session.teamName);
    if (!own) { writeSession(null); showDrawPanel(); showToast('抽签记录已清除，请重新抽签'); return; }
    writeSession(sessionFromRecord(own));

    const drawNo = Number(own.draw_no);
    const capacity = Number(ev.capacity);
    const groupCount = groupCountFor(capacity);
    const groupIndex = Math.floor((drawNo - 1) / 4);
    const groupLetter = String.fromCharCode(65 + groupIndex);
    const start = groupIndex * 4 + 1;

    $('myNumber').textContent = String(drawNo).padStart(2, '0');
    $('myTeam').textContent = own.team_name;
    $('myEvent').textContent = ev.name;
    $('myGroup').textContent = groupLetter + ' 组';
    $('myProgress').textContent = `${records.length} / ${capacity}`;
    $('groupSeal').textContent = groupLetter + ' 组';

    $('opponentList').innerHTML = [0, 1, 2, 3].map(i => {
      const no = start + i;
      const rec = records.find(r => Number(r.draw_no) === no);
      const name = rec ? rec.team_name : '待抽签';
      const self = no === drawNo;
      return `<div class="opponent${self ? ' self' : ''}">
        <span class="no">${no}</span>
        <span class="name">${escapeHTML(name)}</span>
        ${self ? '<span class="tag">我</span>' : ''}
      </div>`;
    }).join('');

    $('drawnSeal').textContent = `${records.length} / ${capacity}`;
    $('drawnList').innerHTML = records.map(r => {
      const self = Number(r.draw_no) === drawNo;
      return `<div class="opponent${self ? ' self' : ''}">
        <span class="no">${String(Number(r.draw_no)).padStart(2, '0')}</span>
        <span class="name">${escapeHTML(r.team_name)}</span>
        ${self ? '<span class="tag">我</span>' : ''}
      </div>`;
    }).join('') || '<p class="rule">暂无已抽签队伍</p>';

    await renderBracketInto(ev, records, $('bracketBox'), $('bracketMeta'));
    $('drawPanel').hidden = true;
    $('resultPanel').hidden = false;
    window.scrollTo(0, 0);
  }

  async function renderBracketInto(ev, records, box, metaEl) {
    const capacity = Number(ev.capacity);
    const ok = await ensureBracket();
    if (!ok) {
      box.innerHTML = '<p class="result-tip">比拼图组件加载失败，请刷新页面重试</p>';
      return;
    }

    const byId = SPORT_MAP[ev.id];
    const byName = (typeof DrawSync !== 'undefined' && DrawSync.mapEventName)
      ? DrawSync.mapEventName(ev.name) : null;
    const map = byName || byId;
    if (map) {
      /* 与赛程页同步：把抽签队伍写入同一份 BRACKET_DATA，再渲染同一张比拼图 */
      if (typeof DrawSync !== 'undefined' && DrawSync.sync) {
        try { await DrawSync.sync(); } catch (error) { console.warn(error); }
      }
      const html = Bracket.render({ id: map.sport, groups: [map.group] }, map.group);
      if (html) {
        box.innerHTML = html;
        metaEl.textContent = `${ev.name} · 与赛程页比拼图同步`;
        Bracket.center(box);
        return;
      }
    }

    const slots = Math.pow(2, Math.max(3, Math.ceil(Math.log2(capacity))));
    const labels = new Array(slots).fill('');
    records.forEach(r => {
      const no = Number(r.draw_no);
      if (no >= 1 && no <= slots) labels[no - 1] = r.team_name;
    });
    const emptyRounds = { r16: [], qf: [], sf: [], final: [], third: [] };
    Bracket.config.liveDraw = {
      '全部': {
        slots,
        note: `${ev.name} · ${capacity} 支队伍 · 每组前 2 出线`,
        teams: labels,
        literal: true,
        winners: Object.assign({}, emptyRounds),
        scores: Object.assign({}, emptyRounds)
      }
    };
    box.innerHTML = Bracket.render({ id: 'liveDraw', groups: ['全部'] }, '全部');
    metaEl.textContent = `${ev.name} · 比拼图`;
    Bracket.center(box);
  }

  async function openStatusModal() {
    $('statusModal').hidden = false;
    $('statusError').textContent = '';
    if (sessionStorage.getItem(STATUS_GATE_KEY) === '1') {
      await showStatusPanel();
      return;
    }
    $('statusGate').hidden = false;
    $('statusPanel').hidden = true;
    setTimeout(() => $('statusCode').focus(), 50);
  }

  function closeStatusModal() {
    $('statusModal').hidden = true;
  }

  async function unlockStatus() {
    if ($('statusCode').value.trim() !== ADMIN_VIEW_CODE) {
      $('statusError').textContent = '管理口令不正确';
      return;
    }
    sessionStorage.setItem(STATUS_GATE_KEY, '1');
    await showStatusPanel();
  }

  async function showStatusPanel() {
    $('statusGate').hidden = true;
    $('statusPanel').hidden = false;
    await renderStatus();
  }

  async function renderStatus() {
    statusEvents = await DrawDB.listEvents();
    statusRecords = await DrawDB.listRecords();
    $('statusList').innerHTML = statusEvents.map(ev => {
      const total = Number(ev.capacity);
      const rows = statusRecords.filter(r => r.event_id === ev.id)
        .sort((a, b) => Number(a.draw_no) - Number(b.draw_no));
      const pct = Math.min(100, Math.round(rows.length / total * 100));
      const names = rows.length
        ? rows.map(r => `${String(Number(r.draw_no)).padStart(2, '0')} ${escapeHTML(r.team_name)}`).join('、')
        : '暂无队伍抽签';
      return `<div class="status-item">
        <div class="status-top"><b>${escapeHTML(ev.name)}</b><span>${rows.length} / ${total}</span></div>
        <div class="status-bar"><i style="width:${pct}%"></i></div>
        <p class="status-names">${names}</p>
      </div>`;
    }).join('') || '<p class="rule">暂无比赛项目</p>';

    $('statusEvent').innerHTML = statusEvents.map(ev =>
      `<option value="${escapeHTML(ev.id)}">${escapeHTML(ev.name)}</option>`).join('');
    await renderStatusDetail();
  }

  async function renderStatusDetail() {
    const ev = statusEvents.find(e => e.id === $('statusEvent').value);
    if (!ev) {
      $('statusTeams').innerHTML = '<p class="rule">暂无项目</p>';
      $('statusBracket').innerHTML = '';
      return;
    }
    const rows = statusRecords.filter(r => r.event_id === ev.id)
      .sort((a, b) => Number(a.draw_no) - Number(b.draw_no));
    $('statusTeams').innerHTML = rows.map(r => `
      <div class="opponent">
        <span class="no">${String(Number(r.draw_no)).padStart(2, '0')}</span>
        <span class="name">${escapeHTML(r.team_name)}</span>
      </div>`).join('') || '<p class="rule">暂无队伍抽签</p>';
    await renderBracketInto(ev, rows, $('statusBracket'), $('statusBracketMeta'));
  }

  function showDrawPanel() {
    $('resultPanel').hidden = true;
    $('drawPanel').hidden = false;
    window.scrollTo(0, 0);
  }

  let publicEvents = [];
  let publicRecords = [];
  async function openPublicBracket() {
    $('bracketModal').hidden = false;
    try {
      publicEvents = await DrawDB.listEvents();
      publicRecords = await DrawDB.listRecords();
      $('bracketEvent').innerHTML = publicEvents.map(ev =>
        `<option value="${escapeHTML(ev.id)}">${escapeHTML(ev.name)}</option>`).join('')
        || '<option value="">暂无项目</option>';
      await renderPublicBracket();
    } catch (error) {
      $('publicBracket').innerHTML = '<p class="rule">加载失败：' + escapeHTML(error && error.message || error) + '</p>';
    }
  }
  function closePublicBracket() { $('bracketModal').hidden = true; }
  async function renderPublicBracket() {
    const ev = publicEvents.find(e => e.id === $('bracketEvent').value);
    if (!ev) {
      $('publicBracket').innerHTML = '<p class="rule">暂无项目</p>';
      return;
    }
    const rows = publicRecords.filter(r => r.event_id === ev.id)
      .sort((a, b) => Number(a.draw_no) - Number(b.draw_no));
    await renderBracketInto(ev, rows, $('publicBracket'), $('publicBracketMeta'));
  }

  function bind() {
    $('openDraw').addEventListener('click', openModal);
    $('closeModal').addEventListener('click', closeModal);
    $('eventSelect').addEventListener('change', () => { updateRemaining(); checkTeamName(); });
    $('submitDraw').addEventListener('click', submitDraw);
    $('teamName').addEventListener('input', () => {
      clearTimeout(nameTimer);
      nameTimer = setTimeout(checkTeamName, 150);
    });
    $('teamName').addEventListener('keydown', e => { if (e.key === 'Enter') submitDraw(); });
    $('refreshResult').addEventListener('click', () => window.location.reload());
    $('drawModal').addEventListener('click', e => {
      if (e.target === $('drawModal')) closeModal();
    });
    $('openBracket').addEventListener('click', openPublicBracket);
    $('closeBracket').addEventListener('click', closePublicBracket);
    $('bracketEvent').addEventListener('change', renderPublicBracket);
    $('bracketModal').addEventListener('click', e => {
      if (e.target === $('bracketModal')) closePublicBracket();
    });
    $('openStatus').addEventListener('click', openStatusModal);
    $('closeStatus').addEventListener('click', closeStatusModal);
    $('unlockStatus').addEventListener('click', unlockStatus);
    $('statusCode').addEventListener('keydown', e => { if (e.key === 'Enter') unlockStatus(); });
    $('refreshStatus').addEventListener('click', async () => {
      await renderStatus();
      showToast('抽签情况已刷新');
    });
    $('statusEvent').addEventListener('change', renderStatusDetail);
    $('statusModal').addEventListener('click', e => {
      if (e.target === $('statusModal')) closeStatusModal();
    });
  }

  (async () => {
    bind();
    const ok = await loadEvents();
    if (!ok) return;
    const userId = await getUserId();
    const mine = await DrawDB.listUserRecord(userId);
    if (mine.length) {
      const existing = sessionFromRecord(mine[0]);
      writeSession(existing);
      await renderResult(existing);
      return;
    }
    const session = readSession();
    if (session) await renderResult(session);
  })();
})();
