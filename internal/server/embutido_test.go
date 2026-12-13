package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

type cofreFake struct{ m map[string][]byte }

func (c *cofreFake) Guardar(n string, v []byte) error { c.m[n] = v; return nil }
func (c *cofreFake) Ler(n string) ([]byte, error)     { return c.m[n], nil }
func (c *cofreFake) Apagar(n string) error            { delete(c.m, n); return nil }

func novoTeste() (*Server, *cofreFake) {
	web := fstest.MapFS{
		"launcher/index.html":            {Data: []byte("launcher")},
		"launcher/properties/index.html": {Data: []byte("props")},
	}
	c := &cofreFake{m: map[string][]byte{}}
	return New(web, nil, c), c
}

func req(m, p string, body string) *http.Request {
	r := httptest.NewRequest(m, p, strings.NewReader(body))
	r.RemoteAddr = "127.0.0.1:1234"
	return r
}

func TestEmbutidoDe(t *testing.T) {
	casos := map[string]string{"/properties/": "properties", "/logistics/a.js": "logistics", "/finance/": "", "/properties": "", "/": ""}
	for p, want := range casos {
		if got := embutidoDe(p); got != want {
			t.Errorf("embutidoDe(%q)=%q, quer %q", p, got, want)
		}
	}
}

func TestEmbutidoSemPasseBloqueado(t *testing.T) {
	s, _ := novoTeste()
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, req("GET", "/properties/", ""))
	if w.Code != http.StatusForbidden {
		t.Fatalf("sem passe: código %d, quer 403", w.Code)
	}
}

func TestEmbutidoComPasse(t *testing.T) {
	s, _ := novoTeste()
	s.embPass = map[string]string{"abc": "properties", "xyz": "logistics"}
	r := req("GET", "/properties/", "")
	r.AddCookie(&http.Cookie{Name: "lunor_emb_properties", Value: "abc"})
	if !s.passeOk(r, "properties") {
		t.Fatal("passe válido recusado")
	}
	r2 := req("GET", "/properties/", "")
	r2.AddCookie(&http.Cookie{Name: "lunor_emb_properties", Value: "xyz"})
	if s.passeOk(r2, "properties") {
		t.Fatal("passe de outro app aceito")
	}
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, r)
	if w.Code == http.StatusForbidden {
		t.Fatalf("com passe: 403 inesperado")
	}
}

func TestHEmbutidoSoPost(t *testing.T) {
	s, _ := novoTeste()
	w := httptest.NewRecorder()
	s.hEmbutido(w, req("GET", "/api/embutido?app=properties", ""))
	if w.Code != http.StatusMethodNotAllowed {
		t.Fatalf("GET: %d, quer 405", w.Code)
	}
	w = httptest.NewRecorder()
	r := req("POST", "/api/embutido?app=properties", "")
	r.RemoteAddr = "10.0.0.5:1"
	s.hEmbutido(w, r)
	if w.Code != http.StatusForbidden {
		t.Fatalf("fora do loopback: %d, quer 403", w.Code)
	}
}

func TestSegredoEmbutidoCofre(t *testing.T) {
	s, c := novoTeste()
	w := httptest.NewRecorder()
	s.hSegredoEmbutido(w, req("PUT", "/properties/_segredo", "sk-teste"), "properties")
	if w.Code != http.StatusNoContent || string(c.m["emb_ai_properties"]) != "sk-teste" {
		t.Fatalf("PUT falhou: %d %q", w.Code, c.m["emb_ai_properties"])
	}
	w = httptest.NewRecorder()
	s.hSegredoEmbutido(w, req("GET", "/properties/_segredo", ""), "properties")
	if !strings.Contains(w.Body.String(), "sk-teste") || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("GET: %s", w.Body.String())
	}
	r := req("GET", "/properties/_segredo", "")
	r.Header.Set("Origin", "https://malicioso.example")
	w = httptest.NewRecorder()
	s.hSegredoEmbutido(w, r, "properties")
	if w.Code != http.StatusForbidden {
		t.Fatalf("origem externa: %d, quer 403", w.Code)
	}
	w = httptest.NewRecorder()
	s.hSegredoEmbutido(w, req("DELETE", "/properties/_segredo", ""), "properties")
	if _, ok := c.m["emb_ai_properties"]; ok {
		t.Fatal("DELETE não apagou")
	}
}
