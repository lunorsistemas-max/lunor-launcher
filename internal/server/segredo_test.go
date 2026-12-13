package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type cofreMem map[string][]byte

func (c cofreMem) Guardar(n string, v []byte) error { c[n] = append([]byte(nil), v...); return nil }
func (c cofreMem) Ler(n string) ([]byte, error)     { return c[n], nil }
func (c cofreMem) Apagar(n string) error            { delete(c, n); return nil }

func chamar(s *Server, metodo, alvo, corpo string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	s.segredoOp(w, httptest.NewRequest(metodo, alvo, strings.NewReader(corpo)))
	return w
}

func TestSegredoCicloCompleto(t *testing.T) {
	c := cofreMem{}
	s := &Server{cofre: c}
	if w := chamar(s, http.MethodPut, "/api/segredo?nome=properties.ia", " sk-ant-teste \n"); w.Code != http.StatusNoContent {
		t.Fatalf("PUT: %d %s", w.Code, w.Body)
	}
	if string(c["properties.ia"]) != "sk-ant-teste" {
		t.Fatalf("valor guardado = %q", c["properties.ia"])
	}
	w := chamar(s, http.MethodGet, "/api/segredo?nome=properties.ia", "")
	var j struct {
		Existe bool   `json:"existe"`
		Valor  string `json:"valor"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &j); err != nil || !j.Existe || j.Valor != "sk-ant-teste" {
		t.Fatalf("GET: %d %s", w.Code, w.Body)
	}
	if w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("GET sem Cache-Control: no-store")
	}
	if w := chamar(s, http.MethodDelete, "/api/segredo?nome=properties.ia", ""); w.Code != http.StatusNoContent {
		t.Fatalf("DELETE: %d", w.Code)
	}
	if _, ok := c["properties.ia"]; ok {
		t.Fatal("segredo não foi apagado")
	}
	w = chamar(s, http.MethodGet, "/api/segredo?nome=properties.ia", "")
	if !strings.Contains(w.Body.String(), `"existe":false`) {
		t.Fatalf("GET depois de apagar: %s", w.Body)
	}
}

func TestSegredoRecusaNomeForaDaLista(t *testing.T) {
	c := cofreMem{"finance.dados": []byte("x")}
	s := &Server{cofre: c}
	for _, alvo := range []string{"/api/segredo?nome=finance.dados", "/api/segredo", "/api/segredo?nome=../x"} {
		if w := chamar(s, http.MethodGet, alvo, ""); w.Code != http.StatusBadRequest {
			t.Fatalf("%s: esperado 400, veio %d", alvo, w.Code)
		}
	}
	if w := chamar(s, http.MethodDelete, "/api/segredo?nome=finance.dados", ""); w.Code != http.StatusBadRequest {
		t.Fatalf("DELETE fora da lista: %d", w.Code)
	}
	if c["finance.dados"] == nil {
		t.Fatal("apagou segredo de outro sistema")
	}
}

func TestSegredoRecusaValorInvalido(t *testing.T) {
	s := &Server{cofre: cofreMem{}}
	for _, v := range []string{"", "   ", "a\nb", strings.Repeat("x", tamMaxSegredo+1)} {
		if w := chamar(s, http.MethodPut, "/api/segredo?nome=properties.ia", v); w.Code != http.StatusBadRequest {
			t.Fatalf("valor %q: esperado 400, veio %d", v[:min(len(v), 10)], w.Code)
		}
	}
	if w := chamar(s, http.MethodPost, "/api/segredo?nome=properties.ia", "x"); w.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST: %d", w.Code)
	}
}
