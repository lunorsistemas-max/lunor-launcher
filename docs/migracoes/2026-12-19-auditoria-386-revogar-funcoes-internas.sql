-- Aplicada em produção (projeto cucwzueinzfgaybzsccr) em 19/12/2026.
-- Auditoria 3.8.5: _fatura_quitar e _ass_mudar não têm checagem de permissão
-- e podiam ser chamadas sem login via /rest/v1/rpc (quitar fatura com valor 0).
revoke execute on function public._fatura_quitar(public.faturas, text, integer, text) from public, anon, authenticated;
revoke execute on function public._ass_mudar(public.assinaturas, text, text) from public, anon, authenticated;
revoke execute on function public.telemetria_limpar() from public, anon, authenticated;
revoke execute on function public.trilha_encadear() from public, anon, authenticated;
alter function public.trilha_bloquear() set search_path = public;
alter function public._eu() set search_path = public;
