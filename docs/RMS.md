# RMS — lote do audit independente (RMS-001 a RMS-018)

Feito no código (commit deste lote):
- RMS-012: PIN só como hash SHA-256 (sal por pessoa, 500 rodadas) — migra dados antigos ao abrir; bloqueio após 5 erros (30 s, dobrando, máx. 15 min) com registro na auditoria.
- RMS-008: `CartaoSeg` mascara número de cartão (Luhn, 13–19 dígitos) e remove campos cvv/pan antes de salvar, sincronizar e exportar.
- RMS-006: `Alcada` — limite por cargo em `CONFIG.alcadas` (padrão dono 100%, gerente 30%, caixa 10%, garçom 5%); acima do limite, outra pessoa aprova com o próprio PIN e motivo; recusas e aprovações vão para a auditoria. Desconto do PDV usa isso (antes a aprovação era simulada).
- Teste de abertura de todas as telas do RMS sem erro.

Já existiam e foram verificados pelo teste de telas: PDV/salão/KDS (001, 007), operação local-first com sincronização pelo servidor da casa (002), caixa e conciliação (004), estoque e fichas técnicas (005), compras e fornecedores (009), delivery próprio (010), reservas (011), CMV/DRE (013), clientes e fidelidade (014), copiloto com confiança e evidência (015), unidades (016), loja online/QR (017), qualidade com temperaturas e validades (018).

Depende de terceiros:
- RMS-003 (fiscal NFC-e por UF): precisa de contrato com provedor fiscal e certificado digital do cliente.
- RMS-010 marketplaces: decisão anterior foi delivery próprio sem marketplace; integração iFood precisa de credenciamento.
- RMS-016: unidades existem por loja; consolidação entre unidades depende do servidor central.
