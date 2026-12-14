/* =========================================================================
   Equipe · Clientes e fidelidade · Marketing e eventos · Tarefas ·
   Memória operacional (manual) · Portal do colaborador
   ========================================================================= */

const DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/* ---------------- EQUIPE ---------------- */
App.team = { list: 'abertura' };
App.register({
  id: 'equipe', title: 'Equipe', icon: 'users', desc: 'Escalas, treinamento, comunicação e checklists',
  badge: () => SCHEDULE.some(r => r.week.some(c => c.k === 'gap')) ? 1 : 0,
  render() {
    const present = STAFF.filter(s => s.present).length;
    const gaps = SCHEDULE.reduce((s, r) => s + r.week.filter(c => c.k === 'gap').length, 0);
    const cells = SCHEDULE.length * 7, covered = cells - gaps;
    const trainAvg = STAFF.reduce((s, x) => s + x.train, 0) / STAFF.length;
    const cl = CHECKLISTS[App.team.list];
    return `${UI.head({
      eyebrow: `${ic('users')} ${STAFF.length} colaboradores · ${present} no turno agora`,
      title: 'Equipe <em>bem cuidada</em>',
      sub: 'Escala ligada à previsão de movimento, trilhas de treinamento por função e comunicação com confirmação de leitura.',
      actions: `<button class="btn" data-action="admOpen" data-id="equipe" ${UI.canEdit('equipe') ? '' : 'hidden'}>${ic('users')} Colaboradores</button><button class="btn" data-action="newAnnouncement">${ic('megaphone')} Comunicado</button><button class="btn primary" data-action="autoSchedule">${ic('sparkles')} Sugerir escala pela previsão</button>`,
    })}
    <div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Cobertura da escala', icon: 'calendar', value: fmt.pct(covered / cells, 0), foot: gaps ? `<span class="neg">${gaps} turno(s) sem cobertura</span>` : 'semana completa' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Horas extras (semana)', icon: 'clock', value: window.__LUNOR_MARCA__ ? '—' : '+18%', foot: window.__LUNOR_MARCA__ ? 'sem ponto registrado' : 'acima do previsto · cozinha', spark: window.__LUNOR_MARCA__ ? null : [4, 6, 5, 8, 7, 9, 11], color: 'var(--warn)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Treinamento concluído', icon: 'trophy', value: fmt.pct(trainAvg / 100, 0), foot: window.__LUNOR_MARCA__ ? 'nenhum treinamento lançado' : '1 onboarding em andamento' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Rotatividade (12 meses)', icon: 'refresh', value: window.__LUNOR_MARCA__ ? '—' : '24%', foot: window.__LUNOR_MARCA__ ? 'calculada com o histórico da equipe' : 'setor: dificuldade em 87% da amostra ABF', spark: window.__LUNOR_MARCA__ ? null : [38, 35, 33, 31, 29, 27, 24], color: 'var(--pos)' })}</div>

      <div class="c-12 glass card">
        <div class="card-h"><h3>${ic('calendar')} Escala da semana</h3><div class="legend"><span><i style="background:color-mix(in oklab, var(--info) 40%, transparent)"></i>Almoço 10–16</span><span><i style="background:color-mix(in oklab, var(--violet) 40%, transparent)"></i>Jantar 17–00</span><span><i style="background:color-mix(in oklab, var(--warn) 40%, transparent)"></i>Dobra 11–23</span><span><i style="background:var(--neg-bg)"></i>Sem cobertura</span></div></div>
        <div style="overflow-x:auto"><div class="sched">
          <div class="sh"></div>${DAYS.map((d, i) => `<div class="sh">${d}<br><span class="muted">${WEEK_FORECAST[(i + 2) % 7].covers} cv</span></div>`).join('')}
          ${SCHEDULE.map((r, ri) => `<div class="sn"><span class="avatar" style="width:26px;height:26px;font-size:10px">${r.staff.avatar}</span><span class="sn-t"><b>${esc(r.staff.name.split(' ')[0])}</b><small>${r.staff.role}</small></span></div>
            ${r.week.map((c, di) => `<div class="sc ${c.k}" data-action="cycleShift" data-id="${ri}:${di}" title="Clique para alterar">${c.label}</div>`).join('')}`).join('')}
        </div></div>
      </div>

      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('trophy')} Trilhas de treinamento</h3></div>
        <div class="list">${STAFF.slice().sort((a, b) => a.train - b.train).slice(0, 7).map(s => `<div class="li"><span class="avatar" style="width:30px;height:30px;font-size:11px">${s.avatar}</span><div class="li-main"><div class="row between"><span class="li-t">${esc(s.name)}${s.onboarding ? ' <span class="tag info">Onboarding</span>' : ''}</span><span class="num muted">${s.train}%</span></div><div class="bar ${s.train < 50 ? 'warn' : 'pos'}" style="margin-top:6px"><i style="width:${s.train}%"></i></div><div class="li-s">${s.role} · ${s.train < 50 ? 'módulo 3: segurança alimentar' : s.train < 100 ? 'módulo final: padrão de atendimento' : 'trilha completa'}</div></div></div>`).join('')}</div>
      </div>
      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('megaphone')} Comunicados</h3></div>
        <div class="list">${ANNOUNCEMENTS.map(a => `<div class="li" style="align-items:flex-start"><span class="li-ic violet">${ic('megaphone')}</span><div class="li-main"><div class="li-t" style="white-space:normal">${esc(a.title)}</div><div class="li-s" style="margin:2px 0 6px">${a.body}</div><div class="row" style="gap:8px"><div class="bar pos" style="flex:1"><i style="width:${a.reads / a.total * 100}%"></i></div><span class="muted num" style="font-size:11.5px">${a.reads}/${a.total} leram</span></div><div class="li-s" style="margin-top:4px">${a.from} · ${a.when}</div></div></div>`).join('')}</div>
      </div>
      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('calendar')} Solicitações da equipe</h3><span class="tag">${REQUESTS.filter(r => r.status === 'pendente').length} pendentes</span></div>
        <div class="list">${REQUESTS.map(r => `<div class="li"><span class="li-ic ${r.type === 'Férias' ? 'violet' : r.type === 'Folga' ? 'warn' : 'info'}">${ic(r.type === 'Troca de turno' ? 'refresh' : 'calendar')}</span><div class="li-main"><div class="li-t">${r.who} · ${r.type}</div><div class="li-s" style="white-space:normal">${r.detail}</div></div>
          ${r.status === 'pendente' ? `<span class="row" style="gap:4px"><button class="btn sm ghost" data-action="reqDo" data-id="${r.id}:recusada">Recusar</button><button class="btn sm pos" data-action="reqDo" data-id="${r.id}:aprovada">Aprovar</button></span>` : `<span class="tag ${r.status === 'aprovada' ? 'pos' : 'neg'}">${r.status}</span>`}</div>`).join('')}</div>
      </div>
      <div class="c-3 glass card">
        <div class="card-h"><h3>${ic('clock')} Ponto de hoje</h3></div>
        <div class="list">${PUNCH.map(p => `<div class="li"><div class="li-main"><div class="li-t">${esc(p.name.split(' ')[0])}</div></div><span class="mono ${p.late ? 'warn' : 'muted'}">${p.in}</span></div>`).join('')}</div>
        <p class="muted" style="font-size:11.5px;margin:8px 0 0">Integrado ao registrador homologado. Atrasos > 10 min destacados.</p>
      </div>
      <div class="c-3 glass card">
        <div class="card-h"><h3>${ic('checkSq')} Checklists</h3></div>
        ${UI.seg([['abertura', 'Abertura'], ['turno', 'Turno'], ['fechamento', 'Fechamento']], App.team.list, 'teamList')}
        <div style="margin-top:10px">${cl.map((c, i) => `<div class="check ${c.done ? 'on' : ''}" data-action="checkItem" data-id="${App.team.list}:${i}"><span class="cb">${ic('check')}</span><span class="ck-t" style="font-size:13px">${c.t}</span></div>`).join('')}</div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  teamList: (el, id) => { App.team.list = id; App.rerender(); },
  reqDo: (el, v) => { const [id, st] = v.split(':'); const r = REQUESTS.find(x => x.id === id); r.status = st; App.toast(`Solicitação ${st}`, `${r.who} notificado(a) no portal`, st === 'aprovada' ? 'pos' : 'info', 'calendar'); App.rerender(); },
  cycleShift: (el, id) => { const [r, d] = id.split(':').map(Number); const order = ['m', 'n', 'd', 'f']; const lbl = { m: '10–16', n: '17–00', d: '11–23', f: 'Folga' }; const c = SCHEDULE[r].week[d]; const k = order[(order.indexOf(c.k) + 1) % order.length]; SCHEDULE[r].week[d] = { k, label: lbl[k] }; App.rerender(); },
  autoSchedule: () => App.confirm({ title: 'Sugerir escala', text: 'Com base na previsão (sábado: 412 couverts ±10%), disponibilidade e regras trabalhistas, a sugestão é escalar <b>Diego Martins</b> na praça fria no sábado (17–00), sem gerar hora extra. Os colaboradores afetados serão notificados.', ok: 'Aplicar sugestão', onOk: () => { SCHEDULE.forEach(r => r.week.forEach((c, i) => { if (c.k === 'gap') r.week[i] = { k: 'n', label: '17–00' }; })); App.toast('Escala atualizada', 'Cobertura 100% · Diego notificado no portal', 'pos', 'calendar'); App.rerender(); App.dock(); } }),
  newAnnouncement: () => App.modal({ title: 'Novo comunicado', body: `<div class="stack"><div class="field"><label>Título</label><input class="input" id="anT" placeholder="Ex.: Mudança no cardápio de sobremesas"></div><div class="field"><label>Mensagem</label><textarea class="input" id="anB" rows="3"></textarea></div>
      <div class="field"><label>Para</label><div class="row wrap" style="gap:6px">${['Todos', 'Salão', 'Cozinha', 'Bar', 'Gestão'].map((t, i) => `<button class="btn sm ${i === 0 ? 'primary' : ''}" onclick="this.classList.toggle('primary')">${t}</button>`).join('')}</div></div>
      <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" checked> Exigir confirmação de leitura</label></div>`,
    foot: `<button class="btn primary" id="anOk">Publicar</button>`,
    onMount: m => $('#anOk', m).onclick = () => { const t = $('#anT', m).value.trim() || 'Comunicado'; ANNOUNCEMENTS.unshift({ id: 'n' + Date.now(), from: ROLES[App.state.role].name, when: 'agora', title: t, body: $('#anB', m).value || '', reads: 0, total: 14 }); App.closeOverlay(); App.toast('Comunicado publicado', 'Equipe notificada no portal e no celular', 'pos', 'megaphone'); if (App.current === 'equipe') App.rerender(); } }),
});

/* ---------------- CLIENTES ---------------- */
App.crm = { seg: 'todos' };
App.register({
  id: 'clientes', title: 'Clientes', icon: 'heart', desc: 'CRM unificado, fidelidade Bronze→Platina e LTV',
  render() {
    const restricted = !['dono', 'gerente'].includes(App.state.role);
    const segs = [['todos', 'Todos', CUSTOMERS], ['vip', 'Campeões', CUSTOMERS.filter(c => c.visits > 25 && c.last < 15)], ['risco', 'Em risco', CUSTOMERS.filter(c => c.risk === 'alto')], ['novos', 'Novos', CUSTOMERS.filter(c => c.visits < 8)]];
    const list = segs.find(s => s[0] === App.crm.seg)[2];
    const members = TIERS.reduce((s, t) => s + t.members, 0);
    const mrr = TIERS.reduce((s, t) => s + t.members * t.price, 0);
    return `${UI.head({
      eyebrow: `${ic('heart')} Perfil único entre salão, delivery, QR, reservas e campanhas`,
      title: 'Clientes que <em>voltam</em>',
      sub: 'Quem voltou, por que voltou, quanto contribuiu e quanto custou o benefício — o restaurante como negócio de relacionamento e recorrência.',
      actions: `<button class="btn" data-go="marketing">${ic('megaphone')} Campanhas</button>${UI.manageBtn('planos', 'Planos').replace('btn sm ghost', 'btn')}${UI.newBtn('clientes', 'Cliente')}<button class="btn primary" data-action="newCampaignFromSeg">${ic('send')} Reativar clientes em risco</button>`,
    })}
    <div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Clientes ativos (90d)', icon: 'users', value: window.__LUNOR_MARCA__ ? fmt.n(CUSTOMERS.length) : fmt.n(3842), foot: window.__LUNOR_MARCA__ ? 'clientes cadastrados' : '+6,2% no trimestre', spark: window.__LUNOR_MARCA__ ? null : [3200, 3310, 3390, 3480, 3600, 3720, 3842], color: 'var(--pos)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Recompra em 30 dias', icon: 'refresh', value: window.__LUNOR_MARCA__ ? '—' : '38%', foot: window.__LUNOR_MARCA__ ? 'aparece com o histórico de pedidos' : 'grupo de controle: 29%', spark: window.__LUNOR_MARCA__ ? null : [31, 32, 34, 33, 35, 37, 38], color: 'var(--violet)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'LTV estimado médio', icon: 'trend', value: window.__LUNOR_MARCA__ ? '—' : fmt.brl0(1840).replace('R$ ', ''), unit: window.__LUNOR_MARCA__ ? '' : 'R$', foot: window.__LUNOR_MARCA__ ? 'aparece com o histórico de pedidos' : 'horizonte 24 meses · premissas' })}</div>
      <div class="c-3">${UI.kpi({ label: 'NPS', icon: 'star', value: TODAY.nps, foot: window.__LUNOR_MARCA__ ? 'sem pesquisas respondidas' : '1 reclamação aberta', spark: window.__LUNOR_MARCA__ ? null : TODAY.spark.nps, color: 'var(--violet)' })}</div>

      ${!TIERS.length ? `<div class="c-12 glass card"><div class="row between wrap" style="gap:12px"><div><b>Sem programa de fidelidade</b><div class="muted" style="font-size:13px">Quando quiser, crie planos (ex.: Bronze, Prata) com pontos e benefícios. Nada é cobrado do cliente até você criar.</div></div>${UI.manageBtn('planos', 'Criar programa de fidelidade').replace('btn sm ghost', 'btn primary')}</div></div>` : ''}
      ${TIERS.map(t => `<div class="c-3"><div class="tier ${t.id}"><small>Plano ${t.price ? fmt.brl0(t.price) + '/mês' : 'gratuito'}</small><b>${esc(t.name)}</b><small style="margin-top:4px">${t.perks.slice(0, 2).join(' · ')}</small><div class="tv"><span><strong>${fmt.n(t.members)}</strong> <small>membros</small></span><small>custo ${fmt.pct(t.cost)} da receita</small></div></div></div>`).join('')}

      <div class="c-8 glass card">
        <div class="card-h"><h3>${ic('users')} Base de clientes</h3>${UI.seg(segs.map(s => [s[0], `${s[1]} ${s[2].length}`]), App.crm.seg, 'crmSeg')}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Cliente</th><th>Nível</th><th class="r">Visitas</th><th class="r">Última visita</th><th class="r">LTV est.</th><th>Canal</th><th>Risco</th></tr></thead><tbody>
          ${list.map(c => `<tr style="cursor:pointer" data-action="openCustomer" data-id="${c.id}"><td style="font-weight:500">${esc(c.name)}${c.complaint ? ' <span class="tag neg">reclamação</span>' : ''}</td><td><span class="tag ${c.tier === 'Platina' ? 'violet' : c.tier === 'Ouro' ? 'warn' : c.tier === 'Prata' ? 'info' : ''}">${c.tier}</span></td><td class="r num">${c.visits}</td><td class="r num ${c.last > 40 ? 'neg' : ''}">há ${c.last} d</td><td class="r num">${restricted ? '<span class="muted">restrito</span>' : fmt.brl0(c.ltv)}</td><td class="muted">${c.channel}</td><td><span class="tag ${c.risk === 'alto' ? 'neg' : c.risk === 'médio' ? 'warn' : 'pos'}">${c.risk}</span></td></tr>`).join('')}
        </tbody></table></div>
      </div>
      <div class="c-4 stack">
        <div class="glass card">
          <div class="card-h"><h3>${ic('gift')} Economia do programa</h3></div>
          <div class="stack" style="gap:10px;font-size:13px">
            <div class="row between"><span class="muted">Receita recorrente (planos)</span><b class="num">${fmt.brl0(mrr)}/mês</b></div>
            <div class="row between"><span class="muted">Membros</span><span class="num">${fmt.n(members)}</span></div>
            <div class="row between"><span class="muted">Passivo de pontos</span><span class="num warn">${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?fmt.brl0(0):fmt.brl0(18420)}</span></div>
            <div class="row between"><span class="muted">Custo das recompensas (mês)</span><span class="num">${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?fmt.brl0(0):fmt.brl0(6210)}</span></div>
            <div class="row between"><span class="muted">Margem incremental atribuída</span><span class="num pos">${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?fmt.brl0(0):fmt.brl0(21880)}</span></div>
            <div class="row between"><span class="muted">Retorno do programa</span><b class="num pos">${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?'—':'3,5×'}</b></div>
          </div>
          <p class="muted" style="font-size:11.5px;margin:12px 0 0">Margem incremental medida contra grupo de controle sem benefícios. Gasto alto não é tratado automaticamente como valor.</p>
        </div>
        <div class="glass card">
          <div class="card-h"><h3>${ic('shield')} Consentimento e LGPD</h3></div>
          <div class="stack" style="gap:8px;font-size:13px"><div class="row between"><span class="muted">Opt-in WhatsApp</span><span class="num">${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?'—':'71%'}</span></div><div class="row between"><span class="muted">Opt-in e-mail</span><span class="num">${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?'—':'64%'}</span></div><div class="row between"><span class="muted">Pedidos de exclusão (30d)</span><span class="num">2 · atendidos</span></div></div>
        </div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  crmSeg: (el, id) => { App.crm.seg = id; App.rerender(); },
  openCustomer: (el, id) => {
    const c = CUSTOMERS.find(x => x.id === id); const restricted = !['dono', 'gerente'].includes(App.state.role);
    App.modal({ title: c.name, size: 'wide', body: `<div class="grid">
      <div class="c-7 stack">
        <div class="row wrap" style="gap:6px"><span class="tag ${c.tier === 'Platina' ? 'violet' : c.tier === 'Ouro' ? 'warn' : 'info'}">${c.tier}</span><span class="tag">${c.visits} visitas</span><span class="tag">a cada ~${c.freq} dias</span><span class="tag">canal principal: ${c.channel}</span><span class="tag ${c.risk === 'alto' ? 'neg' : 'pos'}">risco ${c.risk}</span></div>
        <div><div class="muted" style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:8px">Preferências e restrições ${ic('lock').replace('class="ic', 'style="width:12px;height:12px;display:inline" class="ic')}</div>
          <div class="row wrap" style="gap:6px">${restricted ? '<span class="muted" style="font-size:13px">Acesso limitado ao seu cargo.</span>' : c.prefs.map(p => `<span class="tag">${p}</span>`).join('') || '<span class="muted">Nenhuma registrada</span>'}</div></div>
        <div><div class="muted" style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:8px">Linha do tempo</div>
          <div class="list">
            <div class="li"><span class="li-ic">${ic('utensils')}</span><div class="li-main"><div class="li-t">Visita · mesa 14</div><div class="li-s">há ${c.last} dias · ${fmt.brl0(c.spend / c.visits * 1.1)} · NPS ${c.nps}</div></div></div>
            ${c.complaint ? `<div class="li"><span class="li-ic neg">${ic('msg')}</span><div class="li-main"><div class="li-t">Reclamação</div><div class="li-s">${c.complaint} · aguardando recuperação</div></div></div>` : ''}
            <div class="li"><span class="li-ic violet">${ic('gift')}</span><div class="li-main"><div class="li-t">Resgate: sobremesa do mês</div><div class="li-s">há ${c.last + 14} dias</div></div></div>
            <div class="li"><span class="li-ic info">${ic('bike')}</span><div class="li-main"><div class="li-t">Pedido delivery</div><div class="li-s">há ${c.last + 22} dias · ${fmt.brl0(c.spend / c.visits * .7)}</div></div></div>
          </div></div>
      </div>
      <div class="c-5 stack">
        <div class="glass card tight"><div class="muted" style="font-size:11.5px">Pontos</div><div class="serif num" style="font-size:34px">${fmt.n(c.pts)}</div></div>
        ${restricted ? '' : `<div class="row" style="gap:10px"><div class="glass card tight" style="flex:1"><div class="muted" style="font-size:11.5px">Gasto total</div><div class="serif num" style="font-size:24px">${fmt.brl0(c.spend)}</div></div><div class="glass card tight" style="flex:1"><div class="muted" style="font-size:11.5px">LTV estimado</div><div class="serif num" style="font-size:24px">${fmt.brl0(c.ltv)}</div></div></div>`}
        <div class="glass card tight"><div class="muted" style="font-size:11.5px;margin-bottom:6px">Próxima melhor ação</div><div style="font-size:13.5px">${c.risk === 'alto' ? `Sem visita há ${c.last} dias (média ${c.freq}). Enviar convite personalizado com ${c.prefs[0] ? c.prefs[0].toLowerCase() : 'prato favorito'} — limite de 1 mensagem/mês.` : c.prefs.some(p => p.includes('Aniversário')) ? 'Aniversário próximo: reservar mesa e preparar sobremesa cortesia.' : 'Cliente saudável. Convidar para o próximo evento exclusivo do nível.'}</div></div>
      </div></div>`,
      foot: `<button class="btn ghost" data-action="close">Fechar</button><button class="btn" data-action="custContact" data-id="${c.id}">${ic('phone')} Registrar contato</button><button class="btn primary" data-action="custOffer" data-id="${c.id}">${ic('gift')} Oferecer benefício</button>`,
    });
  },
  custContact: (el, id) => { const c = CUSTOMERS.find(x => x.id === id); if (c.complaint) { c.complaint = null; App.doneQueue.add('cmp-1'); } App.closeOverlay(); App.toast('Contato registrado', `${c.name} · histórico atualizado`, 'pos', 'phone'); if (App.current === 'clientes') App.rerender(); },
  custOffer: (el, id) => { const c = CUSTOMERS.find(x => x.id === id); App.closeOverlay(); App.toast('Benefício enviado', `${c.name} · custo registrado no programa de fidelidade`, 'pos', 'gift'); },
  newCampaignFromSeg: () => { App.mkt.sim = { ...App.mkt.sim, seg: 'risco' }; App.go('marketing'); },
});

/* ---------------- MARKETING ---------------- */
App.mkt = { sim: { seg: 'inativos', disc: 15, uplift: 9 } };
App.register({
  id: 'marketing', title: 'Marketing', icon: 'megaphone', desc: 'Campanhas com margem incremental, cupons e eventos',
  render() {
    const S = App.mkt.sim;
    const segSize = (window.__LUNOR_MARCA__ ? { todos: CUSTOMERS.length }[S.seg] || 0 : { inativos: 620, risco: 148, aniversario: 214, todos: 3842 }[S.seg] || 620);
    const ticket = 152, cmv = TODAY.cmv;
    const conv = S.uplift / 100, base = S.seg === 'todos' ? .18 : .03;
    const incOrders = Math.round(segSize * Math.max(0, conv - base));
    const incRev = incOrders * ticket * (1 - S.disc / 100);
    const cannib = S.seg === 'todos' ? segSize * base * ticket * S.disc / 100 : 0;
    const incMargin = incOrders * ticket * (1 - S.disc / 100 - cmv) - cannib - segSize * .35;
    return `${UI.head({
      eyebrow: `${ic('megaphone')} Calendário de novembro · ${EVENTS.length} eventos · ${CAMPAIGNS.filter(c => c.status === 'ativa').length} campanhas ativas`,
      title: 'Marketing que <em>mede lucro</em>',
      sub: 'Toda campanha é avaliada por margem incremental contra grupo de controle — não por cliques ou faturamento bruto.',
      actions: `<button class="btn" data-action="newEvent">${ic('calendar')} Novo evento</button><button class="btn primary" data-action="launchCampaign">${ic('send')} Nova campanha</button>`,
    })}
    <div class="grid">
      <div class="c-7 glass card">
        <div class="card-h"><h3>${ic('target')} Campanhas</h3></div>
        <div class="list">${CAMPAIGNS.map(c => `<div class="li" style="align-items:flex-start"><span class="li-ic ${c.incMargin < 0 ? 'neg' : 'pos'}">${ic(c.channel.includes('Outdoor') ? 'pin' : c.channel.includes('Insta') ? 'megaphone' : 'msg')}</span>
          <div class="li-main"><div class="row between"><span class="li-t">${esc(c.name)}</span><span class="tag ${c.status === 'ativa' ? 'pos' : ''}">${c.status}</span></div>
          <div class="li-s">${c.seg} · ${c.channel}${c.control ? ' · com grupo de controle' : ''}${c.redemptions ? ` · ${c.redemptions} resgates rastreados` : ''}</div>
          <div class="row wrap" style="gap:16px;margin-top:6px;font-size:12.5px"><span><span class="muted">Receita</span> <span class="num">${fmt.brl0(c.revenue)}</span></span><span><span class="muted">Custo</span> <span class="num">${fmt.brl0(c.cost)}</span></span><span><span class="muted">Margem incremental</span> <b class="num ${c.incMargin < 0 ? 'neg' : 'pos'}">${fmt.brl0(c.incMargin)}</b></span></div>
          ${c.note ? `<div class="warn" style="font-size:12px;margin-top:4px">${ic('alert').replace('class="ic', 'style="width:12px;height:12px;display:inline" class="ic')} ${c.note}</div>` : ''}</div></div>`).join('')}</div>
      </div>
      <div class="c-5 glass card">
        <div class="card-h"><h3>${ic('sliders')} Simulador de campanha</h3><span class="sub">antes de gastar</span></div>
        <div class="stack">
          <div class="field"><label>Público</label><select class="select" id="simSeg">${(window.__LUNOR_MARCA__ ? [['inativos', 'Inativos 45+ dias'], ['risco', 'VIPs em risco'], ['aniversario', 'Aniversariantes'], ['todos', `Toda a base (${CUSTOMERS.length})`]] : [['inativos', 'Inativos 45+ dias (620)'], ['risco', 'VIPs em risco (148)'], ['aniversario', 'Aniversariantes (214)'], ['todos', 'Toda a base (3.842)']]).map(([v, l]) => `<option value="${v}" ${S.seg === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="field"><label>Desconto oferecido: <b id="simDiscL">${S.disc}%</b></label><input type="range" id="simDisc" min="0" max="40" step="5" value="${S.disc}"></div>
          <div class="field"><label>Conversão esperada: <b id="simUpL">${S.uplift}%</b> <span class="muted">(base sem campanha: ${fmt.pct(base, 0)})</span></label><input type="range" id="simUp" min="1" max="40" value="${S.uplift}"></div>
          <div class="grid" style="gap:8px;margin-top:4px">
            <div class="c-6 glass card tight"><div class="muted" style="font-size:11.5px">Pedidos incrementais</div><div class="serif num" style="font-size:28px">${incOrders}</div></div>
            <div class="c-6 glass card tight"><div class="muted" style="font-size:11.5px">Receita incremental</div><div class="serif num" style="font-size:28px">${fmt.k(incRev)}</div></div>
            <div class="c-12 glass card tight"><div class="muted" style="font-size:11.5px">Margem incremental estimada ${cannib ? '(já descontada canibalização)' : ''}</div><div class="serif num ${incMargin < 0 ? 'neg' : 'pos'}" style="font-size:36px">${fmt.brl0(incMargin)}</div>
              <div class="muted" style="font-size:12px">${incMargin < 0 ? 'Prejuízo provável: o desconto alcança quem já compraria. Reduza o desconto ou restrinja o público.' : 'Viável. Recomenda-se 10% do público como grupo de controle para medir o resultado real.'}</div></div>
          </div>
        </div>
      </div>
      <div class="c-12"><div class="card-h" style="margin:6px 0 10px"><h3>${ic('calendar')} Eventos gastronômicos</h3></div>
        <div class="grid">${EVENTS.map(e => `<div class="c-4 glass card">
          <div class="row between"><span class="tag violet">${e.date}</span>${e.recurring ? `<span class="tag">${ic('refresh').replace('class="ic', 'style="width:11px;height:11px" class="ic')} ${e.recurring}</span>` : ''}</div>
          <div class="serif" style="font-size:26px;line-height:1.1;margin:12px 0 4px">${esc(e.name)}</div>
          <div class="muted" style="font-size:12.5px">${e.status}</div>
          <div class="row between" style="margin-top:14px;font-size:12.5px"><span>Reservas</span><span class="num"><b>${e.booked}</b>/${e.cap}</span></div><div class="bar ${e.booked / e.cap > .85 ? 'warn' : 'pos'}" style="margin-top:6px"><i style="width:${e.booked / e.cap * 100}%"></i></div>
          <div class="row between" style="margin-top:10px;font-size:12.5px"><span>Tarefas (compras, equipe, divulgação)</span><span class="num">${e.done}/${e.tasks}</span></div><div class="bar info" style="margin-top:6px"><i style="width:${e.done / e.tasks * 100}%"></i></div>
        </div>`).join('')}</div></div>
    </div>`;
  },
  mount(el) {
    const S = App.mkt.sim;
    const upd = () => { S.seg = $('#simSeg', el).value; S.disc = +$('#simDisc', el).value; S.uplift = +$('#simUp', el).value; App.rerender(); };
    $('#simSeg', el).onchange = upd;
    ['#simDisc', '#simUp'].forEach(s => { const r = $(s, el); r.onchange = upd; r.oninput = () => { $(s + 'L', el).textContent = r.value + '%'; }; });
  },
});
Object.assign(App.actions, {
  launchCampaign: () => App.confirm({ title: 'Lançar campanha', text: 'A campanha será enviada ao público selecionado no simulador, respeitando opt-in e limite de 1 mensagem por mês. <b>Envios em massa exigem sua confirmação</b> e ficam registrados.', ok: 'Confirmar envio', onOk: () => { CAMPAIGNS.unshift({ id: 'cm' + Date.now(), name: 'Campanha do simulador', seg: App.mkt.sim.seg, channel: 'WhatsApp', status: 'ativa', sent: 0, conv: 0, revenue: 0, incMargin: 0, cost: 0, control: true }); App.toast('Campanha agendada', 'Grupo de controle de 10% reservado automaticamente', 'pos', 'send'); App.rerender(); } }),
  newEvent: () => App.modal({ title: 'Novo evento', body: `<div class="stack"><div class="field"><label>Nome</label><input class="input" id="evN" placeholder="Ex.: Noite de vinhos portugueses"></div><div class="row"><div class="field" style="flex:1"><label>Data</label><input class="input" type="date" id="evD"></div><div class="field" style="flex:1"><label>Capacidade</label><input class="input" type="number" value="60" id="evC"></div></div>
      <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" checked> Criar tarefas automaticamente (compras, escala, divulgação, pós-evento)</label><label class="row" style="gap:8px;font-size:13px"><input type="checkbox"> Repetir mensalmente</label></div>`,
    foot: `<button class="btn primary" id="evOk">Criar evento</button>`,
    onMount: m => $('#evOk', m).onclick = () => { EVENTS.push({ id: 'e' + Date.now(), name: $('#evN', m).value || 'Novo evento', date: $('#evD', m).value || 'a definir', cap: +$('#evC', m).value || 60, booked: 0, status: 'planejamento', recurring: null, tasks: 6, done: 0 }); App.closeOverlay(); App.toast('Evento criado', '6 tarefas geradas e atribuídas', 'pos', 'calendar'); if (App.current === 'marketing') App.rerender(); } }),
});

/* ---------------- TAREFAS ---------------- */
App.tasks = { f: 'abertas' };
App.register({
  id: 'tarefas', title: 'Tarefas', icon: 'checkSq', desc: 'Exceções viram tarefas com responsável, prazo e evidência',
  badge: () => TASKS.filter(t => !t.done && t.prio === 'crit').length,
  render() {
    const f = App.tasks.f;
    const list = TASKS.filter(t => f === 'abertas' ? !t.done : f === 'concluidas' ? t.done : true);
    const groups = [['crit', 'Crítico'], ['high', 'Alto'], ['med', 'Médio'], ['low', 'Baixo']];
    return `${UI.head({
      eyebrow: `${ic('checkSq')} ${TASKS.filter(t => !t.done).length} abertas · ${TASKS.filter(t => t.done).length} concluídas`,
      title: 'Tarefas que <em>fecham o ciclo</em>',
      sub: 'Divergência gera conferência, atraso gera revisão, cliente insatisfeito gera recuperação. Só conclui com evidência ou justificativa.',
      actions: `${UI.seg([['abertas', 'Abertas'], ['concluidas', 'Concluídas'], ['todas', 'Todas']], f, 'taskF')}<button class="btn primary" data-action="newTask">${ic('plus')} Nova tarefa</button>`,
    })}
    <div class="grid">${groups.map(([g, n]) => { const items = list.filter(t => t.prio === g); return `<div class="c-3 stack">
      <div class="row between" style="padding:0 4px">${UI.sevTag(g)}<span class="muted num">${items.length}</span></div>
      ${items.map(t => `<div class="glass card tight" style="opacity:${t.done ? .55 : 1}">
        <div style="font-weight:500;${t.done ? 'text-decoration:line-through' : ''}">${esc(t.title)}</div>
        <div class="muted" style="font-size:12px;margin-top:6px;display:grid;gap:2px"><span>${ic('user').replace('class="ic', 'style="width:12px;height:12px;display:inline;vertical-align:-2px" class="ic')} ${t.owner}</span><span>${ic('clock').replace('class="ic', 'style="width:12px;height:12px;display:inline;vertical-align:-2px" class="ic')} ${t.due}</span><span>${ic('link').replace('class="ic', 'style="width:12px;height:12px;display:inline;vertical-align:-2px" class="ic')} Origem: ${t.origin}</span></div>
        <div style="font-size:11.5px;margin-top:8px;padding:6px 8px;border-radius:8px;background:var(--glass)"><span class="muted">Evidência:</span> ${t.evidence}</div>
        ${t.done ? '<span class="tag pos" style="margin-top:10px">Concluída</span>' : `<button class="btn sm" style="margin-top:10px;width:100%" data-action="completeTask" data-id="${t.id}">${ic('check')} Concluir com evidência</button>`}
      </div>`).join('') || '<div class="muted" style="font-size:12px;padding:8px 4px">Nada aqui.</div>'}</div>`; }).join('')}</div>`;
  },
});
Object.assign(App.actions, {
  taskF: (el, id) => { App.tasks.f = id; App.rerender(); },
  completeTask: (el, id) => { const t = TASKS.find(x => x.id === id);
    App.modal({ title: 'Concluir tarefa', size: 'narrow', body: `<p style="margin-top:0"><b>${esc(t.title)}</b></p><p class="dim" style="font-size:13px">Evidência exigida: ${t.evidence}</p>
      <div class="field"><label>Descrição / justificativa</label><textarea class="input" id="tkE" rows="3" placeholder="O que foi feito e qual o resultado"></textarea></div>
      <button class="btn" style="margin-top:10px;width:100%" onclick="this.innerHTML='✓ foto_balanca.jpg anexada';this.classList.add('pos')">${ic('upload')} Anexar foto ou arquivo</button>`,
      foot: `<button class="btn primary" id="tkOk">Concluir</button>`,
      onMount: m => $('#tkOk', m).onclick = () => { if (!$('#tkE', m).value.trim()) { App.toast('Evidência obrigatória', 'Descreva o que foi feito', 'warn', 'alert'); return; } t.done = true; App.closeOverlay(); App.toast('Tarefa concluída', 'Evidência registrada · resultado será medido', 'pos'); App.rerender(); App.dock(); } }); },
  newTask: () => App.modal({ title: 'Nova tarefa', size: 'narrow', body: `<div class="stack"><div class="field"><label>O que precisa ser feito</label><input class="input" id="ntT"></div>
      <div class="row"><div class="field" style="flex:1"><label>Responsável</label><select class="select" id="ntO">${STAFF.map(s => `<option>${esc(s.name)}</option>`).join('')}</select></div><div class="field" style="flex:1"><label>Prioridade</label><select class="select" id="ntP"><option value="high">Alta</option><option value="med" selected>Média</option><option value="low">Baixa</option><option value="crit">Crítica</option></select></div></div>
      <div class="field"><label>Evidência exigida</label><input class="input" id="ntE" value="Foto ou justificativa"></div></div>`,
    foot: `<button class="btn primary" id="ntOk">Criar</button>`,
    onMount: m => { $('#ntT', m).focus(); $('#ntOk', m).onclick = () => { TASKS.unshift({ id: 't' + Date.now(), title: $('#ntT', m).value || 'Nova tarefa', owner: $('#ntO', m).value, due: 'Hoje', prio: $('#ntP', m).value, origin: 'Manual', evidence: $('#ntE', m).value, done: false }); App.closeOverlay(); App.toast('Tarefa criada', 'Responsável notificado', 'pos'); if (App.current === 'tarefas') App.rerender(); }; } }),
});

/* ---------------- MEMÓRIA OPERACIONAL (MANUAL) ---------------- */
App.register({
  id: 'manual', title: 'Manual da casa', icon: 'library', desc: 'Procedimentos, receitas e padrões com versão vigente',
  render() {
    return `${UI.head({
      eyebrow: `${ic('library')} Memória operacional · ${MANUAL.length} procedimentos`,
      title: 'O jeito <em>da casa</em>',
      sub: 'Procedimentos, padrões e lições aprendidas num só lugar — o conhecimento não vai embora quando alguém sai.',
      actions: `<button class="btn primary" data-action="newProc">${ic('plus')} Novo procedimento</button>`,
    })}
    <div class="glass card" style="margin-bottom:14px"><div class="chat-in" style="background:transparent;border:0;padding:0">${ic('sparkles')}<input id="mnQ" placeholder="Pergunte ao manual: “como fecho o caixa?”, “porção do bife?”, “cliente reclamou, o que faço?”"><button class="btn primary" id="mnGo">${ic('send')}</button></div><div id="mnA"></div></div>
    <div class="grid">${MANUAL.map(m => `<div class="c-4 glass card"><div class="row between"><span class="tag">${m.area}</span><span class="tag pos">${m.version}</span></div><div class="serif" style="font-size:24px;margin:12px 0 6px;line-height:1.15">${esc(m.title)}</div><p class="dim" style="font-size:13.5px;margin:0">${m.body}</p></div>`).join('')}</div>`;
  },
  mount(el) {
    const ask = () => {
      const q = $('#mnQ', el).value.toLowerCase(); if (!q.trim()) return;
      const score = m => (m.title + ' ' + m.body).toLowerCase().split(/\W+/).filter(w => w.length > 3 && q.includes(w)).length;
      const best = MANUAL.map(m => [m, score(m)]).sort((a, b) => b[1] - a[1])[0];
      $('#mnA', el).innerHTML = best[1] ? `<div class="msg ai" style="max-width:100%;margin-top:14px"><div class="ai-b"><h4>${best[0].title}</h4><p style="margin:0">${best[0].body}</p><div class="ai-meta">${ic('file')} Fonte: Manual da casa · ${best[0].version} (versão vigente)</div></div></div>`
        : `<div class="msg ai" style="max-width:100%;margin-top:14px"><div class="ai-b"><p style="margin:0">Não encontrei isso no manual da casa. Prefiro não inventar: peça à gerência para registrar este procedimento.</p></div></div>`;
    };
    $('#mnGo', el).onclick = ask; $('#mnQ', el).onkeydown = e => { if (e.key === 'Enter') ask(); };
  },
});
App.actions.newProc = () => App.modal({ title: 'Novo procedimento', body: `<div class="stack"><div class="row"><div class="field" style="flex:2"><label>Título</label><input class="input" id="pT"></div><div class="field" style="flex:1"><label>Área</label><select class="select" id="pA"><option>Cozinha</option><option>Salão</option><option>Bar</option><option>Financeiro</option></select></div></div><div class="field"><label>Passo a passo</label><textarea class="input" id="pB" rows="4"></textarea></div></div>`,
  foot: `<button class="btn primary" id="pOk">Publicar v1</button>`,
  onMount: m => $('#pOk', m).onclick = () => { MANUAL.unshift({ id: 'mn' + Date.now(), title: $('#pT', m).value || 'Procedimento', area: $('#pA', m).value, version: 'v1 · nov/2026', body: $('#pB', m).value || '' }); App.closeOverlay(); App.toast('Procedimento publicado', 'Equipe da área notificada para leitura', 'pos', 'library'); if (App.current === 'manual') App.rerender(); } });

/* ---------------- PORTAL DO COLABORADOR ---------------- */
App.register({
  id: 'eu', title: 'Meu portal', icon: 'user', desc: 'Minha escala, comunicados, treinamento e tarefas',
  render() {
    const me = STAFF.find(s => s.name === App.user().name) || { ...STAFF[2], name: App.user().name, role: ROLES[App.state.role].name, since: '2024', train: 70, id: 'x' };
    const row = SCHEDULE.find(r => r.staff.id === me.id) || SCHEDULE[2] || { staff: me, week: Array.from({ length: 7 }, () => ({ k: 'f', label: '—' })) };
    const mods = [['Boas-vindas e cultura', 100], ['Padrão de atendimento', 100], ['Segurança alimentar', me.train >= 60 ? 100 : 40], ['Cardápio e harmonização', me.train >= 80 ? 100 : 0], ['Recuperação de serviço', me.train >= 95 ? 100 : 0]].map(([n, p]) => [n, window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.zerado ? Math.min(p, +(me.train) || 0) : p]);
    const myTasks = TASKS.filter(t => !t.done).slice(0, 3);
    return `${UI.head({
      eyebrow: `${ic('user')} ${me.role} · desde ${me.since}`,
      title: `${UI.greet()}, <em>${esc(me.name.split(' ')[0])}</em>.`,
      sub: `Seu próximo turno: <b>${row.week[(new Date().getDay() + 6) % 7].label}</b> hoje. ${ANNOUNCEMENTS.length} comunicados para ler.`,
      actions: `<button class="btn primary" data-action="clockIn">${ic('clock')} Registrar ponto</button>`,
    })}
    <div class="grid">
      <div class="c-8 glass card">
        <div class="card-h"><h3>${ic('calendar')} Minha semana</h3></div>
        <div class="days7" style="gap:8px">${row.week.map((c, i) => `<div class="glass card tight" style="text-align:center;${(new Date().getDay() + 6) % 7 === i ? 'outline:1.5px solid var(--ink-3)' : ''}"><div class="muted" style="font-size:11.5px">${DAYS[i]}</div><div class="serif" style="font-size:20px;margin-top:4px">${c.k === 'f' ? 'Folga' : c.label}</div></div>`).join('')}</div>
      </div>
      <div class="c-4 glass card">
        <div class="card-h"><h3>${ic('trophy')} Minha trilha</h3><span class="sub">${me.train}%</span></div>
        ${mods.map(([n, p]) => `<div class="row" style="gap:10px;padding:7px 0"><span class="li-ic ${p === 100 ? 'pos' : p ? 'warn' : ''}" style="width:28px;height:28px;border-radius:9px">${p === 100 ? ic('check') : ic('play')}</span><span style="flex:1;font-size:13px">${n}</span><span class="muted num" style="font-size:12px">${p}%</span></div>`).join('')}
      </div>
      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('megaphone')} Comunicados</h3></div>
        ${ANNOUNCEMENTS.map(a => `<div class="li" style="align-items:flex-start"><span class="li-ic violet">${ic('megaphone')}</span><div class="li-main"><div class="li-t" style="white-space:normal">${esc(a.title)}</div><div class="li-s">${a.body}</div></div><button class="btn sm" data-action="readAnn" data-id="${a.id}">${a.readByMe ? '✓ Lido' : 'Confirmar leitura'}</button></div>`).join('')}
      </div>
      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('checkSq')} Minhas tarefas e checklist</h3></div>
        <div class="list">${myTasks.map(t => `<div class="li"><span class="li-ic ${t.prio === 'crit' ? 'neg' : 'warn'}">${ic('checkSq')}</span><div class="li-main"><div class="li-t">${esc(t.title)}</div><div class="li-s">${t.due}</div></div></div>`).join('')}</div>
        <div style="margin-top:8px">${CHECKLISTS.abertura.slice(0, 3).map((c, i) => `<div class="check ${c.done ? 'on' : ''}" data-action="checkItem" data-id="abertura:${i}"><span class="cb">${ic('check')}</span><span class="ck-t" style="font-size:13px">${c.t}</span></div>`).join('')}</div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  clockIn: () => App.toast('Ponto registrado', `${fmt.time(new Date())} · integrado ao sistema de ponto homologado`, 'pos', 'clock'),
  readAnn: (el, id) => { const a = ANNOUNCEMENTS.find(x => x.id === id); if (!a.readByMe) { a.readByMe = true; a.reads++; } el.textContent = '✓ Lido'; },
});
