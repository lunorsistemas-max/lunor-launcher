/** Transação ativa. Toda consulta da aplicação passa por aqui. */
export interface Tx {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

/** Conexão capaz de abrir transações (PGlite nos testes, Postgres em produção). */
export interface Db {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
}
