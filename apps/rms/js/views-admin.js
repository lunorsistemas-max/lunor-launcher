/* =========================================================================
   CADASTROS — tudo o que existe no sistema pode ser criado, editado,
   duplicado e excluído aqui, sem mexer em código. Formulários gerados a
   partir de um esquema por coleção. Toda alteração vai para a auditoria.
   ========================================================================= */

const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const opt = arr => arr.map(x => Array.isArray(x) ? x : [x, x]);
const STAFF_OPTS = () => opt(STAFF.map(s => s.name));
const ROLE_OPTS = () => Object.entries(ROLES).map(([k, r]) => [k, r.name]);

/* Tipos de campo: text · num · money · pct (guardado 0–1) · bool · select · tags · area · pin · color · icon */
const COLLECTIONS = [
  /* ---------- Cardápio ---------- */
  { id: 'produtos', group: 'Cardápio', name: 'Produtos do cardápio', icon: 'utensils', list: () => PRODUCTS,
    title: r => r.name, sub: r => `${fmt.brl(r.price)} · ${(CATEGORIES.find(c => c.id === r.cat) || {}).name || '—'} · ${r.on ? 'disponível' : 'pausado'}`,
    blank: () => ({ id: uid('p'), name: '', cat: (CATEGORIES[0] || {}).id || '', price: 0, cost: 0, sold: 0, st: 'quente', prep: 10, key: '', allergens: [], pitch: '', on: true }),
    fields: [['name', 'Nome do produto', 'text', { req: true }], ['cat', 'Categoria', 'select', { opts: () => CATEGORIES.map(c => [c.id, c.name]) }], ['price', 'Preço de venda', 'money', { req: true }], ['cost', 'Custo (ficha técnica)', 'money'],
      ['st', 'Praça de preparo', 'select', { opts: () => Object.entries(STATIONS).map(([k, s]) => [k, s.name]) }], ['prep', 'Tempo de preparo (min)', 'num'], ['key', 'Tecla de atalho no PDV (0–9)', 'text', { max: 1 }],
      ['allergens', 'Alérgenos', 'tags', { hint: 'separe por vírgula' }], ['pitch', 'Como apresentar (texto de venda)', 'area'], ['sold', 'Vendas nos últimos 30 dias', 'num'], ['on', 'Disponível para venda', 'bool']] },
  { id: 'categorias', group: 'Cardápio', name: 'Categorias', icon: 'layers', list: () => CATEGORIES,
    title: r => r.name, sub: r => `${PRODUCTS.filter(p => p.cat === r.id).length} produtos`,
    blank: () => ({ id: uid('cat'), name: '', icon: 'utensils', color: '#7a55c9' }),
    canDelete: r => !PRODUCTS.some(p => p.cat === r.id) || 'Mova os produtos desta categoria antes de excluir.',
    fields: [['name', 'Nome', 'text', { req: true }], ['icon', 'Ícone', 'icon'], ['color', 'Cor', 'color']] },

  /* ---------- Salão ---------- */
  { id: 'mesas', group: 'Salão', name: 'Mesas', icon: 'table', list: () => TABLES,
    title: r => `Mesa ${r.num}`, sub: r => `${(AREAS.find(a => a.id === r.area) || {}).name || '—'} · ${r.seats} lugares · ${r.status}`,
    blank: () => ({ id: uid('m'), num: Math.max(0, ...TABLES.map(t => t.num)) + 1, area: (AREAS[0] || {}).id || '', seats: 4, status: 'livre', guests: 0, minutes: 0, total: 0, waiter: '', round: false, lastService: 0 }),
    fields: [['num', 'Número', 'num', { req: true }], ['area', 'Área', 'select', { opts: () => AREAS.map(a => [a.id, a.name]) }], ['seats', 'Lugares', 'num'], ['round', 'Mesa redonda', 'bool'], ['waiter', 'Garçom responsável', 'text'],
      ['status', 'Situação atual', 'select', { opts: () => opt([['livre', 'Livre'], ['ocupada', 'Ocupada'], ['conta', 'Pediu conta'], ['reservada', 'Reservada'], ['limpeza', 'Limpeza'], ['atencao', 'Precisa de atenção']]) }]] },
  { id: 'areas', group: 'Salão', name: 'Áreas do salão', icon: 'grid', list: () => AREAS,
    title: r => r.name, sub: r => `${TABLES.filter(t => t.area === r.id).length} mesas`,
    blank: () => ({ id: uid('a'), name: '' }), canDelete: r => !TABLES.some(t => t.area === r.id) || 'Mova as mesas desta área antes de excluir.',
    fields: [['name', 'Nome da área', 'text', { req: true }]] },
  { id: 'reservas', group: 'Salão', name: 'Reservas', icon: 'calendar', list: () => RESERVATIONS,
    title: r => `${r.time} · ${esc(r.name)}`, sub: r => `${r.size} pessoas · ${r.status}`,
    blank: () => ({ id: uid('r'), time: '20:00', name: '', size: 2, status: 'pendente', tier: null, note: '' }),
    fields: [['name', 'Nome', 'text', { req: true }], ['time', 'Horário', 'text', { hint: 'HH:MM' }], ['size', 'Pessoas', 'num'], ['status', 'Situação', 'select', { opts: () => opt(['pendente', 'confirmada', 'sinal pago', 'sentado']) }], ['tier', 'Nível do cliente', 'select', { opts: () => [['', '—'], ...TIERS.map(t => [t.name, t.name])] }], ['note', 'Observação', 'text']] },

  /* ---------- Estoque e compras ---------- */
  { id: 'insumos', group: 'Estoque e compras', name: 'Insumos', icon: 'box', list: () => INVENTORY,
    title: r => r.name, sub: r => `${fmt.n(r.qty, 1)} ${r.unit} · mín. ${r.min} · ${r.supplier}`,
    blank: () => ({ id: uid('i'), name: '', unit: 'kg', qty: 0, min: 0, max: 0, cost: 0, daily: 0, cat: 'Secos', lot: '', exp: 30, theo: 0, phys: null, supplier: SUPPLIERS[0] ? SUPPLIERS[0].name : '' }),
    after: r => { r.theo = r.qty; },
    fields: [['name', 'Nome do insumo', 'text', { req: true }], ['cat', 'Categoria', 'select', { opts: () => opt(['Carnes', 'Pescados', 'Hortifruti', 'Laticínios', 'Secos', 'Bebidas', 'Embalagens', 'Limpeza', 'Outros']) }], ['unit', 'Unidade', 'select', { opts: () => opt(window.Fichas ? Fichas.UNIDADES_CADASTRO : ['kg', 'g', 'L', 'ml', 'un', 'gf', 'cx', 'pct']) }], ['codigo', 'Código interno', 'text'],
      ['qty', 'Quantidade em estoque', 'num'], ['min', 'Estoque mínimo (ponto de pedido)', 'num'], ['max', 'Estoque máximo', 'num'], ['cost', 'Custo por unidade', 'money'], ['daily', 'Consumo médio por dia', 'num'],
      ['supplier', 'Fornecedor preferencial', 'select', { opts: () => opt(SUPPLIERS.map(s => s.name)) }], ['lot', 'Lote', 'text'], ['exp', 'Dias até vencer', 'num'],
      ['dens', 'Densidade (g por ml) — só se souber', 'num', { hint: 'usada para converter ml ↔ g; vazio = não converte' }], ['convTxt', 'Conversões específicas', 'text', { hint: 'ex.: fatia=20 g; colher de sopa=15 g' }], ['obs', 'Observações', 'area']] },
  { id: 'fornecedores', group: 'Estoque e compras', name: 'Fornecedores', icon: 'truck', list: () => SUPPLIERS,
    title: r => r.name, sub: r => `${r.cat} · nota ${r.score} · prazo ${r.lead} d`,
    blank: () => ({ id: uid('f'), name: '', score: 80, onTime: .9, divergence: .03, lead: 2, cat: 'Secos', phone: '', email: '' }),
    fields: [['name', 'Razão social / nome', 'text', { req: true }], ['cat', 'Categoria principal', 'text'], ['phone', 'Telefone', 'text'], ['email', 'E-mail', 'text'], ['lead', 'Prazo de entrega (dias)', 'num'], ['score', 'Nota geral (0–100)', 'num'], ['onTime', 'Pontualidade', 'pct'], ['divergence', 'Divergência no recebimento', 'pct']] },
  { id: 'equip-frio', group: 'Estoque e compras', name: 'Equipamentos com temperatura', icon: 'thermo', list: () => TEMPS,
    title: r => r.name, sub: r => `alvo ${r.target} · último ${r.last}°`,
    blank: () => ({ id: uid('eq'), name: '', target: '≤ 5°C', max: 5, min: 0, last: 4, at: '—', hist: [4, 4, 4, 4, 4, 4, 4] }),
    fields: [['name', 'Equipamento', 'text', { req: true }], ['target', 'Texto do alvo', 'text', { hint: 'ex.: ≤ 4°C' }], ['min', 'Temperatura mínima aceita (°C)', 'num'], ['max', 'Temperatura máxima aceita (°C)', 'num']] },
  { id: 'equipamentos', group: 'Estoque e compras', name: 'Equipamentos (manutenção)', icon: 'refresh', list: () => EQUIPMENT,
    title: r => r.name, sub: r => `${r.status} · ${r.next}`,
    blank: () => ({ id: uid('e'), name: '', status: 'ok', next: '', last: '—' }),
    fields: [['name', 'Equipamento', 'text', { req: true }], ['status', 'Situação', 'select', { opts: () => opt(['ok', 'alerta', 'parado']) }], ['next', 'Próxima manutenção / observação', 'text'], ['last', 'Última manutenção', 'text']] },

  /* ---------- Pessoas ---------- */
  { id: 'equipe', group: 'Pessoas', name: 'Colaboradores', icon: 'users', list: () => STAFF,
    title: r => r.name, sub: r => `${r.role} · ${r.team}${r.present ? '' : ' · ausente'}`,
    blank: () => ({ id: uid('s'), name: '', role: '', team: 'Salão', present: true, since: String(new Date().getFullYear()), train: 0, avatar: '', onboarding: true }),
    after: r => { r.avatar = r.name.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase(); },
    fields: [['name', 'Nome completo', 'text', { req: true }], ['role', 'Função', 'text', { req: true }], ['team', 'Equipe', 'select', { opts: () => opt(['Salão', 'Cozinha', 'Bar', 'Apoio', 'Gestão', 'Delivery']) }], ['since', 'Na casa desde (ano)', 'text'],
      ['train', 'Treinamento concluído (%)', 'num'], ['present', 'Presente no turno', 'bool'], ['absent', 'Motivo da ausência', 'text'], ['onboarding', 'Em onboarding', 'bool']] },
  { id: 'usuarios', group: 'Pessoas', name: 'Usuários e PINs', icon: 'lock', roles: ['dono'], list: () => USERS,
    title: r => r.name, sub: r => `${ROLES[r.role] ? ROLES[r.role].name : r.role} · ${r.active === false ? 'inativo' : 'ativo'}`,
    blank: () => ({ id: uid('u'), name: '', role: 'garcom', pin: '', initials: '', active: true }),
    after: r => { r.initials = r.name.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase(); },
    canDelete: r => r.id !== App.state.userId || 'Você não pode excluir o próprio usuário.',
    validate: r => (!r.pin && r.pinH) || /^\d{4}$/.test(r.pin) || 'O PIN precisa ter 4 dígitos.',
    fields: [['name', 'Nome', 'text', { req: true }], ['role', 'Cargo (define o que a pessoa vê)', 'select', { opts: ROLE_OPTS }], ['pin', 'PIN de 4 dígitos', 'pin'], ['active', 'Acesso ativo', 'bool']] },
  { id: 'entregadores', group: 'Pessoas', name: 'Entregadores', icon: 'bike', list: () => DRIVERS,
    title: r => r.name, sub: r => `${r.status} · ★ ${r.rating}`, idKey: 'name',
    blank: () => ({ name: '', status: 'disponível', today: 0, rating: 5, avatar: '' }),
    after: r => { r.avatar = r.name.slice(0, 2).toUpperCase(); },
    fields: [['name', 'Nome', 'text', { req: true }], ['status', 'Situação', 'select', { opts: () => opt(['disponível', 'em rota', 'folga']) }], ['rating', 'Avaliação média', 'num']] },
  { id: 'gorjetas', group: 'Pessoas', name: 'Participantes da gorjeta', icon: 'trophy', roles: ['dono', 'gerente', 'financeiro'],
    list: () => TIPS.people.map((p, i) => ({ _id: String(i), name: p[0], role: p[1], w: p[2], h: p[3] })), commit: L => TIPS.people.splice(0, TIPS.people.length, ...L.map(r => [r.name, r.role, +r.w || 0, +r.h || 0])), idKey: '_id',
    title: r => r.name, sub: r => `${r.role} · ${r.w} pontos · ${r.h} h`, blank: () => ({ _id: uid('g'), name: '', role: '', w: 6, h: 0 }),
    fields: [['name', 'Nome', 'select', { opts: STAFF_OPTS }], ['role', 'Função', 'text'], ['w', 'Pontos da função', 'num'], ['h', 'Horas no período', 'num']] },

  /* ---------- Clientes e marketing ---------- */
  { id: 'clientes', group: 'Clientes e marketing', name: 'Clientes', icon: 'heart', list: () => CUSTOMERS,
    title: r => r.name, sub: r => `${r.tier} · ${r.visits} visitas · há ${r.last} dias`,
    blank: () => ({ id: uid('c'), name: '', tier: 'Bronze', visits: 0, spend: 0, last: 0, freq: 30, ltv: 0, nps: 0, channel: 'Salão', prefs: [], risk: 'baixo', pts: 0, phone: '', consent: true }),
    fields: [['name', 'Nome', 'text', { req: true }], ['phone', 'Celular', 'text'], ['tier', 'Nível', 'select', { opts: () => opt(TIERS.map(t => t.name)) }], ['channel', 'Canal principal', 'select', { opts: () => opt(['Salão', 'Delivery próprio', 'Retirada']) }],
      ['prefs', 'Preferências e restrições', 'tags'], ['pts', 'Pontos de fidelidade', 'num'], ['visits', 'Visitas', 'num'], ['spend', 'Gasto total', 'money'], ['last', 'Dias desde a última visita', 'num'], ['freq', 'Frequência média (dias)', 'num'],
      ['ltv', 'LTV estimado', 'money'], ['risk', 'Risco de abandono', 'select', { opts: () => opt(['baixo', 'médio', 'alto']) }], ['consent', 'Consentiu receber mensagens (LGPD)', 'bool']] },
  { id: 'planos', group: 'Clientes e marketing', name: 'Planos de fidelidade', icon: 'gift', list: () => TIERS,
    title: r => r.name, sub: r => `${r.price ? fmt.brl0(r.price) + '/mês' : 'gratuito'} · ${fmt.n(r.members)} membros`,
    blank: () => ({ id: uid('t'), name: '', price: 0, members: 0, perks: [], cost: .02 }),
    fields: [['name', 'Nome do plano', 'text', { req: true }], ['price', 'Mensalidade', 'money'], ['perks', 'Benefícios', 'tags'], ['members', 'Membros', 'num'], ['cost', 'Custo dos benefícios (% da receita)', 'pct']] },
  { id: 'campanhas', group: 'Clientes e marketing', name: 'Campanhas', icon: 'megaphone', list: () => CAMPAIGNS,
    title: r => r.name, sub: r => `${r.channel} · ${r.status}`,
    blank: () => ({ id: uid('cm'), name: '', seg: 'Todos', channel: 'WhatsApp', status: 'planejada', sent: 0, conv: 0, revenue: 0, incMargin: 0, cost: 0, control: true, note: '' }),
    fields: [['name', 'Nome', 'text', { req: true }], ['seg', 'Público', 'text'], ['channel', 'Canal', 'select', { opts: () => opt(['WhatsApp', 'E-mail', 'WhatsApp + e-mail', 'Instagram', 'Outdoor', 'SMS']) }], ['status', 'Situação', 'select', { opts: () => opt(['planejada', 'ativa', 'pausada', 'encerrada']) }],
      ['cost', 'Custo', 'money'], ['revenue', 'Receita atribuída', 'money'], ['incMargin', 'Margem incremental', 'money'], ['control', 'Usa grupo de controle', 'bool'], ['note', 'Observação', 'text']] },
  { id: 'eventos', group: 'Clientes e marketing', name: 'Eventos', icon: 'calendar', list: () => EVENTS,
    title: r => r.name, sub: r => `${r.date} · ${r.booked}/${r.cap}`,
    blank: () => ({ id: uid('e'), name: '', date: '', cap: 60, booked: 0, status: 'planejamento', recurring: '', tasks: 0, done: 0 }),
    fields: [['name', 'Nome do evento', 'text', { req: true }], ['date', 'Data', 'text', { hint: 'ex.: Qui · 13 nov' }], ['cap', 'Capacidade', 'num'], ['booked', 'Reservas', 'num'], ['status', 'Situação', 'text'], ['recurring', 'Recorrência', 'text'], ['tasks', 'Total de tarefas', 'num'], ['done', 'Tarefas concluídas', 'num']] },

  /* ---------- Financeiro ---------- */
  { id: 'pagar', group: 'Financeiro', name: 'Contas a pagar', icon: 'up', roles: ['dono', 'financeiro'], list: () => PAYABLES,
    title: r => r.name, sub: r => `${fmt.brl(r.value)} · ${r.due} · ${r.status}`,
    blank: () => ({ id: uid('cp'), name: '', due: '', value: 0, doc: false, cat: 'Fornecedores', status: 'aberto' }),
    fields: [['name', 'Descrição', 'text', { req: true }], ['value', 'Valor', 'money', { req: true }], ['due', 'Vencimento', 'text'], ['cat', 'Categoria', 'select', { opts: () => opt(['Fornecedores', 'Ocupação', 'Pessoal', 'Administrativo', 'Marketing', 'Impostos', 'Eventos']) }], ['doc', 'Nota fiscal anexada', 'bool'], ['status', 'Situação', 'select', { opts: () => opt(['aberto', 'pago']) }]] },
  { id: 'receber', group: 'Financeiro', name: 'Contas a receber', icon: 'down', roles: ['dono', 'financeiro'], list: () => FIN.receivables,
    title: r => r.name, sub: r => `${fmt.brl(r.value)} · ${r.due} · ${r.status}`,
    blank: () => ({ id: uid('cr'), name: '', due: '', value: 0, status: 'previsto' }),
    fields: [['name', 'Descrição', 'text', { req: true }], ['value', 'Valor', 'money', { req: true }], ['due', 'Previsão', 'text'], ['status', 'Situação', 'select', { opts: () => opt(['previsto', 'a cobrar', 'recebido']) }]] },
  { id: 'orcamento', group: 'Financeiro', name: 'Orçamento do mês', icon: 'target', roles: ['dono', 'financeiro'],
    list: () => FIN.budget.map((b, i) => ({ _id: String(i), cat: b[0], b: b[1], a: b[2] })), commit: L => FIN.budget.splice(0, FIN.budget.length, ...L.map(r => [r.cat, +r.b || 0, +r.a || 0])), idKey: '_id',
    title: r => r.cat, sub: r => `orçado ${fmt.brl0(r.b)} · realizado ${fmt.brl0(r.a)}`, blank: () => ({ _id: uid('o'), cat: '', b: 0, a: 0 }),
    fields: [['cat', 'Categoria', 'text', { req: true }], ['b', 'Orçado', 'money'], ['a', 'Realizado', 'money']] },
  { id: 'dre', group: 'Financeiro', name: 'Linhas do DRE (mês)', icon: 'file', roles: ['dono', 'financeiro'], list: () => DRE, idKey: 'k',
    title: r => r.k, sub: r => fmt.brl0(r.v), blank: () => ({ k: '', v: 0, lvl: 1, sum: false, hero: false }),
    after: () => { const rev = DRE[0] ? DRE[0].v : 0; const hero = DRE.find(d => d.hero); if (hero) TODAY.profitMonth = hero.v; if (FIN.revenue.length) FIN.revenue[FIN.revenue.length - 1] = rev; },
    fields: [['k', 'Conta', 'text', { req: true }], ['v', 'Valor (negativo para custos)', 'money'], ['lvl', 'Nível', 'select', { opts: () => [['0', 'Principal'], ['1', 'Subconta']] }], ['sum', 'É linha de subtotal', 'bool'], ['hero', 'É o lucro final', 'bool']] },
  { id: 'historico', group: 'Financeiro', name: 'Histórico mensal', icon: 'trend', roles: ['dono', 'financeiro'],
    list: () => FIN.months.map((m, i) => ({ _id: String(i), m, r: FIN.revenue[i], c: FIN.costs[i] })), idKey: '_id',
    commit: L => { FIN.months.splice(0, FIN.months.length, ...L.map(x => x.m)); FIN.revenue.splice(0, FIN.revenue.length, ...L.map(x => +x.r || 0)); FIN.costs.splice(0, FIN.costs.length, ...L.map(x => +x.c || 0)); FIN.profit.splice(0, FIN.profit.length, ...L.map(x => (+x.r || 0) - (+x.c || 0))); },
    title: r => r.m, sub: r => `receita ${fmt.k(r.r)} · custos ${fmt.k(r.c)}`, blank: () => ({ _id: uid('h'), m: '', r: 0, c: 0 }),
    fields: [['m', 'Mês (abreviado)', 'text', { req: true }], ['r', 'Receita', 'money'], ['c', 'Custos totais', 'money']] },

  /* ---------- Rotina e base da casa ---------- */
  { id: 'tarefas', group: 'Rotina e base da casa', name: 'Tarefas', icon: 'checkSq', list: () => TASKS,
    title: r => r.title, sub: r => `${r.owner} · ${r.due} · ${r.done ? 'concluída' : 'aberta'}`,
    blank: () => ({ id: uid('t'), title: '', owner: (STAFF[0] || {}).name || '', due: 'Hoje', prio: 'med', origin: 'Manual', evidence: 'Foto ou justificativa', done: false }),
    fields: [['title', 'Tarefa', 'text', { req: true }], ['owner', 'Responsável', 'select', { opts: STAFF_OPTS }], ['due', 'Prazo', 'text'], ['prio', 'Prioridade', 'select', { opts: () => [['crit', 'Crítica'], ['high', 'Alta'], ['med', 'Média'], ['low', 'Baixa']] }], ['evidence', 'Evidência exigida', 'text'], ['origin', 'Origem', 'text'], ['done', 'Concluída', 'bool']] },
  { id: 'checklists', group: 'Rotina e base da casa', name: 'Itens de checklist', icon: 'check',
    list: () => Object.entries(CHECKLISTS).flatMap(([k, arr]) => arr.map(c => ({ _id: k + ':' + c.t, list: k, t: c.t, done: c.done }))), idKey: '_id',
    commit: L => { Object.keys(CHECKLISTS).forEach(k => delete CHECKLISTS[k]); L.forEach(r => (CHECKLISTS[r.list] = CHECKLISTS[r.list] || []).push({ t: r.t, done: !!r.done })); ['abertura', 'turno', 'fechamento'].forEach(k => CHECKLISTS[k] = CHECKLISTS[k] || []); },
    title: r => r.t, sub: r => ({ abertura: 'Abertura', turno: 'Troca de turno', fechamento: 'Fechamento' }[r.list] || r.list), blank: () => ({ _id: uid('ck'), list: 'abertura', t: '', done: false }),
    fields: [['t', 'Item', 'text', { req: true }], ['list', 'Checklist', 'select', { opts: () => [['abertura', 'Abertura'], ['turno', 'Troca de turno'], ['fechamento', 'Fechamento']] }], ['done', 'Feito hoje', 'bool']] },
  { id: 'manual', group: 'Rotina e base da casa', name: 'Manual da casa', icon: 'library', list: () => MANUAL,
    title: r => r.title, sub: r => `${r.area} · ${r.version}`,
    blank: () => ({ id: uid('mn'), title: '', area: 'Cozinha', version: 'v1 · ' + new Date().toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }), body: '' }),
    before: (r, old) => { if (old && old.body !== r.body) { const n = (parseInt((old.version.match(/v(\d+)/) || [0, 0])[1]) || 0) + 1; r.version = `v${n} · ${new Date().toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })}`; } },
    fields: [['title', 'Título', 'text', { req: true }], ['area', 'Área', 'select', { opts: () => opt(['Cozinha', 'Salão', 'Bar', 'Financeiro', 'Delivery', 'Geral']) }], ['body', 'Procedimento (nova versão é criada ao alterar)', 'area']] },
  { id: 'comunicados', group: 'Rotina e base da casa', name: 'Comunicados', icon: 'megaphone', list: () => ANNOUNCEMENTS,
    title: r => r.title, sub: r => `${r.from} · ${r.reads}/${r.total} leram`,
    blank: () => ({ id: uid('n'), from: App.user().name, when: 'agora', title: '', body: '', reads: 0, total: STAFF.length }),
    fields: [['title', 'Título', 'text', { req: true }], ['body', 'Mensagem', 'area'], ['from', 'Assinado por', 'text']] },
  { id: 'automacoes', group: 'Rotina e base da casa', name: 'Automações', icon: 'workflow', list: () => AUTOMATIONS,
    title: r => r.trigger, sub: r => `${r.action} · ${r.on ? 'ativa' : 'desligada'}`,
    blank: () => ({ id: uid('au'), on: true, trigger: '', cond: 'Sempre', action: '', owner: 'Gerente', approval: true, runs: 0, icon: 'workflow' }),
    fields: [['trigger', 'Quando (gatilho)', 'text', { req: true }], ['cond', 'Se (condição)', 'text'], ['action', 'Então (ação)', 'text', { req: true }], ['owner', 'Responsável', 'text'], ['approval', 'Exige aprovação humana', 'bool'], ['on', 'Ativa', 'bool']] },
  { id: 'metas', group: 'Rotina e base da casa', name: 'Metas da casa', icon: 'target', idKey: 'name', list: () => GOALS,
    title: r => r.name, sub: r => `atual ${r.cur} · meta ${r.goal} ${r.unit}`,
    blank: () => ({ name: '', cur: 0, goal: 0, unit: '', invert: false }),
    fields: [['name', 'Meta', 'text', { req: true }], ['cur', 'Valor atual', 'num'], ['goal', 'Objetivo', 'num'], ['unit', 'Unidade', 'select', { opts: () => opt([['', 'nenhuma'], 'R$', '%', 'min']) }], ['invert', 'Quanto menor, melhor', 'bool']] },
  { id: 'unidades', group: 'Rotina e base da casa', name: 'Unidades', icon: 'pin', roles: ['dono'],
    list: () => CONFIG.units.map((u, i) => ({ _id: String(i), name: u })), commit: L => CONFIG.units.splice(0, CONFIG.units.length, ...L.map(x => x.name)), idKey: '_id',
    title: r => r.name, sub: r => r.name === CONFIG.unit ? 'unidade atual' : '', blank: () => ({ _id: uid('un'), name: '' }),
    canDelete: r => r.name !== CONFIG.unit || 'Troque a unidade atual em Configurações antes de excluir.',
    fields: [['name', 'Nome da unidade', 'text', { req: true }]] },
];

const ICON_CHOICES = ['utensils', 'leaf', 'flame', 'heart', 'coffee', 'wine', 'chef', 'bag', 'star', 'gift', 'box', 'trophy', 'sparkles', 'pin'];

/* ---------- Motor genérico ---------- */
const CRUD = {
  col: id => COLLECTIONS.find(c => c.id === id),
  allowed: c => !c.roles || c.roles.includes(App.state.role),
  key: c => c.idKey || 'id',
  field(f, val) {
    const [k, label, type, o = {}] = f;
    const id = 'f_' + k;
    const v = val == null ? '' : val;
    let input;
    if (type === 'bool') return `<label class="row between crud-bool" style="padding:8px 0"><span>${label}</span><input type="checkbox" id="${id}" ${val ? 'checked' : ''}><span class="toggle ${val ? 'on' : ''}" aria-hidden="true"></span></label>`;
    if (type === 'select') { const os = (typeof o.opts === 'function' ? o.opts() : o.opts) || []; input = `<select class="select" id="${id}">${os.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(v ?? '') ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select>`; }
    else if (type === 'area') input = `<textarea class="input" id="${id}" rows="4">${esc(v)}</textarea>`;
    else if (type === 'tags') input = `<input class="input" id="${id}" value="${esc((v || []).join(', '))}">`;
    else if (type === 'money') input = `<div class="pre-in"><span>R$</span><input class="input" id="${id}" type="number" step="0.01" inputmode="decimal" value="${esc(v)}"></div>`;
    else if (type === 'pct') input = `<div class="pre-in suf"><input class="input" id="${id}" type="number" step="0.1" inputmode="decimal" value="${v === '' ? '' : +(v * 100).toFixed(2)}"><span>%</span></div>`;
    else if (type === 'num') input = `<input class="input" id="${id}" type="number" step="any" inputmode="decimal" value="${esc(v)}">`;
    else if (type === 'pin') input = `<input class="input" id="${id}" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" value="${esc(v)}" placeholder="••••">`;
    else if (type === 'color') input = `<div class="row" style="gap:10px"><input type="color" id="${id}" value="${esc(v || '#7a55c9')}" class="color-in"><span class="muted" style="font-size:12px">toque para escolher</span></div>`;
    else if (type === 'icon') input = `<div class="icon-pick" id="${id}" data-v="${esc(v)}">${ICON_CHOICES.map(n => `<button type="button" data-ic="${n}" class="${n === v ? 'on' : ''}">${ic(n)}</button>`).join('')}</div>`;
    else input = `<input class="input" id="${id}" value="${esc(v)}" ${o.max ? `maxlength="${o.max}"` : ''}>`;
    return `<div class="field"><label for="${id}">${label}${o.req ? ' <span class="neg">*</span>' : ''}${o.hint ? ` <span class="muted">· ${o.hint}</span>` : ''}</label>${input}</div>`;
  },
  read(f, root) {
    const [k, , type] = f; const el = $('#f_' + k, root); if (!el) return undefined;
    if (type === 'bool') return el.checked;
    if (type === 'num' || type === 'money') return el.value === '' ? 0 : +el.value;
    if (type === 'pct') return el.value === '' ? 0 : +el.value / 100;
    if (type === 'tags') return el.value.split(',').map(s => s.trim()).filter(Boolean);
    if (type === 'icon') return el.dataset.v;
    if (k === 'lvl') return +el.value;
    if (type === 'select' && k === 'tier' && el.value === '') return null;
    return el.value.trim();
  },
  summary: (c, r) => c.fields.slice(0, 3).map(f => { const v = r[f[0]]; return Array.isArray(v) ? v.join(', ') : v; }).join(' · '),
  edit(colId, id) {
    const c = this.col(colId); if (!c) return;
    if (!this.allowed(c)) return App.toast('Sem permissão', `Seu cargo não altera ${c.name.toLowerCase()}.`, 'warn', 'lock');
    const L = c.list(); const isNew = id == null; const kk = this.key(c);
    const old = isNew ? null : L.find(r => String(r[kk]) === String(id));
    const rec = isNew ? c.blank() : { ...old };
    App.modal({ title: isNew ? `Novo · ${c.name.replace(/s$/, '').toLowerCase()}` : 'Editar', size: 'wide',
      body: `<div class="crud-form">${c.fields.map(f => this.field(f, rec[f[0]])).join('')}</div>`,
      foot: `${isNew ? '' : `<button class="btn ghost neg-t" id="crDel">${ic('x')} Excluir</button><button class="btn ghost" id="crDup">Duplicar</button>`}<span class="spacer"></span><button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="crOk">${isNew ? 'Criar' : 'Salvar alterações'}</button>`,
      onMount: m => {
        $$('.icon-pick button', m).forEach(b => b.onclick = () => { const p = b.parentElement; p.dataset.v = b.dataset.ic; $$('button', p).forEach(x => x.classList.toggle('on', x === b)); });
        $$('.crud-bool input', m).forEach(i => i.onchange = () => i.nextElementSibling.classList.toggle('on', i.checked));
        const first = $('.crud-form input, .crud-form select, .crud-form textarea', m); if (first && isNew) first.focus();
        $('#crOk', m).onclick = () => {
          const next = { ...rec };
          for (const f of c.fields) { const v = this.read(f, m); if (v !== undefined) next[f[0]] = v; }
          const miss = c.fields.find(f => f[3] && f[3].req && (next[f[0]] === '' || next[f[0]] == null));
          if (miss) return App.toast('Campo obrigatório', miss[1], 'warn', 'alert');
          if (c.validate) { const ok = c.validate(next); if (ok !== true) return App.toast('Verifique', ok, 'warn', 'alert'); }
          if (kk !== 'id' && kk !== '_id' && L.some(r => r !== old && String(r[kk]) === String(next[kk]))) return App.toast('Já existe um registro com esse nome', '', 'warn', 'alert');
          if (c.before) c.before(next, old);
          if (c.after && isNew) c.after(next);
          if (isNew) L.push(next); else Object.keys(next).forEach(k => old[k] = next[k]);
          if (c.commit) c.commit(L);
          if (c.after && !isNew) c.after(old);
          AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: isNew ? `Cadastro criado · ${esc(c.name)}` : `Cadastro alterado · ${esc(c.name)}`, obj: c.title(isNew ? next : old), why: 'Cadastros', before: isNew ? '—' : this.summary(c, rec), after: this.summary(c, next), ok: '—' });
          App.closeOverlay(); Store.save(); App.toast(isNew ? 'Criado' : 'Salvo', `${c.title(next)} · já aparece em todo o sistema`, 'pos', 'check'); App.rerender(); App.dock(); App.paintIsland();
        };
        const del = $('#crDel', m);
        if (del) del.onclick = () => {
          if (c.canDelete) { const ok = c.canDelete(old); if (ok !== true) return App.toast('Não é possível excluir', ok, 'warn', 'alert'); }
          App.closeOverlay();
          App.confirm({ title: 'Excluir registro', text: `Excluir <b>${esc(c.title(old))}</b>? A exclusão fica registrada na auditoria.`, ok: 'Excluir', kind: 'neg', onOk: () => {
            L.splice(L.indexOf(old), 1); if (c.commit) c.commit(L);
            AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: `Cadastro excluído · ${esc(c.name)}`, obj: c.title(old), why: 'Cadastros', before: this.summary(c, old), after: '—', ok: '—' });
            Store.save(); App.toast('Excluído', c.title(old), 'info', 'x'); App.rerender(); App.dock();
          } });
        };
        const dup = $('#crDup', m);
        if (dup) dup.onclick = () => { const copy = JSON.parse(JSON.stringify(old)); if (kk === 'id' || kk === '_id') copy[kk] = uid('d'); const nameKey = c.fields[0][0]; copy[nameKey] = (copy[nameKey] || '') + ' (cópia)'; L.push(copy); if (c.commit) c.commit(L); Store.save(); App.closeOverlay(); App.toast('Duplicado', c.title(copy), 'pos'); App.rerender(); };
      } });
  },
};

/* Botões de edição usados dentro das telas (só aparecem para quem pode editar) */
UI.canEdit = col => App.can('cadastros') && CRUD.allowed(CRUD.col(col));
UI.newBtn = (col, label, cls = '') => UI.canEdit(col) ? `<button class="btn ${cls}" data-action="crudNew" data-id="${col}">${ic('plus')} ${label}</button>` : '';
UI.editBtn = (col, id, label = 'Editar', cls = 'sm') => UI.canEdit(col) ? `<button class="btn ${cls}" data-action="crudEdit" data-id="${col}::${esc(String(id))}">${ic('sliders')} ${label}</button>` : '';
UI.manageBtn = (col, label = 'Gerenciar') => UI.canEdit(col) ? `<button class="btn sm ghost" data-action="admOpen" data-id="${col}">${ic('sliders')} ${label}</button>` : '';
App.actions.admOpen = (el, col) => { App.adm.col = col; App.adm.q = ''; App.closeOverlay(); App.go('cadastros'); };

App.adm = { col: 'produtos', q: '' };
App.register({
  id: 'cadastros', title: 'Cadastros', icon: 'file', desc: 'Criar, editar e excluir tudo do sistema, sem código',
  render() {
    const cols = COLLECTIONS.filter(c => CRUD.allowed(c));
    if (!cols.find(c => c.id === App.adm.col)) App.adm.col = cols[0].id;
    const c = CRUD.col(App.adm.col); const L = c.list(); const kk = CRUD.key(c);
    const q = App.adm.q.toLowerCase();
    const rows = q ? L.filter(r => (c.title(r) + ' ' + c.sub(r)).toLowerCase().includes(q)) : L;
    const groups = [...new Set(cols.map(x => x.group))];
    return `${UI.head({
      eyebrow: `${ic('file')} ${cols.length} tipos de cadastro · alterações valem na hora em todas as telas`,
      title: 'Cadastros <em>da casa</em>',
      sub: 'Tudo o que aparece no sistema é editável aqui: cardápio, mesas, insumos, fornecedores, equipe, acessos, clientes, planos, finanças, checklists e mais. Cada alteração vai para a auditoria.',
      actions: `<button class="btn" data-go="config">${ic('sliders')} Configurações</button><button class="btn primary" data-action="crudNew" data-id="${c.id}">${ic('plus')} Novo</button>`,
    })}
    <div class="adm">
      <div class="glass card adm-nav">
        <select class="select adm-sel" id="admSel">${groups.map(g => `<optgroup label="${g}">${cols.filter(x => x.group === g).map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)} (${x.list().length})</option>`).join('')}</optgroup>`).join('')}</select>
        <div class="adm-list">${groups.map(g => `<div class="adm-g">${g}</div>${cols.filter(x => x.group === g).map(x => `<button class="adm-i ${x.id === c.id ? 'on' : ''}" data-action="admCol" data-id="${x.id}">${ic(x.icon)}<span>${esc(x.name)}</span><em>${x.list().length}</em></button>`).join('')}`).join('')}</div>
      </div>
      <div class="glass card">
        <div class="card-h"><h3>${ic(c.icon)} ${esc(c.name)} <span class="sub">${L.length} registro(s)</span></h3>
          <div style="position:relative;flex:1;max-width:280px;min-width:160px"><input class="input" id="admQ" placeholder="Buscar…" value="${esc(App.adm.q)}" style="padding-left:38px;height:36px"><span style="position:absolute;left:12px;top:9px;color:var(--ink-3)">${ic('search')}</span></div></div>
        <div class="list">${rows.map(r => `<button class="li clickable adm-row" data-action="crudEdit" data-id="${c.id}::${esc(String(r[kk]))}"><div class="li-main"><div class="li-t">${esc(c.title(r)) || '<span class="muted">(sem nome)</span>'}</div><div class="li-s">${esc(c.sub(r))}</div></div>${ic('chevR')}</button>`).join('') || `<div class="empty"><span class="serif">Nada por aqui</span>${q ? 'Nenhum resultado para a busca.' : 'Toque em “Novo” para criar o primeiro.'}</div>`}</div>
      </div>
    </div>`;
  },
  mount(el) {
    $('#admSel', el).onchange = e => { App.adm.col = e.target.value; App.adm.q = ''; App.rerender(); };
    const q = $('#admQ', el); q.oninput = () => { App.adm.q = q.value; const p = q.selectionStart; App.rerender(); const n = $('#admQ'); n.focus(); n.setSelectionRange(p, p); };
  },
});
Object.assign(App.actions, {
  admCol: (el, id) => { App.adm.col = id; App.adm.q = ''; App.rerender(); },
  crudEdit: (el, v) => { const [col, id] = v.split('::'); CRUD.edit(col, id); },
  crudNew: (el, col) => CRUD.edit(col, null),
  dataImport: () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader();
      rd.onload = () => { try { const s = JSON.parse(rd.result); if (!s || !s.data) throw new Error('formato'); App.confirm({ title: 'Importar backup', text: `Substituir os dados deste aparelho pelo backup de <b>${new Date(s.savedAt).toLocaleString('pt-BR')}</b>?`, ok: 'Importar', onOk: () => { try { localStorage.setItem('lunor-os-data-v1', JSON.stringify(s)); } catch (e) { } location.reload(); } }); } catch (e) { App.toast('Arquivo inválido', 'Use um backup exportado pelo próprio sistema', 'neg', 'alert'); } };
      rd.readAsText(f); };
    inp.click();
  },
});
