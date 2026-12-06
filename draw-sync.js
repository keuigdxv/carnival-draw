/* 本地版抽签同步：把本地抽签记录按签号填入比拼图队伍列 */
(function (global) {
  'use strict';

  function mapEventName(name) {
    const s = String(name || '').replace(/\s+/g, '');
    if (!s) return null;
    if (/篮球/.test(s)) return { sport: 'basketball', group: /女/.test(s) ? '女子' : '男子' };
    if (/匹克球|匹克/.test(s)) return { sport: 'pickleball', group: '全部' };
    if (/乒乓球|乒乓/.test(s)) return { sport: 'tabletennis', group: '全部' };
    if (/羽毛球|羽球/.test(s)) return { sport: 'badminton', group: /女/.test(s) ? '女子' : '男子' };
    return null;
  }

  async function sync() {
    if (typeof Bracket === 'undefined' || !Bracket.config || typeof DrawDB === 'undefined') return false;
    try {
      const events = await DrawDB.listEvents();
      const records = await DrawDB.listRecords();
      let applied = 0;
      events.forEach(ev => {
        if (ev.active === false) return;
        const map = mapEventName(ev.name);
        if (!map) return;
        const groupData = Bracket.config[map.sport];
        const cfg = groupData && (groupData[map.group] || groupData['全部']);
        if (!cfg) return;
        const evRecords = records
          .filter(r => String(r.event_id) === String(ev.id) && Number(r.draw_no) > 0)
          .sort((a, b) => Number(a.draw_no) - Number(b.draw_no));
        if (!evRecords.length) return;
        const capacity = Number(ev.capacity) || 0;
        const maxDrawNo = evRecords.reduce((m, r) => Math.max(m, Number(r.draw_no) || 0), 0);
        const teamCount = Math.max(capacity, maxDrawNo, evRecords.length);
        const slots = Math.pow(2, Math.max(3, Math.ceil(Math.log2(teamCount))));
        const teams = new Array(slots).fill('');
        evRecords.forEach(r => {
          const no = Number(r.draw_no);
          if (no >= 1 && no <= slots) teams[no - 1] = r.team_name || '';
        });
        const changed = cfg.slots !== slots || !Array.isArray(cfg.teams)
          || cfg.teams.length !== teams.length || teams.some((n, i) => cfg.teams[i] !== n);
        cfg.slots = slots;
        cfg.teams = teams;
        cfg.literal = true;
        if (changed) applied++;
      });
      return applied > 0;
    } catch (error) {
      return false;
    }
  }

  global.DrawSync = { sync, mapEventName };
})(window);
