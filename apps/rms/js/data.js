/* =========================================================================
   Base de dados de demonstração — uma única fonte de verdade em memória.
   Todos os módulos leem e escrevem aqui; cada evento relevante atualiza
   as áreas relacionadas (venda → estoque, caixa, CRM, indicadores).
   ========================================================================= */

const CONFIG = {
  system: 'LUNOR',
  restaurant: 'Restaurante Demo',
  unit: 'Centro',
  units: ['Centro', 'Jardins', 'Orla'],
  serviceFee: 0.10,
  targetCMV: 0.31,
  marginFloor: 0.55,
};

const _seed = { s: 42 };
function rnd() { _seed.s = (_seed.s * 16807) % 2147483647; return (_seed.s - 1) / 2147483646; }
function rint(a, b) { return Math.floor(a + rnd() * (b - a + 1)); }
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }

const ROLES = {
  dono:       { name: 'Dono',        user: 'Visão completa',        initials: 'GF', icon: 'trophy',   home: 'hoje',       desc: 'Lucro, caixa, riscos e decisões pendentes.' },
  gerente:    { name: 'Gerente',     user: 'Turno do jantar',       initials: 'MR', icon: 'zap',      home: 'turno',      desc: 'Prioridades do turno, exceções e equipe.' },
  garcom:     { name: 'Garçom',      user: 'Atendimento',           initials: 'LC', icon: 'utensils', home: 'atividades', desc: 'Atividades do dia, reservas, pedidos e conta.' },
  cozinha:    { name: 'Cozinha',     user: 'Chefe de praça',        initials: 'PA', icon: 'chef',     home: 'kds',        desc: 'Fila de preparo, praças e expedição.' },
  estoque:    { name: 'Estoque',     user: 'Compras e recebimento', initials: 'JS', icon: 'box',      home: 'estoque',    desc: 'Contagem, compras, cotação e recebimento.' },
  financeiro: { name: 'Financeiro',  user: 'Controladoria',         initials: 'AT', icon: 'wallet',   home: 'financeiro', desc: 'Caixa, conciliação, DRE e auditoria.' },
  hostess:    { name: 'Hostess',     user: 'Recepção',              initials: 'JP', icon: 'calendar', home: 'reservas',   desc: 'Reservas, fila de espera e recepção.' },
  bar:        { name: 'Bar',         user: 'Bartender',             initials: 'BF', icon: 'wine',     home: 'kds',        desc: 'Fila do bar, estoque de bebidas e PDV.' },
  caixa:      { name: 'Caixa',       user: 'Caixa 01',              initials: 'SB', icon: 'cash',     home: 'caixa',      desc: 'Abertura, cobranças, sangria e fechamento.' },
  entregador: { name: 'Entregador',  user: 'Delivery próprio',      initials: 'WD', icon: 'bike',     home: 'delivery',   desc: 'Entregas, rotas e confirmação.' },
  colab:      { name: 'Colaborador', user: 'Portal pessoal',        initials: 'TL', icon: 'user',     home: 'eu',         desc: 'Escala, comunicados, treinamento e checklist.' },
};

// Contas de acesso (PIN de demonstração: 1234 para todos)
const USERS = [
  { id: 'u0',  name: 'Gabriel',        role: 'dono',       pin: '1234', initials: 'GF' },
  { id: 'u1',  name: 'Marina Rocha',   role: 'gerente',    pin: '1234', initials: 'MR' },
  { id: 'u2',  name: 'Lucas Costa',    role: 'garcom',     pin: '1234', initials: 'LC' },
  { id: 'u3',  name: 'Bianca Souza',   role: 'garcom',     pin: '1234', initials: 'BS' },
  { id: 'u4',  name: 'Júlia Prado',    role: 'hostess',    pin: '1234', initials: 'JP' },
  { id: 'u5',  name: 'Paulo Andrade',  role: 'cozinha',    pin: '1234', initials: 'PA' },
  { id: 'u6',  name: 'Camila Freitas', role: 'cozinha',    pin: '1234', initials: 'CF' },
  { id: 'u7',  name: 'Bruno Ferraz',   role: 'bar',        pin: '1234', initials: 'BF' },
  { id: 'u8',  name: 'Sérgio Batista', role: 'caixa',      pin: '1234', initials: 'SB' },
  { id: 'u9',  name: 'João Silva',     role: 'estoque',    pin: '1234', initials: 'JS' },
  { id: 'u10', name: 'Ana Teixeira',   role: 'financeiro', pin: '1234', initials: 'AT' },
  { id: 'u11', name: 'Wesley Dias',    role: 'entregador', pin: '1234', initials: 'WD' },
  { id: 'u12', name: 'Thiago Lima',    role: 'colab',      pin: '1234', initials: 'TL' },
];

const STATIONS = {
  quente: { name: 'Quente', color: '#ff8a5b' },
  fria:   { name: 'Fria',   color: '#7fd1c7' },
  bar:    { name: 'Bar',    color: '#b59bff' },
  doce:   { name: 'Sobremesa', color: '#ff9fc0' },
  forno:  { name: 'Forno',  color: '#ffc069' },
};

const CATEGORIES = [
  { id: 'entradas', name: 'Entradas', icon: 'leaf', color: '#3f9b7a' },
  { id: 'principais', name: 'Principais', icon: 'utensils', color: '#c2563a' },
  { id: 'massas', name: 'Massas & Arroz', icon: 'flame', color: '#c98a2b' },
  { id: 'sobremesas', name: 'Sobremesas', icon: 'heart', color: '#c25a86' },
  { id: 'bebidas', name: 'Bebidas', icon: 'coffee', color: '#4f74c9' },
  { id: 'drinks', name: 'Drinks & Vinhos', icon: 'wine', color: '#7a55c9' },
];

// preço, custo (ficha técnica), vendidos nos últimos 30 dias, praça, tempo de preparo (min)
const PRODUCTS = [
  { id: 'p1',  cat: 'entradas',   name: 'Burrata com tomates assados', price: 58, cost: 19.4, sold: 312, st: 'fria',   prep: 6,  key: '1', allergens: ['lactose'], pitch: 'Burrata cremosa, tomates confitados por 3h e pesto da casa. Ótima para dividir — harmoniza com o Sauvignon Blanc.' },
  { id: 'p2',  cat: 'entradas',   name: 'Croquetas de jamón (6)',      price: 42, cost: 11.2, sold: 448, st: 'quente', prep: 8,  key: '2', allergens: ['glúten', 'lactose'], pitch: 'Receita espanhola, crocante por fora e cremosa por dentro. Entrada mais pedida da casa.' },
  { id: 'p3',  cat: 'entradas',   name: 'Ceviche de peixe branco',     price: 54, cost: 22.8, sold: 186, st: 'fria',   prep: 7,  key: '3', allergens: ['peixe'], pitch: 'Peixe do dia curado no leite de tigre, milho tostado e batata-doce.' },
  { id: 'p4',  cat: 'entradas',   name: 'Pão de fermentação natural',  price: 18, cost: 3.1,  sold: 520, st: 'forno',  prep: 4,  key: '4', allergens: ['glúten'], pitch: 'Fermentação de 36h, servido com manteiga de ervas.' },
  { id: 'p5',  cat: 'principais', name: 'Polvo grelhado',              price: 129, cost: 61.5, sold: 204, st: 'quente', prep: 16, key: '5', allergens: ['molusco'], pitch: 'Polvo cozido lentamente e finalizado na brasa, batatas ao murro e páprica defumada.' },
  { id: 'p6',  cat: 'principais', name: 'Bife de chorizo 300g',        price: 112, cost: 44.0, sold: 366, st: 'quente', prep: 18, key: '6', allergens: [], pitch: 'Corte argentino com 21 dias de maturação, chimichurri e batatas rústicas.' },
  { id: 'p7',  cat: 'principais', name: 'Salmão em crosta de ervas',   price: 98, cost: 37.9, sold: 241, st: 'quente', prep: 14, key: '7', allergens: ['peixe'], pitch: 'Salmão com crosta de ervas frescas e purê de couve-flor.' },
  { id: 'p8',  cat: 'principais', name: 'Frango orgânico assado',      price: 74, cost: 21.6, sold: 158, st: 'forno',  prep: 15, key: '8', allergens: [], pitch: 'Meio frango orgânico marinado por 24h, legumes da estação.' },
  { id: 'p9',  cat: 'massas',     name: 'Paella marinera (2 pessoas)', price: 189, cost: 72.0, sold: 274, st: 'quente', prep: 28, key: '9', allergens: ['crustáceo', 'molusco'], pitch: 'Arroz bomba, açafrão, camarões, lulas e mexilhões. Feita na hora: avise que leva cerca de 30 min.' },
  { id: 'p10', cat: 'massas',     name: 'Risoto de cogumelos',         price: 86, cost: 24.1, sold: 302, st: 'quente', prep: 17, key: '0', allergens: ['lactose'], pitch: 'Arbóreo com mix de cogumelos frescos e secos, finalizado com parmesão 18 meses.' },
  { id: 'p11', cat: 'massas',     name: 'Tagliatelle ao ragu',         price: 79, cost: 19.8, sold: 389, allergens: ['glúten'], st: 'quente', prep: 12, pitch: 'Massa fresca da casa com ragu de costela cozido por 8h.' },
  { id: 'p12', cat: 'massas',     name: 'Arroz negro com lula',        price: 94, cost: 41.3, sold: 92, allergens: ['molusco'], st: 'quente', prep: 22, pitch: 'Arroz na tinta de lula, aioli de alho assado.' },
  { id: 'p13', cat: 'sobremesas', name: 'Churros com doce de leite',   price: 32, cost: 6.4,  sold: 410, allergens: ['glúten', 'lactose'], st: 'doce', prep: 6, pitch: 'Churros feitos na hora, canela e doce de leite argentino para mergulhar.' },
  { id: 'p14', cat: 'sobremesas', name: 'Cheesecake basco',            price: 38, cost: 9.9,  sold: 296, allergens: ['lactose', 'ovo'], st: 'doce', prep: 3, pitch: 'Cremoso no centro, caramelizado por fora. Servido com frutas vermelhas.' },
  { id: 'p15', cat: 'sobremesas', name: 'Petit gâteau',                price: 36, cost: 13.8, sold: 118, allergens: ['glúten', 'lactose', 'ovo'], st: 'doce', prep: 9, pitch: 'Chocolate 70% com sorvete de baunilha de Madagascar.' },
  { id: 'p16', cat: 'bebidas',    name: 'Água com gás',                price: 9, cost: 2.1,   sold: 860, allergens: [], st: 'bar', prep: 1, pitch: '' },
  { id: 'p17', cat: 'bebidas',    name: 'Suco natural',                price: 16, cost: 4.2,  sold: 530, allergens: [], st: 'bar', prep: 3, pitch: 'Laranja, abacaxi com hortelã ou limonada siciliana.' },
  { id: 'p18', cat: 'bebidas',    name: 'Café espresso',               price: 9, cost: 1.4,   sold: 640, allergens: [], st: 'bar', prep: 2, pitch: '' },
  { id: 'p19', cat: 'drinks',     name: 'Sangria da casa (jarra)',     price: 96, cost: 27.0, sold: 228, allergens: [], st: 'bar', prep: 5, pitch: 'Vinho tinto, frutas frescas e um toque de canela. Serve 4 taças.' },
  { id: 'p20', cat: 'drinks',     name: 'Gin tônica',                  price: 42, cost: 10.5, sold: 344, allergens: [], st: 'bar', prep: 3, pitch: 'Gin nacional premium, tônica artesanal e especiarias.' },
  { id: 'p21', cat: 'drinks',     name: 'Taça Sauvignon Blanc',        price: 38, cost: 14.2, sold: 262, allergens: ['sulfito'], st: 'bar', prep: 1, pitch: 'Fresco e cítrico. Combina com burrata e ceviche.' },
  { id: 'p22', cat: 'drinks',     name: 'Taça Malbec reserva',         price: 44, cost: 17.9, sold: 198, allergens: ['sulfito'], st: 'bar', prep: 1, pitch: 'Encorpado, ideal para o bife de chorizo.' },
  { id: 'p23', cat: 'drinks',     name: 'Clericot',                    price: 46, cost: 21.4, sold: 74, allergens: ['sulfito'], st: 'bar', prep: 4, pitch: '' },
  { id: 'p24', cat: 'principais', name: 'Hambúrguer da casa',          price: 62, cost: 23.9, sold: 351, allergens: ['glúten', 'lactose'], st: 'quente', prep: 13, pitch: 'Blend de 180g, queijo canastra e cebola caramelizada.' },
];
PRODUCTS.forEach(p => { p.on = true; });
PRODUCTS.find(p => p.id === 'p12').on = false; // pausado por falta de tinta de lula

const STAFF = [
  { id: 's1',  name: 'Marina Rocha',     role: 'Gerente',        team: 'Gestão',  present: true,  since: '2021', train: 100, avatar: 'MR' },
  { id: 's2',  name: 'Lucas Costa',      role: 'Garçom',         team: 'Salão',   present: true,  since: '2023', train: 92,  avatar: 'LC' },
  { id: 's3',  name: 'Bianca Souza',     role: 'Garçonete',      team: 'Salão',   present: true,  since: '2024', train: 78,  avatar: 'BS' },
  { id: 's4',  name: 'Rafael Nunes',     role: 'Garçom',         team: 'Salão',   present: false, since: '2025', train: 41,  avatar: 'RN', absent: 'Atestado médico' },
  { id: 's5',  name: 'Júlia Prado',      role: 'Hostess',        team: 'Salão',   present: true,  since: '2024', train: 88,  avatar: 'JP' },
  { id: 's6',  name: 'Paulo Andrade',    role: 'Chefe de cozinha', team: 'Cozinha', present: true, since: '2019', train: 100, avatar: 'PA' },
  { id: 's7',  name: 'Camila Freitas',   role: 'Cozinheira',     team: 'Cozinha', present: true,  since: '2022', train: 95,  avatar: 'CF' },
  { id: 's8',  name: 'Diego Martins',    role: 'Cozinheiro',     team: 'Cozinha', present: true,  since: '2025', train: 63,  avatar: 'DM' },
  { id: 's9',  name: 'Thiago Lima',      role: 'Auxiliar',       team: 'Cozinha', present: true,  since: '2026', train: 22,  avatar: 'TL', onboarding: true },
  { id: 's10', name: 'Renata Alves',     role: 'Confeiteira',    team: 'Cozinha', present: true,  since: '2023', train: 90,  avatar: 'RA' },
  { id: 's11', name: 'Bruno Ferraz',     role: 'Bartender',      team: 'Bar',     present: true,  since: '2022', train: 97,  avatar: 'BF' },
  { id: 's12', name: 'João Silva',       role: 'Estoquista',     team: 'Apoio',   present: true,  since: '2023', train: 85,  avatar: 'JS' },
  { id: 's13', name: 'Ana Teixeira',     role: 'Financeiro',     team: 'Gestão',  present: true,  since: '2020', train: 100, avatar: 'AT' },
  { id: 's14', name: 'Sérgio Batista',   role: 'Caixa',          team: 'Salão',   present: true,  since: '2024', train: 81,  avatar: 'SB' },
];

// Mapa do salão
const AREAS = [
  { id: 'salao', name: 'Salão principal' },
  { id: 'varanda', name: 'Varanda' },
  { id: 'bar', name: 'Bar & balcão' },
  { id: 'privativo', name: 'Sala privativa' },
];
const TABLES = [];
(function buildTables() {
  const states = ['ocupada', 'ocupada', 'ocupada', 'livre', 'conta', 'reservada', 'ocupada', 'livre', 'limpeza'];
  const waiters = ['Lucas', 'Bianca', 'Lucas', 'Bianca', 'Júlia'];
  let n = 1;
  const spec = [['salao', 12], ['varanda', 6], ['bar', 5], ['privativo', 2]];
  spec.forEach(([area, count]) => {
    for (let i = 0; i < count; i++) {
      const status = pick(states);
      const seats = area === 'bar' ? 2 : area === 'privativo' ? 10 : pick([2, 4, 4, 6]);
      const t = { id: 'm' + n, num: n, area, seats, status, guests: 0, minutes: 0, total: 0, waiter: pick(waiters), round: area === 'bar' || (area === 'varanda' && i % 2 === 0), lastService: 0 };
      if (status === 'ocupada' || status === 'conta') {
        t.guests = Math.max(1, seats - rint(0, 2));
        t.minutes = rint(12, 105);
        t.total = rint(90, 780);
        t.lastService = rint(2, 26);
      }
      if (status === 'reservada') t.reservation = pick(['20:30', '21:00', '21:15', '21:30']);
      TABLES.push(t);
      n++;
    }
  });
  // mesa sem atendimento: exceção que o gerente precisa ver
  const late = TABLES.find(t => t.status === 'ocupada' && t.area === 'salao');
  if (late) { late.lastService = 24; late.status = 'atencao'; late.note = 'Sem atendimento há 24 min'; }
})();

const WAITLIST = [
  { id: 'w1', name: 'Fernanda M.', size: 4, since: 12, phone: '•••• 4412', pref: 'Varanda' },
  { id: 'w2', name: 'Carlos & Bia', size: 2, since: 7, phone: '•••• 9081', pref: 'Qualquer' },
  { id: 'w3', name: 'Família Okada', size: 6, since: 3, phone: '•••• 2230', pref: 'Salão', note: 'Cadeirão' },
];

const RESERVATIONS = [
  { id: 'r1', time: '20:30', name: 'Henrique Vasconcelos', size: 4, status: 'confirmada', tier: 'Ouro', note: 'Aniversário — sobremesa cortesia' },
  { id: 'r2', time: '21:00', name: 'Patrícia Lemos', size: 2, status: 'confirmada', tier: 'Platina', note: 'Restrição: sem glúten' },
  { id: 'r3', time: '21:00', name: 'Grupo Atlas', size: 10, status: 'sinal pago', tier: null, note: 'Sala privativa · menu fechado' },
  { id: 'r4', time: '21:15', name: 'Rodrigo Pires', size: 3, status: 'pendente', tier: 'Prata', note: '2 no-shows anteriores' },
  { id: 'r5', time: '21:30', name: 'Isabela Cruz', size: 2, status: 'confirmada', tier: null, note: '' },
];

// Pedidos na cozinha (KDS). started = minutos atrás.
const ORDERS = [];
let ORDER_SEQ = 2140;
function makeOrder(origin, ref, items, agoMin, extra = {}) {
  const o = {
    id: 'o' + (ORDER_SEQ = Math.max(ORDER_SEQ, ...ORDERS.map(x => +String(x.code).slice(1) || 0)) + 1) + Math.random().toString(36).slice(2, 6), code: '#' + ORDER_SEQ, origin, ref,
    createdAt: Date.now() - agoMin * 60000,
    items: items.map(([pid, q, note]) => ({ pid, q, note: note || '', done: false })),
    status: 'novo', ...extra,
  };
  o.promise = Math.max(...o.items.map(i => PRODUCTS.find(p => p.id === i.pid).prep)) + 4;
  ORDERS.push(o);
  return o;
}
makeOrder('Salão', 'Mesa 4', [['p6', 2, 'ao ponto'], ['p11', 1], ['p4', 1]], 21, { status: 'preparo' });
makeOrder('Delivery próprio', 'Entrega · Ana P.', [['p24', 2, 'sem cebola'], ['p13', 1]], 17, { status: 'preparo' });
makeOrder('Salão', 'Mesa 9', [['p9', 1], ['p1', 1]], 26, { status: 'preparo' });
makeOrder('Retirada', 'Balcão · Leo', [['p10', 1], ['p17', 2]], 9, { status: 'preparo' });
makeOrder('Salão', 'Mesa 12', [['p2', 2], ['p3', 1], ['p21', 2]], 6);
makeOrder('Delivery próprio', 'Entrega · Marcos', [['p7', 1], ['p14', 1]], 4);
makeOrder('Salão', 'Mesa 15', [['p5', 1], ['p8', 1], ['p22', 1]], 3);
makeOrder('QR Mesa', 'Mesa 18', [['p19', 1], ['p2', 1]], 1);

// Estoque
const INVENTORY = [
  { id: 'i1',  name: 'Polvo congelado',       unit: 'kg', qty: 6.2,  min: 8,   max: 25,  cost: 118.0, daily: 2.4, cat: 'Pescados',  lot: 'L-2290', exp: 40, theo: 6.2, phys: null, supplier: 'Mar Azul Pescados' },
  { id: 'i2',  name: 'Camarão 31/40',         unit: 'kg', qty: 9.8,  min: 6,   max: 20,  cost: 89.0,  daily: 1.9, cat: 'Pescados',  lot: 'L-2301', exp: 32, theo: 9.8, phys: null, supplier: 'Mar Azul Pescados' },
  { id: 'i3',  name: 'Bife de chorizo (peça)',unit: 'kg', qty: 14.5, min: 10,  max: 35,  cost: 96.0,  daily: 3.8, cat: 'Carnes',    lot: 'L-8812', exp: 6,  theo: 16.1, phys: 14.5, supplier: 'Frigorífico Pampa' },
  { id: 'i4',  name: 'Salmão fresco',         unit: 'kg', qty: 4.1,  min: 5,   max: 14,  cost: 74.0,  daily: 2.2, cat: 'Pescados',  lot: 'L-3320', exp: 2,  theo: 4.1, phys: null, supplier: 'Mar Azul Pescados' },
  { id: 'i5',  name: 'Arroz bomba',           unit: 'kg', qty: 22,   min: 10,  max: 40,  cost: 38.0,  daily: 1.6, cat: 'Secos',     lot: 'L-0921', exp: 280, theo: 22, phys: null, supplier: 'Empório Ibérico' },
  { id: 'i6',  name: 'Açafrão em pistilo',    unit: 'g',  qty: 18,   min: 20,  max: 80,  cost: 9.8,   daily: 3.2, cat: 'Secos',     lot: 'L-0110', exp: 400, theo: 18, phys: null, supplier: 'Empório Ibérico' },
  { id: 'i7',  name: 'Burrata 200g',          unit: 'un', qty: 14,   min: 12,  max: 40,  cost: 14.5,  daily: 10,  cat: 'Laticínios',lot: 'L-5521', exp: 3,  theo: 14, phys: null, supplier: 'Laticínios Serra' },
  { id: 'i8',  name: 'Parmesão 18 meses',     unit: 'kg', qty: 3.4,  min: 2,   max: 8,   cost: 142.0, daily: 0.35,cat: 'Laticínios',lot: 'L-5490', exp: 60, theo: 3.4, phys: null, supplier: 'Laticínios Serra' },
  { id: 'i9',  name: 'Cogumelos frescos mix', unit: 'kg', qty: 2.1,  min: 3,   max: 8,   cost: 64.0,  daily: 1.3, cat: 'Hortifruti',lot: 'L-7702', exp: 2,  theo: 2.9, phys: 2.1, supplier: 'Horta Viva' },
  { id: 'i10', name: 'Tomate italiano',       unit: 'kg', qty: 11,   min: 8,   max: 25,  cost: 9.5,   daily: 4.5, cat: 'Hortifruti',lot: 'L-7710', exp: 4,  theo: 11, phys: null, supplier: 'Horta Viva' },
  { id: 'i11', name: 'Tinta de lula',         unit: 'un', qty: 0,    min: 6,   max: 20,  cost: 22.0,  daily: 1.1, cat: 'Secos',     lot: '—',      exp: 0,  theo: 0, phys: 0, supplier: 'Empório Ibérico' },
  { id: 'i12', name: 'Gin premium',           unit: 'gf', qty: 9,    min: 6,   max: 24,  cost: 118.0, daily: 1.2, cat: 'Bebidas',   lot: 'L-6601', exp: 900, theo: 10.4, phys: 9, supplier: 'Distribuidora Malte' },
  { id: 'i13', name: 'Vinho Malbec reserva',  unit: 'gf', qty: 31,   min: 18,  max: 60,  cost: 71.0,  daily: 3.1, cat: 'Bebidas',   lot: 'L-6611', exp: 900, theo: 31, phys: null, supplier: 'Distribuidora Malte' },
  { id: 'i14', name: 'Embalagem delivery G',  unit: 'un', qty: 140,  min: 200, max: 800, cost: 1.9,   daily: 38,  cat: 'Embalagens',lot: '—',      exp: 999, theo: 140, phys: null, supplier: 'Embalagens Sul' },
  { id: 'i15', name: 'Doce de leite',         unit: 'kg', qty: 5.5,  min: 3,   max: 12,  cost: 32.0,  daily: 0.6, cat: 'Laticínios',lot: 'L-5530', exp: 45, theo: 5.5, phys: null, supplier: 'Laticínios Serra' },
  { id: 'i16', name: 'Farinha 00',            unit: 'kg', qty: 28,   min: 15,  max: 60,  cost: 7.2,   daily: 3.4, cat: 'Secos',     lot: 'L-0950', exp: 120, theo: 28, phys: null, supplier: 'Empório Ibérico' },
];

const SUPPLIERS = [
  { id: 'f1', name: 'Mar Azul Pescados',   score: 86, onTime: 0.91, divergence: 0.04, lead: 1, cat: 'Pescados' },
  { id: 'f2', name: 'Frigorífico Pampa',   score: 92, onTime: 0.96, divergence: 0.02, lead: 2, cat: 'Carnes' },
  { id: 'f3', name: 'Horta Viva',          score: 78, onTime: 0.84, divergence: 0.08, lead: 1, cat: 'Hortifruti' },
  { id: 'f4', name: 'Laticínios Serra',    score: 88, onTime: 0.93, divergence: 0.03, lead: 2, cat: 'Laticínios' },
  { id: 'f5', name: 'Empório Ibérico',     score: 81, onTime: 0.88, divergence: 0.05, lead: 4, cat: 'Secos' },
  { id: 'f6', name: 'Distribuidora Malte', score: 90, onTime: 0.95, divergence: 0.01, lead: 3, cat: 'Bebidas' },
  { id: 'f7', name: 'Oceano Frutos do Mar',score: 83, onTime: 0.89, divergence: 0.03, lead: 1, cat: 'Pescados' },
];

const QUOTES = {
  i1: [
    { supplier: 'Mar Azul Pescados',    price: 118.0, lead: 1, cond: '28 dias', freight: 0,  quality: 4.6 },
    { supplier: 'Oceano Frutos do Mar', price: 109.5, lead: 1, cond: '14 dias', freight: 35, quality: 4.3 },
    { supplier: 'Pescados do Porto',    price: 112.0, lead: 2, cond: '21 dias', freight: 0,  quality: 4.5 },
  ],
};

const PRICE_HISTORY = { i1: [98, 99, 101, 100, 104, 103, 106, 109, 108, 112, 113, 118] };

// Financeiro
const CHANNELS = [
  { id: 'salao',    name: 'Salão',            share: 0.58, ticket: 168, orders: 1890, fee: 0.0,  pay: 0.021, pack: 0,   delivery: 0,   discount: 0.01 },
  { id: 'proprio',  name: 'Delivery próprio', share: 0.30, ticket: 104, orders: 1700,  fee: 0.0,  pay: 0.025, pack: 3.8, delivery: 6.5, discount: 0.03 },
  { id: 'retirada', name: 'Retirada',         share: 0.12, ticket: 81,  orders: 760,  fee: 0.0,  pay: 0.022, pack: 1.9, delivery: 0,   discount: 0.0 },
];

const CASHFLOW = (function () {
  const days = [];
  let bal = 84200;
  const today = new Date();
  for (let i = -6; i <= 21; i++) {
    const d = new Date(today); d.setDate(d.getDate() + i);
    const dow = d.getDay();
    const base = [0.75, 0.55, 0.7, 0.8, 1.0, 1.35, 1.25][dow];
    const inflow = Math.round(23000 * base * (0.92 + rnd() * 0.16));
    let outflow = Math.round(16500 * (0.85 + rnd() * 0.3));
    let note = '';
    if (d.getDate() === 5) { outflow += 68000; note = 'Folha de pagamento'; }
    if (d.getDate() === 10) { outflow += 18500; note = 'Aluguel'; }
    if (d.getDate() === 20) { outflow += 24800; note = 'Impostos (DAS)'; }
    if (i === 9) { outflow += 31200; note = 'Fornecedores — lote mensal'; }
    bal += inflow - outflow;
    days.push({ date: d, inflow, outflow, bal, real: i <= 0, note, k: Math.max(0, i) });
  }
  // ancora o saldo de hoje no saldo bancário conciliado
  const off = 84200 - days[6].bal;
  days.forEach(d => { d.bal += off; d.lo = Math.round(d.bal * (1 - 0.012 * d.k)); d.hi = Math.round(d.bal * (1 + 0.01 * d.k)); });
  return days;
})();

const DRE = [
  { k: 'Receita bruta', v: 612400, lvl: 0 },
  { k: '(−) Impostos sobre vendas', v: -36744, lvl: 1 },
  { k: '(−) Taxas de canais e meios de pagamento', v: -41870, lvl: 1 },
  { k: '= Receita líquida', v: 533786, lvl: 0, sum: true },
  { k: '(−) CMV', v: -194300, lvl: 1 },
  { k: '(−) Desperdício e perdas', v: -9180, lvl: 1 },
  { k: '= Margem bruta', v: 330306, lvl: 0, sum: true },
  { k: '(−) Pessoal e encargos', v: -148900, lvl: 1 },
  { k: '(−) Ocupação (aluguel, energia, gás)', v: -52300, lvl: 1 },
  { k: '(−) Marketing e fidelidade', v: -14600, lvl: 1 },
  { k: '(−) Administrativas e sistemas', v: -18400, lvl: 1 },
  { k: '= Lucro operacional (EBITDA)', v: 96106, lvl: 0, sum: true, hero: true },
];

const RECON = [
  { src: 'Cielo · crédito', expected: 18420.50, received: 18420.50, status: 'ok' },
  { src: 'Cielo · débito', expected: 9310.20, received: 9310.20, status: 'ok' },
  { src: 'Pix (Banco)', expected: 12880.00, received: 12880.00, status: 'ok' },
  { src: 'Rede · crédito (D+30)', expected: 21460.00, received: 20912.40, status: 'div', note: 'Tarifa de antecipação não prevista: R$ 547,60' },
  { src: 'Stone · voucher', expected: 3120.00, received: 0, status: 'pend', note: 'Previsto para D+30' },
];

const PAYABLES = [
  { id: 'cp1', name: 'Frigorífico Pampa', due: 'Hoje', value: 8420, doc: true, cat: 'Fornecedores' },
  { id: 'cp2', name: 'Energia elétrica', due: 'Amanhã', value: 6180, doc: true, cat: 'Ocupação' },
  { id: 'cp3', name: 'Horta Viva', due: 'Em 2 dias', value: 2310, doc: false, cat: 'Fornecedores' },
  { id: 'cp4', name: 'Gás GLP', due: 'Em 4 dias', value: 1980, doc: true, cat: 'Ocupação' },
  { id: 'cp5', name: 'Empório Ibérico', due: 'Em 6 dias', value: 5640, doc: true, cat: 'Fornecedores' },
];

// Clientes / CRM
const CUSTOMERS = [
  { id: 'c1', name: 'Patrícia Lemos',       tier: 'Platina', visits: 48, spend: 14820, last: 3,  freq: 7,  ltv: 21400, nps: 10, channel: 'Salão',  prefs: ['Sem glúten', 'Mesa varanda', 'Sauvignon Blanc'], risk: 'baixo', pts: 4820 },
  { id: 'c2', name: 'Henrique Vasconcelos', tier: 'Ouro',    visits: 31, spend: 8960,  last: 9,  freq: 12, ltv: 12100, nps: 9,  channel: 'Salão',  prefs: ['Bife ao ponto', 'Malbec'], risk: 'baixo', pts: 2310 },
  { id: 'c3', name: 'Rodrigo Pires',        tier: 'Prata',   visits: 14, spend: 3120,  last: 41, freq: 18, ltv: 3900,  nps: 6,  channel: 'Delivery próprio',  prefs: ['Hambúrguer'], risk: 'alto', pts: 640 },
  { id: 'c4', name: 'Marcela Duarte',       tier: 'Ouro',    visits: 26, spend: 7340,  last: 52, freq: 10, ltv: 9100,  nps: 8,  channel: 'Salão',  prefs: ['Paella', 'Sangria'], risk: 'alto', pts: 1980 },
  { id: 'c5', name: 'Felipe Antunes',       tier: 'Bronze',  visits: 6,  spend: 980,   last: 12, freq: 20, ltv: 1400,  nps: 9,  channel: 'Delivery próprio', prefs: ['Risoto'], risk: 'médio', pts: 210 },
  { id: 'c6', name: 'Lívia Moraes',         tier: 'Prata',   visits: 18, spend: 4210,  last: 6,  freq: 14, ltv: 5600,  nps: 10, channel: 'Salão',  prefs: ['Vegetariana', 'Burrata'], risk: 'baixo', pts: 890 },
  { id: 'c7', name: 'Gustavo Reis',         tier: 'Bronze',  visits: 4,  spend: 610,   last: 63, freq: 25, ltv: 700,   nps: 4,  channel: 'Delivery próprio',  prefs: [], risk: 'alto', pts: 90, complaint: 'Pedido atrasado em 28/10' },
  { id: 'c8', name: 'Carolina Viana',       tier: 'Platina', visits: 55, spend: 17900, last: 1,  freq: 6,  ltv: 25800, nps: 10, channel: 'Salão',  prefs: ['Polvo', 'Champanhe', 'Aniversário 14/11'], risk: 'baixo', pts: 6120 },
  { id: 'c9', name: 'André Lacerda',        tier: 'Ouro',    visits: 22, spend: 6480,  last: 19, freq: 11, ltv: 7900,  nps: 7,  channel: 'Retirada', prefs: ['Tagliatelle'], risk: 'médio', pts: 1520 },
  { id: 'c10',name: 'Sofia Ramalho',        tier: 'Prata',   visits: 12, spend: 2790,  last: 27, freq: 16, ltv: 3300,  nps: 8,  channel: 'Delivery próprio', prefs: ['Churros'], risk: 'médio', pts: 470 },
];

const TIERS = [
  { id: 'bronze',  name: 'Bronze',  price: 0,   members: 1840, perks: ['1 ponto a cada R$ 1', 'Bônus de aniversário'], cost: 0.012 },
  { id: 'prata',   name: 'Prata',   price: 29,  members: 412,  perks: ['1,5x pontos', 'Sobremesa mensal', 'Reserva prioritária'], cost: 0.028 },
  { id: 'ouro',    name: 'Ouro',    price: 69,  members: 168,  perks: ['2x pontos', 'Entrada mensal', 'Eventos exclusivos', 'Sem taxa de rolha'], cost: 0.041 },
  { id: 'platina', name: 'Platina', price: 149, members: 54,   perks: ['3x pontos', 'Jantar do chef trimestral', 'Mesa garantida', 'Concierge'], cost: 0.058 },
];

const CAMPAIGNS = [
  { id: 'cm1', name: 'Volta pra casa — inativos 45+ dias', seg: 'Inativos', channel: 'WhatsApp', status: 'ativa', sent: 620, conv: 0.084, revenue: 9420, incMargin: 3810, cost: 1240, control: true },
  { id: 'cm2', name: 'Aniversariantes do mês', seg: 'Aniversário', channel: 'WhatsApp + e-mail', status: 'ativa', sent: 214, conv: 0.31, revenue: 12880, incMargin: 5120, cost: 1980, control: false },
  { id: 'cm3', name: 'Terça do risoto — 2º prato 50%', seg: 'Todos', channel: 'Instagram', status: 'encerrada', sent: 0, conv: 0, revenue: 18200, incMargin: -640, cost: 4100, control: true, note: 'Canibalizou vendas de quinta e sexta' },
  { id: 'cm4', name: 'Cupom outdoor ORLA10', seg: 'Mídia local', channel: 'Outdoor', status: 'ativa', sent: 0, conv: 0, revenue: 6140, incMargin: 1890, cost: 3200, control: false, redemptions: 87 },
];

const EVENTS = [
  { id: 'e1', name: 'Noite Temática: Paella & Flamenco', date: 'Qui · 13 nov', cap: 80, booked: 64, status: 'vendas abertas', recurring: '2ª quinta do mês', tasks: 7, done: 4 },
  { id: 'e2', name: 'Harmonização com vinícola convidada', date: 'Sáb · 22 nov', cap: 40, booked: 18, status: 'divulgação', recurring: null, tasks: 9, done: 3 },
  { id: 'e3', name: 'Jantar do chef — clube Platina', date: 'Ter · 2 dez', cap: 24, booked: 21, status: 'lista de espera', recurring: 'Trimestral', tasks: 5, done: 1 },
];

// Inteligência
const ANOMALIES = [
  { id: 'a1', sev: 'crit', title: 'Consumo de bife de chorizo 11% acima da ficha técnica', area: 'Estoque', impact: 2140, conf: 0.86, evidence: 'Teórico 16,1 kg × físico 14,5 kg (−1,6 kg) em 3 dias. Concentrado no turno do almoço.', action: 'Abrir conferência de porcionamento com a cozinha', owner: 'Paulo Andrade' },
  { id: 'a2', sev: 'high', title: 'Descontos manuais 3,2× acima da média na terça', area: 'Caixa', impact: 860, conf: 0.78, evidence: '14 descontos acima de 15% liberados pelo mesmo operador entre 19h e 22h.', action: 'Revisar trilha de auditoria e alçadas de desconto', owner: 'Marina Rocha' },
  { id: 'a3', sev: 'high', title: 'Polvo subiu 5,4% no último pedido — margem do prato caiu para 52%', area: 'Compras', impact: 1320, conf: 0.94, evidence: 'R$ 112,00 → R$ 118,00/kg. Cotação alternativa a R$ 109,50/kg (+ frete).', action: 'Simular preço ou trocar fornecedor', owner: 'João Silva' },
  { id: 'a4', sev: 'med', title: 'Cancelamentos concentrados em pedidos de delivery após 21h', area: 'Delivery', impact: 540, conf: 0.67, evidence: '7 de 9 cancelamentos da semana: motivo "atraso". Praça quente saturada às 21h.', action: 'Reduzir raio de entrega no pico ou pausar itens de forno', owner: 'Marina Rocha' },
  { id: 'a5', sev: 'med', title: 'Horas extras da cozinha 18% acima do previsto', area: 'Pessoas', impact: 1180, conf: 0.81, evidence: 'Escala de sábado sem auxiliar de praça fria; 3 pessoas estenderam 2h.', action: 'Ajustar escala do próximo sábado', owner: 'Marina Rocha' },
];

const TASKS = [
  { id: 't1', title: 'Conferência de porcionamento — bife de chorizo', owner: 'Paulo Andrade', due: 'Hoje 18:00', prio: 'crit', origin: 'Radar de anomalias', evidence: 'Foto da balança + registro de 5 porções', done: false },
  { id: 't2', title: 'Justificar divergência de caixa de R$ 42,30 (ontem)', owner: 'Sérgio Batista', due: 'Hoje', prio: 'high', origin: 'Fechamento de caixa', evidence: 'Justificativa + aprovação da gerência', done: false },
  { id: 't3', title: 'Ligar para Gustavo Reis — recuperação de serviço', owner: 'Marina Rocha', due: 'Amanhã', prio: 'high', origin: 'NPS negativo', evidence: 'Registro do contato e ação oferecida', done: false },
  { id: 't4', title: 'Anexar nota fiscal — Horta Viva (R$ 2.310)', owner: 'Ana Teixeira', due: 'Em 2 dias', prio: 'med', origin: 'Conta a pagar sem documento', evidence: 'XML ou PDF da NF', done: false },
  { id: 't5', title: 'Onboarding — Thiago Lima (módulo 3: segurança alimentar)', owner: 'Thiago Lima', due: 'Sexta', prio: 'med', origin: 'Funcionário novo', evidence: 'Quiz com nota ≥ 80%', done: false },
  { id: 't6', title: 'Compras para Noite Temática (13/11)', owner: 'João Silva', due: 'Segunda', prio: 'med', origin: 'Evento agendado', evidence: 'Pedido de compra aprovado', done: false },
  { id: 't7', title: 'Revisar receita do petit gâteau (margem 62%)', owner: 'Renata Alves', due: 'Esta semana', prio: 'low', origin: 'Margem abaixo do limite', evidence: 'Nova versão de ficha técnica', done: true },
];

const AUTOMATIONS = [
  { id: 'au1', on: true,  trigger: 'Estoque abaixo do ponto de pedido', cond: 'Insumo crítico', action: 'Gerar sugestão de compra com fornecedor preferencial', owner: 'Estoquista', approval: true, runs: 38, icon: 'box' },
  { id: 'au2', on: true,  trigger: 'Preço de insumo aumenta', cond: 'Variação > 3%', action: 'Recalcular custo e margem dos pratos afetados e alertar o dono', owner: 'Dono', approval: false, runs: 12, icon: 'trend' },
  { id: 'au3', on: true,  trigger: 'Pedido ultrapassa tempo previsto', cond: 'Atraso > 5 min', action: 'Alertar praça e gerente; atualizar previsão ao cliente', owner: 'Gerente', approval: false, runs: 214, icon: 'clock' },
  { id: 'au4', on: true,  trigger: 'Cliente sem retorno por 45 dias', cond: 'Máx. 1 mensagem/mês', action: 'Incluir em segmento e campanha de reativação', owner: 'Marketing', approval: true, runs: 9, icon: 'heart' },
  { id: 'au5', on: true,  trigger: 'NPS ou avaliação negativa', cond: 'Nota ≤ 6', action: 'Abrir ocorrência, atribuir responsável e acompanhar', owner: 'Gerente', approval: false, runs: 17, icon: 'msg' },
  { id: 'au6', on: true,  trigger: 'Margem do produto abaixo do limite', cond: 'Margem < 55%', action: 'Sugerir revisão de preço, porção, fornecedor ou composição', owner: 'Dono', approval: false, runs: 6, icon: 'percent' },
  { id: 'au7', on: true,  trigger: 'Fechamento de caixa divergente', cond: 'Diferença > R$ 20', action: 'Solicitar conferência, justificativa e aprovação', owner: 'Financeiro', approval: true, runs: 4, icon: 'cash' },
  { id: 'au8', on: false, trigger: 'Evento agendado', cond: '10 dias antes', action: 'Criar tarefas de compras, equipe, divulgação e pós-evento', owner: 'Gerente', approval: false, runs: 2, icon: 'calendar' },
  { id: 'au9', on: true,  trigger: 'Funcionário novo cadastrado', cond: 'Qualquer função', action: 'Iniciar onboarding, trilha e checklist por função', owner: 'Gerente', approval: false, runs: 3, icon: 'users' },
  { id: 'au10',on: false, trigger: 'Previsão de movimento elevado', cond: '> 20% acima da média', action: 'Sugerir escala, pré-preparo e compra adicional', owner: 'Gerente', approval: true, runs: 0, icon: 'trend' },
];

const AUDIT = [
  { t: '20:41', who: 'Sérgio Batista', what: 'Cancelamento de item', obj: 'Mesa 7 · Gin tônica', why: 'Cliente desistiu', before: '2 un', after: '1 un', ok: 'Marina Rocha' },
  { t: '20:18', who: 'Lucas Costa', what: 'Desconto 10%', obj: 'Mesa 3 · conta', why: 'Atraso no prato', before: 'R$ 412,00', after: 'R$ 370,80', ok: 'Marina Rocha' },
  { t: '19:52', who: 'Paulo Andrade', what: 'Pausa de item', obj: 'Arroz negro com lula', why: 'Falta de tinta de lula', before: 'Disponível', after: 'Pausado', ok: '—' },
  { t: '19:30', who: 'Ana Teixeira', what: 'Alteração de preço', obj: 'Taça Malbec reserva', why: 'Reajuste do fornecedor', before: 'R$ 42,00', after: 'R$ 44,00', ok: 'Gabriel (Dono)' },
  { t: '18:05', who: 'Sérgio Batista', what: 'Abertura de caixa', obj: 'Caixa 01', why: '—', before: '—', after: 'R$ 300,00', ok: '—' },
  { t: '17:44', who: 'João Silva', what: 'Ajuste de estoque', obj: 'Cogumelos frescos', why: 'Contagem guiada', before: '2,9 kg', after: '2,1 kg', ok: 'Marina Rocha' },
];

const INTEGRATIONS = [
  { name: 'NFC-e (provedor fiscal)', status: 'ok', last: 'há 1 min' },
  { name: 'TEF / Adquirentes', status: 'ok', last: 'há 30 s' },
  { name: 'Pix (API bancária)', status: 'ok', last: 'há 12 s' },
  { name: 'WhatsApp Business', status: 'ok', last: 'há 2 min' },
  { name: 'Contabilidade (exportação)', status: 'ok', last: 'ontem 23:00' },
  { name: 'Impressoras e KDS (4)', status: 'ok', last: 'agora' },
  { name: 'Balança da cozinha', status: 'off', last: 'há 2 dias', note: 'Dispositivo desconectado' },
];

const MANUAL = [
  { id: 'mn1', title: 'Abertura da cozinha', area: 'Cozinha', version: 'v4 · out/2026', body: 'Ligar exaustão → conferir temperaturas (câmara fria ≤ 4°C, freezer ≤ −18°C) → checar validades do dia → mise en place por praça conforme previsão.' },
  { id: 'mn2', title: 'Padrão de porcionamento — carnes', area: 'Cozinha', version: 'v3 · set/2026', body: 'Bife de chorizo: 300 g crus (tolerância ±10 g) pesados em balança. Registrar aparas para uso no ragu.' },
  { id: 'mn3', title: 'Como apresentar a paella', area: 'Salão', version: 'v2 · ago/2026', body: 'Avisar tempo de preparo (~30 min) no momento do pedido. Sugerir entradas para acompanhar a espera. Apresentar a panela na mesa antes de servir.' },
  { id: 'mn4', title: 'Recuperação de serviço', area: 'Salão', version: 'v2 · jul/2026', body: 'Ouvir sem interromper → pedir desculpas → resolver em até 5 min (refazer, cortesia até R$ 40 sem aprovação) → registrar ocorrência no sistema.' },
  { id: 'mn5', title: 'Fechamento de caixa', area: 'Financeiro', version: 'v5 · out/2026', body: 'Contar dinheiro por cédula → conferir comprovantes de cartão → registrar sangrias → justificar diferenças acima de R$ 20.' },
];

const ANNOUNCEMENTS = [
  { id: 'n1', from: 'Marina Rocha', when: 'hoje 16:10', title: 'Noite Temática quinta (13/11)', body: 'Casa cheia: 64 reservas. Briefing às 17h30 com toda a equipe.', reads: 11, total: 14 },
  { id: 'n2', from: 'Paulo Andrade', when: 'ontem', title: 'Arroz negro pausado', body: 'Sem tinta de lula até sexta. Ofereçam a paella marinera como alternativa.', reads: 13, total: 14 },
];

const CHECKLISTS = {
  abertura: [
    { t: 'Conferir temperatura da câmara fria (≤ 4°C)', done: true },
    { t: 'Checar validades e etiquetas do dia', done: true },
    { t: 'Mise en place da praça quente conforme previsão', done: true },
    { t: 'Testar KDS e impressoras', done: true },
    { t: 'Abrir caixa com fundo de troco', done: true },
  ],
  turno: [
    { t: 'Repor bar e geladeiras de bebidas', done: true },
    { t: 'Conferir mesas reservadas e sala privativa', done: false },
    { t: 'Briefing da equipe: itens pausados e sugestões', done: true },
    { t: 'Checar banheiros e área de espera', done: false },
  ],
  fechamento: [
    { t: 'Fechamento de caixa e conferência', done: false },
    { t: 'Registrar desperdício do dia por motivo', done: false },
    { t: 'Limpeza das praças e coifas', done: false },
    { t: 'Etiquetar e armazenar pré-preparos', done: false },
    { t: 'Desligar equipamentos e trancar câmara', done: false },
  ],
};

const SCHEDULE = (function () {
  const shifts = ['m', 'n', 'n', 'd', 'f', 'n', 'm'];
  const label = { m: '10–16', n: '17–00', d: '11–23', f: 'Folga' };
  return STAFF.filter(s => s.team !== 'Gestão' || s.id === 's1').slice(0, 11).map((s, idx) => ({
    staff: s,
    week: Array.from({ length: 7 }, (_, d) => {
      const k = shifts[(idx + d * 2) % shifts.length];
      return { k, label: label[k] };
    }),
  }));
})();
// lacuna de escala no sábado
SCHEDULE[7].week[5] = { k: 'gap', label: 'Vago' };

const FORECAST = (function () {
  // vendas por hora: realizado até agora e previsão com faixa de incerteza
  const hours = [];
  const curve = { 11: .25, 12: .9, 13: 1, 14: .6, 15: .2, 16: .12, 17: .2, 18: .45, 19: .8, 20: 1.15, 21: 1.2, 22: .8, 23: .35 };
  Object.keys(curve).forEach(h => {
    const base = curve[h] * 6800;
    hours.push({ h: +h, f: Math.round(base), lo: Math.round(base * .82), hi: Math.round(base * 1.16), real: Math.round(base * (0.9 + rnd() * 0.22)) });
  });
  return hours;
})();

const WEEK_FORECAST = [
  { d: 'Sáb', date: '08/11', covers: 412, lo: 370, hi: 455, revenue: 61800, staff: 19, weather: 'Ensolarado', event: null },
  { d: 'Dom', date: '09/11', covers: 380, lo: 335, hi: 420, revenue: 55400, staff: 18, weather: 'Nublado', event: null },
  { d: 'Seg', date: '10/11', covers: 132, lo: 110, hi: 156, revenue: 18600, staff: 10, weather: 'Chuva', event: null },
  { d: 'Ter', date: '11/11', covers: 168, lo: 142, hi: 190, revenue: 23900, staff: 11, weather: 'Chuva', event: null },
  { d: 'Qua', date: '12/11', covers: 205, lo: 180, hi: 232, revenue: 29800, staff: 12, weather: 'Nublado', event: null },
  { d: 'Qui', date: '13/11', covers: 318, lo: 290, hi: 345, revenue: 49200, staff: 17, weather: 'Ensolarado', event: 'Noite Temática' },
  { d: 'Sex', date: '14/11', covers: 356, lo: 318, hi: 398, revenue: 52700, staff: 18, weather: 'Ensolarado', event: null },
];

// Indicadores do dia (atualizados por eventos)
const TODAY = {
  revenue: 31840, revenueGoal: 48000, revenueYesterdaySameHour: 28410,
  orders: 214, covers: 186, ticket: 148.8, cmv: 0.318, labor: 0.236, nps: 72,
  cash: 84200, profitMonth: 96106, profitPrev: 88420,
  spark: { revenue: [18, 22, 21, 26, 24, 29, 31, 28, 33, 31, 35, 32], cmv: [33, 32, 32.5, 31.8, 32.4, 31.2, 31.6, 32.1, 31.4, 31.9, 31.6, 31.8], ticket: [138, 141, 140, 146, 143, 145, 149, 147, 150, 148, 151, 149], nps: [64, 66, 65, 68, 70, 69, 71, 70, 72, 73, 71, 72] },
};

const FEED = [];
function feed(icon, text, kind = '') { FEED.unshift({ t: new Date(), icon, text, kind }); if (FEED.length > 30) FEED.pop(); }
feed('receipt', 'Mesa 3 fechou conta · R$ 370,80');
feed('flame', 'Pedido #2143 pronto na expedição');
feed('bike', 'Delivery próprio: novo pedido #2146');
feed('alert', `Mesa ${(TABLES.find(t => t.status === 'atencao') || { num: 2 }).num} sem atendimento há 24 min`, 'neg');

/* Atividades do dia por cargo (roteiro com horário). Dono e Gerente podem editar na tela "Atividades do dia".
   p: abertura · pre (antes do serviço) · servico (durante o serviço) · fechamento */
const ATIVIDADES_PADRAO = (function () {
  const L = (role, itens) => itens.map(([h, p, t], i) => ({ id: role + '-' + (i + 1), h, p, t }));
  return {
    dono: L('dono', [['09:30', 'abertura', 'Ver resultado de ontem: vendas, ticket médio e caixa'], ['10:30', 'abertura', 'Aprovar pagamentos e compras do dia'], ['15:00', 'pre', 'Conferir CMV, estoque crítico e alertas do Radar'], ['17:30', 'pre', 'Alinhar prioridades do jantar com a gerência'], ['20:30', 'servico', 'Passar no salão e na cozinha no pico do jantar'], ['23:30', 'fechamento', 'Revisar o fechamento do dia e as ocorrências']]),
    gerente: L('gerente', [['10:00', 'abertura', 'Conferir o checklist de abertura'], ['10:30', 'abertura', 'Ver escala, faltas e cobrir buracos do turno'], ['11:30', 'pre', 'Briefing do almoço: itens pausados e sugestões do dia'], ['14:30', 'servico', 'Rodada de satisfação nas mesas'], ['15:30', 'pre', 'Revisar compras e recebimentos do dia'], ['17:30', 'pre', 'Briefing do jantar e plano de mesas com a hostess'], ['20:00', 'servico', 'Acompanhar tempos da cozinha e exceções do turno'], ['23:30', 'fechamento', 'Fechamento: caixa, desperdício e passagem de turno']]),
    garcom: L('garcom', [['10:30', 'abertura', 'Bater o ponto e conferir o uniforme'], ['10:40', 'abertura', 'Montar as mesas da sua praça e repor sachês e guardanapos'], ['10:55', 'abertura', 'Ler os comunicados e os itens pausados do dia'], ['11:10', 'pre', 'Conferir as reservas do almoço e as mesas reservadas'], ['12:00', 'servico', 'Atendimento do almoço: acolher, sugerir e acompanhar as mesas'], ['15:00', 'servico', 'Repor o aparador e organizar a praça entre os turnos'], ['17:30', 'pre', 'Participar do briefing do jantar'], ['18:00', 'pre', 'Conferir as reservas da noite (aniversários, restrições, cadeirão)'], ['19:30', 'servico', 'Atendimento do jantar: chamadas, contas e mesas atrasadas'], ['23:00', 'fechamento', 'Fechar contas pendentes, limpar a praça e entregar a comanda']]),
    hostess: L('hostess', [['10:30', 'abertura', 'Confirmar as reservas do almoço'], ['11:00', 'abertura', 'Organizar a recepção e a área de espera'], ['16:00', 'pre', 'Confirmar as reservas da noite por mensagem'], ['17:45', 'pre', 'Montar o plano de mesas com a gerência'], ['19:00', 'servico', 'Gerir a fila de espera e avisar clientes'], ['22:30', 'fechamento', 'Registrar faltas (no-show) e reservas de amanhã']]),
    cozinha: L('cozinha', [['09:00', 'abertura', 'Conferir temperatura das câmaras (≤ 4°C)'], ['09:15', 'abertura', 'Checar validades e etiquetar os pré-preparos'], ['09:30', 'abertura', 'Mise en place da praça conforme a previsão'], ['11:00', 'pre', 'Testar KDS e impressoras'], ['15:00', 'servico', 'Repor as praças e registrar perdas do almoço'], ['17:00', 'pre', 'Mise en place do jantar'], ['23:00', 'fechamento', 'Limpar praças e coifas, armazenar e etiquetar']]),
    bar: L('bar', [['10:30', 'abertura', 'Repor gelo, geladeiras e copos'], ['11:00', 'abertura', 'Conferir o estoque de bebidas e pedir reposição'], ['17:00', 'pre', 'Preparar frutas, xaropes e guarnições'], ['19:00', 'servico', 'Acompanhar a fila do bar no pico'], ['23:30', 'fechamento', 'Limpar o bar e contar os destilados abertos']]),
    caixa: L('caixa', [['10:45', 'abertura', 'Abrir o caixa com o fundo de troco'], ['11:00', 'abertura', 'Testar maquininhas e a impressora fiscal'], ['15:30', 'servico', 'Fazer a sangria do almoço'], ['21:00', 'servico', 'Conferir contas abertas e mesas sem fechamento'], ['23:30', 'fechamento', 'Fechar e conferir o caixa (cédulas, cartões, PIX)']]),
    entregador: L('entregador', [['10:45', 'abertura', 'Conferir moto, capacete e bag térmica'], ['11:00', 'pre', 'Ver as entregas agendadas e as rotas'], ['14:30', 'servico', 'Confirmar entregas do almoço no sistema'], ['23:00', 'fechamento', 'Prestar contas das entregas e do dinheiro recebido']]),
    estoque: L('estoque', [['08:30', 'abertura', 'Receber mercadorias e conferir as notas'], ['09:30', 'abertura', 'Contar os itens críticos'], ['11:00', 'pre', 'Separar os insumos do dia para a cozinha'], ['14:00', 'servico', 'Cotar preços com os fornecedores'], ['16:00', 'fechamento', 'Enviar pedidos de compra e atualizar o estoque']]),
    financeiro: L('financeiro', [['09:00', 'abertura', 'Conciliação bancária e dos cartões'], ['10:00', 'abertura', 'Pagar as contas do dia'], ['14:00', 'pre', 'Conferir o fechamento de caixa de ontem'], ['16:00', 'servico', 'Atualizar a DRE parcial e o fluxo de caixa'], ['17:30', 'fechamento', 'Separar pendências e documentos para o contador']]),
    colab: L('colab', [['10:30', 'abertura', 'Bater o ponto e conferir o uniforme'], ['10:45', 'abertura', 'Ler os comunicados do dia'], ['11:00', 'pre', 'Fazer o checklist da sua área'], ['15:00', 'servico', 'Organizar e limpar o posto de trabalho'], ['22:30', 'fechamento', 'Conferir o checklist de fechamento e bater o ponto']]),
  };
})();
const ATIVIDADES = { dia: '', feitas: {}, modelos: JSON.parse(JSON.stringify(ATIVIDADES_PADRAO)) };
