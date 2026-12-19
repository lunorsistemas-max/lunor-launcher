# Modelo de ameaças (STRIDE resumido) — Launcher 3.8.6

| Ativo / fronteira | Ameaça | Controle existente | Risco residual |
|---|---|---|---|
| Servidor local 127.0.0.1 | Site externo chamando a API (CSRF/DNS rebinding) | loopback, Origin + Sec-Fetch-Site, token Supabase validado no servidor, rate limit, limite de corpo | Malware local com acesso ao usuário Windows |
| Parâmetro `app` | Path traversal / enumeração | regex de id | baixo |
| Update | Binário trocado no caminho | sha256 + ed25519 + rollback | Comprometimento da chave offline; ausência de Authenticode (SmartScreen) |
| Pacotes `.lcx` | Pacote adulterado ou acesso indevido | cifrado, chave entregue só a conta liberada | Usuário liberado pode extrair o app instalado |
| Supabase | Acesso a dados de outra empresa | RLS em 51/51 tabelas; funções definer com checagem | 41 funções definer expostas a anon — revisar uma a uma; `comercial_tem_acesso` responde para qualquer e-mail quando sem login |
| Funções internas | Quitar fatura sem pagar | **corrigido 19/12**: execute revogado de `_fatura_quitar`/`_ass_mudar` | — |
| Backup local | Roubo do disco | AES-GCM, chave no cofre do Windows | Perda conjunta de backup e chave |
| Chave da Anthropic (Properties) | Vazamento | cofre do sistema, aviso de envio de dados | Dados enviados à Anthropic (EUA) |
| Senhas | Senha vazada | Supabase Auth | **Proteção de senha vazada desligada** (ligar no painel) |
