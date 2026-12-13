package server

import (
	"context"
	"encoding/json"
	"time"
)

// extrasSSO busca, com o token do usuário, os dados que o sistema precisa
// antes do login dele (hoje: a marca do RMS). Antes o RMS chamava
// rms_marca_por_email/rms_marcas_extras como anônimo, o que deixava qualquer
// pessoa descobrir clientes pelo e-mail. Falha de rede não impede abrir o app:
// a chave simplesmente não vai no SSO e o RMS segue com o que tiver guardado.
func (s *Server) extrasSSO(tok, app, email string) map[string]json.RawMessage {
	if app != "rms" || s.cli == nil || email == "" {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
	defer cancel()
	out := map[string]json.RawMessage{}
	corpo := map[string]string{"p_email": email}
	if v, err := s.cli.RPC(ctx, tok, "rms_marca_por_email", corpo); err == nil {
		out["rmsMarca"] = v
	}
	if v, err := s.cli.RPC(ctx, tok, "rms_marcas_extras", corpo); err == nil {
		out["rmsExtras"] = v
	}
	if len(out) == 0 {
		return nil
	}
	return out
}
