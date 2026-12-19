# Política de atualização (descreve o comportamento do código 3.8.6)

- **Origem:** tabela `launcher` + bucket `launcher` do Supabase de produção. Nenhum outro canal é oficial.
- **Verificação:** a cada 6 h o Launcher consulta a versão mais nova para o seu sistema (`so`). Só aceita versão maior que a atual (sem downgrade).
- **Integridade:** o arquivo baixado precisa bater com o `sha256` publicado **e** com a assinatura ed25519 (`assinatura`) feita com a chave privada que fica offline. A chave pública está no binário.
- **Aplicação:** o novo exe é gravado ao lado, trocado na próxima inicialização e marcado como pendente.
- **Rollback:** se a nova versão não confirmar que subiu após 2 tentativas, o Launcher volta sozinho para a anterior.
- **Apps:** pacotes `.lcx` cifrados, liberados por conta (`PodeApp`), instalados de forma atômica (`.novo` → troca; falha mantém a versão anterior).
- **Notas de versão:** publicar changelog junto de cada release (pendente: campo próprio na tabela `launcher`).

## Pendente
Assinatura Authenticode do exe (certificado de code signing) e teste dinâmico da matriz download interrompido / falha de rede / disco cheio.
