# Lunor Launcher para Mac — desenho

## Intenção
O Lunor Launcher hoje só existe como `.exe` (Windows). O Gabriel quer abri-lo num MacBook.
O código-fonte original não foi encontrado; só há o executável.

## O que foi recuperado do .exe atual (Downloads/Lunor Launcher.exe, Go 1.24)
- Todas as telas embutidas, extraídas para `_extraido/`: index.html (108 KB), confirmado.html,
  imagens, ícones, supabase.js, three.min.js, qrcode e as fontes Geist / Instrument Serif.
- O contrato entre a tela e o programa:
  - `GET /config.json` → `{ supabase_url, supabase_anon_key }`
  - `GET /api/estado` → `{ versao, atualizacao, apps: { <id>: { instalado, aberto, progresso } } }`
  - `POST /api/instalar?app=&versao=` (Bearer) → baixa `apps/<id>.lcx` do Storage autenticado
  - `POST /api/abrir?app=` (Bearer) → abre o sistema numa janela própria, com `window.__LUNOR_SSO__ = {email}`
  - `POST /api/remover?app=`, `POST /api/sair`, `GET /vivo` (mantém vivo), `/_lunor/fontes.css`
- Pacotes `.lcx` = AES-256-GCM (nonce 12 + dados + tag 16) sobre um ZIP; chave em `rest/v1/chaves` (lida com o token do usuário).
- Portas locais 47830+; janelas abertas no Chrome/Edge em modo app (`--app`, `--user-data-dir`, `--window-size`).

## Abordagens consideradas
1. **Reescrever o programa em Go a partir do contrato acima, reaproveitando as telas** (recomendada).
   Uma base de código gera Windows e Mac (Apple Silicon e Intel). As telas ficam idênticas.
2. App Mac nativo em Swift só para Mac — duas bases de código para manter; descartada.
3. Rodar o .exe no Mac via emulação (CrossOver/Parallels) — exige software pago no Mac e não é um app de verdade; descartada.

## O que muda para o Mac
- Pasta de dados: `~/Library/Application Support/Lunor` (no Windows, `%LOCALAPPDATA%\Lunor`).
- Navegador para as janelas: Chrome, Edge ou Brave instalados (`/Applications/...`); se não houver, abre no Safari como aba normal.
- Empacotado como `Lunor Launcher.app` (ícone do Launcher), entregue num `.zip`.
- Atualização automática: a tabela `launcher` passa a ter um registro por sistema operacional (hoje só Windows).

## Junto, já que o programa será refeito
- Modo admin: para o seu e-mail, o Launcher mostra todos os sistemas, incluindo um card próprio do **Pier 8**
  (abre o RMS direto no modo Pier 8). Para os demais usuários nada muda.

## Limitações (decisão sua)
- Sem conta de desenvolvedor Apple (US$ 99/ano), o Mac avisa "desenvolvedor não identificado" na primeira vez;
  abre-se com botão direito → Abrir. Com a conta, dá para assinar e eliminar o aviso.
- Daqui (Windows) gero o app, mas não consigo testá-lo num Mac: o primeiro teste real precisa ser feito no seu MacBook.
- Requer instalar o Go neste PC (winget) para compilar.

## Fora do escopo
- Mudar o visual das telas. Versão para iPhone/iPad.
