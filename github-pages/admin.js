/* 抽签管理后台：项目设置、清除试抽签记录 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const ADMIN_CODE = '20261130';
  const GATE_KEY = 'carnival.draw.admin.v1';
  let events = [];
  let records = [];
  let toastTimer = null;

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

  function validCapacity(n) {
    const text = String(n).trim();
    return text !== '' && Number.isFinite(Number(text));
  }

  async function loadAll() {
    events = await DrawDB.listEvents();
    records = await DrawDB.listRecords();
    renderEvents();
    renderTeamEditor();
    renderProgress();
  }

  function renderEvents() {
    $('eventRows').innerHTML = events.map(ev => `
      <div class="event-row" data-id="${escapeHTML(ev.id)}">
        <input class="form-control ev-name" value="${escapeHTML(ev.name)}" maxlength="30">
        <input class="form-control cap ev-cap" type="text" inputmode="decimal" value="${escapeHTML(String(ev.capacity ?? ''))}">
        <label class="ev-active-wrap"><input class="ev-active" type="checkbox" ${ev.active !== false ? 'checked' : ''}> 启用</label>
        <button class="btn ghost ev-save" type="button">保存</button>
        <button class="btn ghost ev-del" type="button">删除</button>
      </div>`).join('') || '<p class="rule">暂无项目，请在下方添加。</p>';

    const options = events.map(ev => `<option value="${escapeHTML(ev.id)}">${escapeHTML(ev.name)}</option>`).join('');
    $('clearEvent').innerHTML = options || '<option value="">暂无项目</option>';
  }

  function renderProgress() {
    $('progressList').innerHTML = events.map(ev => {
      const done = records.filter(r => r.event_id === ev.id).length;
      const total = Number(ev.capacity);
      const pct = Math.min(100, Math.round(done / total * 100));
      return `<div class="progress-item">
        <div class="progress-top"><b>${escapeHTML(ev.name)}</b><span>${done} / ${total}</span></div>
        <div class="progress-bar"><i style="width:${pct}%"></i></div>
      </div>`;
    }).join('') || '<p class="rule">暂无项目。</p>';
  }

  function drawNoText(value) {
    const n = Number(value);
    return Number.isFinite(n) ? String(n).padStart(2, '0') : String(value ?? '');
  }

  function renderTeamEditor() {
    const select = $('renameEvent');
    if (!select) return;
    const selected = select.value;
    select.innerHTML = events.map(ev => `<option value="${escapeHTML(ev.id)}">${escapeHTML(ev.name)}</option>`).join('')
      || '<option value="">暂无项目</option>';
    if (selected && events.some(ev => ev.id === selected)) select.value = selected;
    renderTeamRows();
  }

  function renderTeamRows() {
    const box = $('teamRows');
    const select = $('renameEvent');
    if (!box || !select) return;
    const eventId = select.value;
    const list = records
      .filter(r => r.event_id === eventId)
      .slice()
      .sort((a, b) => Number(a.draw_no) - Number(b.draw_no));

    box.innerHTML = list.map(r => `
      <div class="event-row team-row" data-id="${escapeHTML(r.id)}">
        <input class="form-control cap" value="${escapeHTML(drawNoText(r.draw_no))}" disabled>
        <input class="form-control team-name" value="${escapeHTML(r.team_name)}" placeholder="队伍名字">
        <button class="btn ghost team-save" type="button">保存名字</button>
      </div>`).join('') || '<p class="rule">该项目暂无抽签队伍。</p>';
  }

  async function saveTeamRow(row) {
    const id = row.dataset.id;
    const rec = records.find(r => String(r.id) === String(id));
    if (!rec) { showToast('未找到抽签记录，请刷新后重试'); return; }

    const name = row.querySelector('.team-name').value.trim();
    if (!name) { showToast('队伍名字不能为空'); return; }
    const duplicated = records.some(r =>
      r.event_id === rec.event_id
      && String(r.id) !== String(rec.id)
      && r.team_name === name
    );
    if (duplicated) { showToast('该项目中已有同名队伍'); return; }

    await DrawDB.updateRecord(rec.id, { team_name: name });
    await loadAll();
    showToast('队伍名字已保存');
  }

  async function addEvent() {
    const name = $('newName').value.trim();
    const capacity = $('newCapacity').value;
    const error = $('adminError');
    if (!name) { error.textContent = '请填写项目名称'; return; }
    if (!validCapacity(capacity)) { error.textContent = '请填写有效数字'; return; }
    error.textContent = '';
    await DrawDB.upsertEvent({
      id: 'ev_' + Date.now().toString(36),
      name,
      capacity: Number(capacity),
      active: true
    });
    $('newName').value = '';
    await loadAll();
    showToast('项目已添加');
  }

  async function saveRow(row) {
    const id = row.dataset.id;
    const name = row.querySelector('.ev-name').value.trim();
    const capacity = row.querySelector('.ev-cap').value;
    const active = row.querySelector('.ev-active').checked;
    if (!name) { showToast('项目名称不能为空'); return; }
    if (!validCapacity(capacity)) { showToast('请填写有效数字'); return; }
    await DrawDB.upsertEvent({ id, name, capacity: Number(capacity), active });
    await loadAll();
    showToast('项目已保存');
  }

  async function deleteRow(row) {
    const ev = events.find(e => e.id === row.dataset.id);
    if (!ev || !confirm(`确定删除「${ev.name}」及其全部抽签记录吗？`)) return;
    await DrawDB.deleteEvent(ev.id);
    await loadAll();
    showToast('项目已删除');
  }

  async function clearOne() {
    const id = $('clearEvent').value;
    const ev = events.find(e => e.id === id);
    if (!ev || !confirm(`确定清除「${ev.name}」的全部抽签记录吗？此操作用于试抽签。`)) return;
    await DrawDB.deleteRecords(id);
    await loadAll();
    showToast('该项目抽签记录已清除');
  }

  async function clearAll() {
    if (!confirm('确定清除全部项目的抽签记录吗？此操作用于试抽签。')) return;
    await DrawDB.deleteRecords();
    await loadAll();
    showToast('全部抽签记录已清除');
  }

  function unlock() {
    if ($('adminCode').value.trim() !== ADMIN_CODE) {
      $('gateError').textContent = '管理口令不正确';
      return;
    }
    sessionStorage.setItem(GATE_KEY, '1');
    showPanel();
  }

  async function showPanel() {
    $('gate').hidden = true;
    $('adminPanel').hidden = false;
    await loadAll();
  }

  function bind() {
    $('unlock').addEventListener('click', unlock);
    $('adminCode').addEventListener('keydown', e => { if (e.key === 'Enter') unlock(); });
    $('reload').addEventListener('click', async () => { await loadAll(); showToast('已刷新'); });
    $('addEvent').addEventListener('click', addEvent);
    $('clearOne').addEventListener('click', clearOne);
    $('clearAll').addEventListener('click', clearAll);

    $('eventRows').addEventListener('click', async e => {
      const row = e.target.closest('.event-row');
      if (!row) return;
      if (e.target.classList.contains('ev-save')) await saveRow(row);
      if (e.target.classList.contains('ev-del')) await deleteRow(row);
    });

    if ($('renameEvent')) $('renameEvent').addEventListener('change', renderTeamRows);
    if ($('teamRows')) $('teamRows').addEventListener('click', async e => {
      const row = e.target.closest('.event-row');
      if (!row) return;
      if (e.target.classList.contains('team-save')) await saveTeamRow(row);
    });
  }

  bind();
  if (sessionStorage.getItem(GATE_KEY) === '1') showPanel();
})();
