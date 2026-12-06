/* ================================================================
   比拼图数据 —— 每个赛项、每个组别单独填写
   ================================================================

   赛制说明：
   - 16 支队伍/选手：4 个小组 × 4 队，小组前 2 出线 → 8 强淘汰赛。
   - 篮球联赛：8 支队伍直接进入 8 强淘汰赛。
   - 淘汰赛：8进4（qf）→ 半决赛（sf）→ 决赛（final）。
   - 半决赛负方进入季军赛（third），胜方进入决赛。

   书写规则：
   1. slots：淘汰赛席位数量，统一写 8。
   2. note：小组赛出线说明，会显示在比拼图上方。
   3. teams：淘汰赛首轮队伍，按从左到右顺序写；留空写 ''。
   4. winners：每轮获胜队伍，可填队名（推荐）或 0 / 1。
      third 单独填季军赛获胜者。
   5. scores：每轮比分，顺序和 winners 一致。
   6. 只有 final 填了获胜队伍，冠军框才显示皇冠。
   ================================================================ */
const BRACKET_DATA = {
  basketball: {
    男子: {
      slots: 16,
      note: '篮球联赛 · 16 支队伍直接进入 8 强',
      teams: ['八桂青年','亚洲勇士','朝气队','草飞','横不愣梗','野马队','出汗队','壮马队','草根队','磐石队','川渝暴龙队','广西狼兵','针锋相对','雄峰','BC队','门当户队'],
      winners: { r16: ['八桂青年','草飞','','','磐石队',''], qf: [], sf: [], final: [], third: [] },
      scores: { r16: [], qf: [], sf: [], final: [], third: [] }
    },
    女子: {
      slots: 3,
      note: '篮球联赛 · 3 支队伍打循环赛',
      teams: [],
      winners: { qf: [], sf: [], final: [], third: [] },
      scores: { qf: [], sf: [], final: [], third: [] }
    }
  },

  pickleball: {
    全部: {
      slots: 8,
      note: '匹克球 · 8 支队伍直接进入 8 强淘汰赛',
      teams: [],
      winners: { qf: [], sf: [], final: [], third: [] },
      scores: { qf: [], sf: [], final: [], third: [] }
    }
  },

  tabletennis: {
    全部: {
      slots: 16,
      note: '16 支队伍 · 4 组 × 4 队 · 每组前 2 出线 → 8 强',
      teams: ['魔灵灵魂队','旅游团队','打不中队','你说的队','接不住就…','致远队','海底小纵队','呱呱奶娃队','莱狗混分队','南北战队','先抢联队','上海少妇队','搓不转队','左右乒乓','她说的队','什么队'],
      winners: { r16:['旅游团队','打不中队','接不住就摆烂队','呱呱奶娃队','菜狗混分队','先培联队','搓不转队','什么队',],qf: ['打不中队','接不住就摆烂队','菜狗混分队','什么队',], sf: [], final: [], third: [] },
      scores: { qf: [], sf: [], final: [], third: [] }
    }
  },

  badminton: {
    男子: {
      slots: 16,
      note: '16 名选手 · 4 组 × 4 人 · 每组前 2 出线 → 8 强',
      teams: ['崔尧','梁奕邦','黄献洲','黄海优','李云飞','韦维','陈家城','米昭仁','莫慎学','梁昌辉','谭礼政','李廖飞翔','陆泽番','黄智佳','韦宫宏','黄胜胜'],
      winners: { r16:['梁奕邦','黄海优','李云飞','陈家城','莫镇宇','李廖飞翔','黄智雄','韦宣宏',],qf: ['黄海优','李云飞','李廖飞翔','黄智雄',], sf: [], final: [], third: [] },
      scores: { qf: [], sf: [], final: [], third: [] }
    },
    女子: {
      slots: 16,
      note: '16 支队伍 · 4 组 × 4 队 · 每组前 2 出线 → 8 强',
      teams: [],
      winners: { r16:['李心艳','何美莲','陈颖','黄韦珊','吴思炫','陆柳杉','王冬兰','邓荷',],qf: ['李心艳','黄韦珊','陆柳杉','邓荷',], sf: ['李心艳','邓荷',], final: [], third: [] },
      scores: { qf: [], sf: [], final: [], third: [] }
    }
  }
};

const Bracket = (() => {
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  function dataFor(sport, group) {
    const sportData = BRACKET_DATA[sport && sport.id] || {};
    if (group && sportData[group]) return sportData[group];
    if (sportData['全部']) return sportData['全部'];
    return {};
  }

  function slotsFor(data, teams) {
    const raw = Number(data.slots) || teams.length || 2;
    return Math.pow(2, Math.max(1, Math.ceil(Math.log2(raw))));
  }

  function roundNames(slots) {
    const names = [];
    let n = slots;
    while (n > 1) {
      if (n === 16) names.push('r16');
      else if (n === 8) names.push('qf');
      else if (n === 4) names.push('sf');
      else if (n === 2) names.push('final');
      else names.push('r' + n);
      n = n / 2;
    }
    return names;
  }

  function pick(list, index) {
    return list && Object.prototype.hasOwnProperty.call(list, index) ? list[index] : '';
  }

  function choosePair(a, b, chosen, literal) {
    if (chosen === '' || chosen == null) {
      if (literal) {
        const empty = { name: '', score: '' };
        return { winner: empty, loser: empty };
      }
      if (!a.name && b.name) return { winner: b, loser: a };
      if (a.name && !b.name) return { winner: a, loser: b };
      const empty = { name: '', score: '' };
      return { winner: empty, loser: empty };
    }
    if (typeof chosen === 'number') {
      if (chosen === 0) return { winner: a, loser: b.name ? b : { name: '', score: '' } };
      return b.name ? { winner: b, loser: a } : { winner: a, loser: { name: '', score: '' } };
    }
    const winner = [a, b].find(node => node.name === chosen) || { name: String(chosen), score: '' };
    const loser = winner === a ? b : (winner === b ? a : { name: '', score: '' });
    return { winner, loser };
  }

  function buildRounds(sport, group) {
    const data = dataFor(sport, group);
    const teams = Array.isArray(data.teams) ? data.teams.slice() : [];
    const slots = slotsFor(data, teams);
    const padded = teams.slice(0, slots);
    while (padded.length < slots) padded.push('');

    let current = padded.map(name => ({ name, score: '' }));
    const rounds = roundNames(slots);
    const list = [current.slice()];

    rounds.forEach(round => {
      const winnerList = (data.winners && data.winners[round]) || [];
      const scoreList = (data.scores && data.scores[round]) || [];
      const next = [];
      for (let i = 0; i < current.length; i += 2) {
        const a = current[i];
        const b = current[i + 1] || { name: '', score: '' };
        const chosen = pick(winnerList, i / 2);
        const result = choosePair(a, b, chosen, data.literal === true);
        next.push({
          name: result.winner.name,
          score: pick(scoreList, i / 2),
          loser: result.loser,
          explicitWinner: chosen !== '' && chosen != null && !!result.winner.name
        });
      }
      current = next;
      list.push(current.slice());
    });
    return list;
  }

  function render(sport, group) {
    if (!sport) return '';
    const data = dataFor(sport, group);
    const rounds = buildRounds(sport, group);
    const leafCount = rounds[0].length || 1;
    const wide = typeof window === 'undefined' || window.innerWidth > 700;
    const colW = wide ? 76 : 56;
    const champW = wide ? 88 : 66;
    const boxH = wide ? 20 : 26;
    const champH = wide ? 24 : 32;
    const gap = wide ? 30 : 22;
    const rowH = wide ? 24 : 32;
    const headH = wide ? 24 : 28;
    const boardW = rounds.length * colW + (rounds.length - 1) * gap + 12;
    const boardH = headH + leafCount * rowH;
    const finalNode = rounds[rounds.length - 1] && rounds[rounds.length - 1][0];
    const finalHasWinner = !!(finalNode && finalNode.explicitWinner && finalNode.name);
    const finalW = finalHasWinner ? champW : colW;
    const finalH = finalHasWinner ? champH : boxH;
    const xs = rounds.map((_, r) => r === rounds.length - 1
      ? r * (colW + gap) + (colW - finalW) / 2
      : r * (colW + gap));
    const widths = rounds.map((_, r) => r === rounds.length - 1 ? finalW : colW);
    const heights = rounds.map((_, r) => r === rounds.length - 1 ? finalH : boxH);
    const lines = [];
    const boxes = [];
    const stageKeys = roundNames(slotsFor(data, Array.isArray(data.teams) ? data.teams : []));
    const stageLabels = { r16: '16进8', qf: '8进4', sf: '半决赛', final: '决赛' };
    const headers = stageKeys.map((key, r) => `
      <span class="bracket-round-label" style="left:${xs[r]}px;width:${widths[r]}px;height:${headH}px">${stageLabels[key] || ''}</span>`);

    rounds.forEach((round, r) => {
      const span = Math.pow(2, r);
      round.forEach((node, i) => {
        const y = headH + (i + 0.5) * span * rowH;
        const isChamp = r === rounds.length - 1;
        const hasFinalWinner = isChamp && !!node.explicitWinner && !!node.name;
        const name = node.name ? esc(node.name) : '';
        const score = node.score ? esc(node.score) : '';
        boxes.push(`
          <div class="bracket-box${hasFinalWinner ? ' champion' : ''}" style="left:${xs[r]}px;top:${y - heights[r] / 2}px;width:${widths[r]}px;height:${heights[r]}px">
            ${hasFinalWinner ? '<span class="champion-crown" aria-hidden="true"></span>' : ''}
            ${name ? `<span class="bracket-name">${name}</span>` : ''}
            ${score ? `<span class="bracket-score">${score}</span>` : ''}
          </div>`);
      });

      if (r === rounds.length - 1) return;
      for (let i = 0; i < round.length; i += 2) {
        const yA = headH + (i + 0.5) * span * rowH;
        const yB = headH + (i + 1.5) * span * rowH;
        const yNext = headH + (i / 2 + 0.5) * (span * 2) * rowH;
        const xRight = xs[r] + widths[r];
        const midX = xRight + gap / 2;
        const xNext = xs[r + 1];
        lines.push(`<i class="bracket-line" style="left:${xRight}px;top:${yA}px;width:${gap / 2}px"></i>`);
        lines.push(`<i class="bracket-line" style="left:${xRight}px;top:${yB}px;width:${gap / 2}px"></i>`);
        lines.push(`<i class="bracket-line bracket-line-v" style="left:${midX}px;top:${yA}px;height:${yB - yA}px"></i>`);
        lines.push(`<i class="bracket-line" style="left:${midX}px;top:${yNext}px;width:${xNext - midX}px"></i>`);
      }
    });

    const finalists = rounds[rounds.length - 2] || [];
    const thirdA = finalists[0] && finalists[0].loser ? finalists[0].loser : { name: '' };
    const thirdB = finalists[1] && finalists[1].loser ? finalists[1].loser : { name: '' };
    const thirdChosen = pick(data.winners && data.winners.third, 0);
    const thirdResult = choosePair(thirdA, thirdB, thirdChosen, data.literal === true);
    const thirdScore = pick(data.scores && data.scores.third, 0);

    return `
      ${data.note ? `<p class="bracket-stage-note">${esc(data.note)}</p>` : ''}
      <div class="bracket-wrap">
        <div class="bracket-board" style="width:${boardW}px;height:${boardH}px">
          ${headers.join('')}
          ${lines.join('')}
          ${boxes.join('')}
        </div>
      </div>
      <div class="bracket-third">
        <span class="third-label">季军赛</span>
        <span class="third-team">${esc(thirdA.name || '半决赛负方')}</span>
        <span class="third-vs">VS</span>
        <span class="third-team">${esc(thirdB.name || '半决赛负方')}</span>
        <span class="third-arrow">→</span>
        <span class="third-winner">${esc(thirdResult.winner.name || '季军待定')}</span>
        ${thirdScore ? `<span class="third-score">${esc(thirdScore)}</span>` : ''}
      </div>
      <p class="bracket-tip">左右滑动查看完整比拼图</p>`;
  }

  function groupsFor(sport) {
    if (sport && sport.groups && sport.groups.length) return sport.groups.slice();
    return ['全部'];
  }

  function renderAll(sport) {
    if (!sport) return '';
    return groupsFor(sport).map(group => {
      const label = group && group !== '全部' ? `${group}组` : '全部';
      return `
      <div class="bracket-group">
        <h4 class="bracket-group-title">${esc(label)}</h4>
        ${render(sport, group)}
      </div>`;
    }).join('');
  }

  function center(root) {
    if (!root) return;
    root.querySelectorAll('.bracket-wrap').forEach(wrap => {
      wrap.scrollLeft = 0;
    });
  }

  function renderLive(sport, group, records, capacity) {
    const base = dataFor(sport, group);
    if (!base || !base.slots) return '';
    const cfg = JSON.parse(JSON.stringify(base));
    const list = Array.isArray(records) ? records : [];
    const maxDrawNo = list.reduce((m, r) => Math.max(m, Number(r && r.draw_no) || 0), 0);
    const teamCount = Math.max(Number(capacity) || 0, maxDrawNo, list.length);
    const slots = teamCount > 0
      ? Math.pow(2, Math.max(3, Math.ceil(Math.log2(teamCount))))
      : Math.pow(2, Math.max(1, Math.ceil(Math.log2(Number(cfg.slots) || 8))));
    cfg.slots = slots;
    const teamsBySlot = new Array(slots).fill('');
    list.forEach(r => {
      const no = Number(r && r.draw_no);
      if (no >= 1 && no <= slots) teamsBySlot[no - 1] = r.team_name || '';
    });
    cfg.teams = teamsBySlot;
    cfg.literal = true;
    cfg.winners = { r16: [], qf: [], sf: [], final: [], third: [] };
    cfg.scores = { r16: [], qf: [], sf: [], final: [], third: [] };
    const key = '__live_' + String(sport.id).replace(/[^a-z0-9_]/gi, '_')
      + '_' + String(group || 'all').replace(/[^a-z0-9_]/gi, '_');
    const liveGroup = group || '全部';
    BRACKET_DATA[key] = { [liveGroup]: cfg };
    return render({ id: key, groups: [liveGroup] }, liveGroup);
  }

  return { render, renderAll, renderLive, buildRounds, center, config: BRACKET_DATA };
})();
