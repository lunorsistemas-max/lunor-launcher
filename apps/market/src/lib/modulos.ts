import {
  BarChart3, Beef, Boxes, Brain, Cake, ChefHat, Cog, FileText, Gauge, HandCoins, Heart, Landmark,
  Leaf, Package, Plug, ScanBarcode, ShoppingCart, Tag, Truck, type LucideIcon,
} from "lucide-react";

/**
 * Situação real de cada módulo — aparece na interface para nunca vender como
 * pronto algo que ainda não existe.
 *   ativo: opera com dados reais
 *   parcial: parte dos dados existe; operações principais ainda faltam
 *   planejado: ainda sem dados próprios
 */
export type Situacao = "ativo" | "parcial" | "planejado";

export type SubItem = { nome: string; href: string };
export type Modulo = {
  id: string;
  nome: string;
  href: string;
  icone: LucideIcon;
  grupo: "Operação" | "Mercadoria" | "Setores" | "Gestão" | "Sistema";
  situacao: Situacao;
  descricao: string;
  atalho?: string; // tecla após "g"
  sub?: SubItem[];
};

export const MODULOS: Modulo[] = [
  { id: "visao-geral", nome: "Visão Geral", href: "/visao-geral", icone: Gauge, grupo: "Operação", situacao: "ativo", atalho: "v",
    descricao: "O estado da loja agora: estoque, validade, perdas e compras." },
  { id: "pdv", nome: "PDV", href: "/pdv", icone: ScanBarcode, grupo: "Operação", situacao: "planejado", atalho: "x",
    descricao: "Caixa rápido com leitor e balança. Hoje: prontidão do catálogo para venda." },
  { id: "produtos", nome: "Produtos", href: "/produtos", icone: Package, grupo: "Mercadoria", situacao: "ativo", atalho: "p",
    descricao: "Catálogo, códigos de barras, departamentos e dados fiscais.",
    sub: [
      { nome: "Catálogo", href: "/produtos" },
      { nome: "Novo produto", href: "/produtos/novo" },
      { nome: "Importar planilha", href: "/produtos/importar" },
      { nome: "Categorias", href: "/produtos/categorias" },
    ] },
  { id: "estoque", nome: "Estoque", href: "/estoque", icone: Boxes, grupo: "Mercadoria", situacao: "ativo", atalho: "e",
    descricao: "Painel, lotes, validade, movimentações, locais e inventário pelo celular.",
    sub: [
      { nome: "Painel", href: "/estoque" },
      { nome: "Lotes", href: "/estoque?aba=lotes" },
      { nome: "Validade", href: "/estoque?aba=validade" },
      { nome: "Movimentações", href: "/estoque?aba=movimentacoes" },
      { nome: "Inventários", href: "/estoque/inventarios" },
      { nome: "Locais", href: "/estoque/locais" },
    ] },
  { id: "compras", nome: "Compras", href: "/compras", icone: ShoppingCart, grupo: "Mercadoria", situacao: "ativo", atalho: "c",
    descricao: "Entrada de mercadoria pelo XML da NF-e do fornecedor.",
    sub: [
      { nome: "Notas recebidas", href: "/compras" },
      { nome: "Importar NF-e", href: "/compras?aba=importar" },
    ] },
  { id: "fornecedores", nome: "Fornecedores", href: "/fornecedores", icone: Truck, grupo: "Mercadoria", situacao: "ativo", atalho: "f",
    descricao: "Quem abastece a loja, quanto e com que frequência." },
  { id: "precificacao", nome: "Precificação", href: "/precificacao", icone: Tag, grupo: "Mercadoria", situacao: "ativo", atalho: "r",
    descricao: "Preço, custo médio e margem por produto." },
  { id: "promocoes", nome: "Promoções", href: "/promocoes", icone: HandCoins, grupo: "Mercadoria", situacao: "parcial",
    descricao: "Ofertas e campanhas. Hoje: sugestões a partir do que vai vencer." },
  { id: "fiscal", nome: "Fiscal", href: "/fiscal", icone: Landmark, grupo: "Gestão", situacao: "parcial",
    descricao: "Qualidade do cadastro fiscal e notas de entrada. NFC-e depende do estado." },
  { id: "financeiro", nome: "Financeiro", href: "/financeiro", icone: BarChart3, grupo: "Gestão", situacao: "parcial",
    descricao: "Capital em estoque, compras e perdas. Contas a pagar/receber virão depois." },
  { id: "acougue", nome: "Açougue", href: "/acougue", icone: Beef, grupo: "Setores", situacao: "ativo",
    descricao: "Carnes: estoque a granel, validade curta e quebras." },
  { id: "padaria", nome: "Padaria", href: "/padaria", icone: Cake, grupo: "Setores", situacao: "ativo",
    descricao: "Pães e confeitaria: validade do dia e sobras." },
  { id: "hortifruti", nome: "Hortifrúti", href: "/hortifruti", icone: Leaf, grupo: "Setores", situacao: "ativo",
    descricao: "Frutas, verduras e legumes: perecíveis e perdas." },
  { id: "rotisseria", nome: "Rotisseria", href: "/rotisseria", icone: ChefHat, grupo: "Setores", situacao: "ativo",
    descricao: "Pratos prontos: validade em horas e descarte." },
  { id: "clientes", nome: "Clientes e Fidelidade", href: "/clientes", icone: Heart, grupo: "Gestão", situacao: "planejado",
    descricao: "Cadastro de clientes, pontos e campanhas." },
  { id: "delivery", nome: "Delivery", href: "/delivery", icone: Truck, grupo: "Operação", situacao: "planejado",
    descricao: "Pedidos online e entrega, reaproveitando o RMS Order." },
  { id: "marketiq", nome: "MarketIQ", href: "/marketiq", icone: Brain, grupo: "Gestão", situacao: "ativo", atalho: "i",
    descricao: "Prioridades do dia calculadas a partir dos seus dados." },
  { id: "relatorios", nome: "Relatórios", href: "/relatorios", icone: FileText, grupo: "Gestão", situacao: "ativo",
    descricao: "Perdas, movimentações e exportação em CSV.",
    sub: [
      { nome: "Perdas", href: "/relatorios" },
      { nome: "Movimentações", href: "/relatorios?aba=movimentacoes" },
    ] },
  { id: "integracoes", nome: "Integrações", href: "/integracoes", icone: Plug, grupo: "Sistema", situacao: "parcial",
    descricao: "Conexões com SEFAZ, TEF, balanças e serviços externos." },
  { id: "configuracoes", nome: "Configurações", href: "/configuracoes", icone: Cog, grupo: "Sistema", situacao: "ativo", atalho: "s",
    descricao: "Organização, filiais, usuários e preferências.",
    sub: [
      { nome: "Organização", href: "/configuracoes" },
      { nome: "Filiais", href: "/configuracoes?aba=filiais" },
      { nome: "Usuários", href: "/configuracoes?aba=usuarios" },
      { nome: "Preferências", href: "/configuracoes?aba=preferencias" },
    ] },
];

export const GRUPOS = ["Operação", "Mercadoria", "Setores", "Gestão", "Sistema"] as const;

export const moduloPorHref = (pathname: string) =>
  MODULOS.find((m) => pathname === m.href || pathname.startsWith(`${m.href}/`));

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  ativo: "Ativo",
  parcial: "Parcial",
  planejado: "Em construção",
};

