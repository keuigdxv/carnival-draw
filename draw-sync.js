/* 本地版抽签同步：把本地抽签记录按签号填入比拼图队伍列 */
(function (global) {
  'use strict';

  const FIXED_TEAMS = {
    ev_basketball_men: ['八桂青年','亚洲勇士','朝气队','草飞','横不愣梗','野马队','出汗队','壮马队','草根队','磐石队','川渝暴龙队','广西狼兵','针锋相对','雄峰','BC队','门当户队'],
    ev_tabletennis: ['魔灵灵魂队','旅游团队','打不中队','你说的队','接不住就…','致远队','海底小纵队','呱呱奶娃队','莱狗混分队','南北战队','先抢联队','上海少妇队','搓不转队','左右乒乓','她说的队','什么队'],
    ev_badminton_men: ['崔尧','梁奕邦','黄献洲','黄海优','李云飞','韦维','陈家城','米昭仁','莫慎学','梁昌辉','谭礼政','李廖飞翔','陆泽番','黄智佳','韦宫宏','黄胜胜']
  };

  const FIXED_WINNERS = {
    tabletennis: {
      全部: {
        r16: ['旅游团队','打不中队','接不住就摆烂队','呱呱奶娃队','菜狗混分队','先培联队','搓不转队','什么队'],
        qf: ['打不中队','接不住就摆烂队','菜狗混分队','什么队']
      }
    },
    badminton: {
      男子: {
        r16: ['梁奕邦','黄海优','李云飞','陈家城','莫镇宇','李廖飞翔','黄智雄','韦宣宏'],
        qf: ['黄海优','李云飞','李廖飞翔','黄智雄']
      }
    }
  };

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
        let teams = new Array(slots).fill('');
        evRecords.forEach(r => {
          const no = Number(r.draw_no);
          if (no >= 1 && no <= slots) teams[no - 1] = r.team_name || '';
        });
        const fixedTeams = FIXED_TEAMS[String(ev.id)];
        if (fixedTeams) {
          teams = new Array(slots).fill('');
          fixedTeams.slice(0, slots).forEach((name, i) => { teams[i] = name; });
        }
        const changed = cfg.slots !== slots || !Array.isArray(cfg.teams)
          || cfg.teams.length !== teams.length || teams.some((n, i) => cfg.teams[i] !== n);
        cfg.slots = slots;
        cfg.teams = teams;
        cfg.literal = true;
        const fixedWinners = FIXED_WINNERS[map.sport] && FIXED_WINNERS[map.sport][map.group];
        if (fixedWinners) {
          cfg.winners = Object.assign({}, cfg.winners || {}, {
            r16: fixedWinners.r16.slice(),
            qf: fixedWinners.qf.slice()
          });
        }
        if (changed) applied++;
      });
      return applied > 0;
    } catch (error) {
      return false;
    }
  }

  global.DrawSync = { sync, mapEventName };
})(window);
