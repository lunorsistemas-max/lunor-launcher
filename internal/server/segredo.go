package server

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"unicode/utf8"
)

// Segredos que os sistemas embutidos podem guardar no cofre do sistema
// operacional (DPAPI/Keychain/libsecret) em vez do localStorage do navegador.
// Lista fechada: um sistema não lê o segredo de outro nem cria nomes novos.
var segredosPermitidos = map[string]bool{
	"properties.ia": true, // chave da API da Anthropic do assistente do Lunor Properties
}

const tamMaxSegredo = 4 << 10 // 4 KB

// hSegredo: GET lê, PUT grava (corpo = valor em texto) e DELETE apaga um
// segredo permitido. Exige loopback + origem + sessão válida, como as demais
// rotas que tocam o cofre.
func (s *Server) hSegredo(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.exigirAuth(w, r); !ok {
		return
	}
	s.segredoOp(w, r)
}

// segredoOp é a parte de hSegredo que roda depois da autenticação.
func (s *Server) segredoOp(w http.ResponseWriter, r *http.Request) {
	nome := r.URL.Query().Get("nome")
	if !segredosPermitidos[nome] {
		erro(w, http.StatusBadRequest, "segredo não permitido")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	switch r.Method {
	case http.MethodGet:
		v, err := s.cofre.Ler(nome)
		if err != nil {
			erro(w, http.StatusInternalServerError, "cofre indisponível")
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(map[string]any{"existe": v != nil, "valor": string(v)})
	case http.MethodPut:
		corpo, err := io.ReadAll(io.LimitReader(r.Body, tamMaxSegredo+1))
		if err != nil || len(corpo) > tamMaxSegredo {
			erro(w, http.StatusBadRequest, "valor inválido")
			return
		}
		v := strings.TrimSpace(string(corpo))
		if v == "" || !utf8.ValidString(v) || strings.ContainsAny(v, "\r\n") {
			erro(w, http.StatusBadRequest, "valor inválido")
			return
		}
		if err := s.cofre.Guardar(nome, []byte(v)); err != nil {
			erro(w, http.StatusInternalServerError, "cofre indisponível")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case http.MethodDelete:
		if err := s.cofre.Apagar(nome); err != nil {
			erro(w, http.StatusInternalServerError, "cofre indisponível")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		w.Header().Set("Allow", "GET, PUT, DELETE")
		erro(w, http.StatusMethodNotAllowed, "método não permitido")
	}
}
