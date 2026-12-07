package server

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func webFalso() fstest.MapFS {
	return fstest.MapFS{
		"embutidos/cargo3d/index.html":  {Data: []byte("<html><head></head><body>cargo</body></html>")},
		"embutidos/cargo3d/assets/a.js": {Data: []byte("console.log(1)")},
		"launcher/index.html":           {Data: []byte("segredo do launcher")},
	}
}

func TestServeEmbutido(t *testing.T) {
	a := &appServer{web: webFalso(), email: map[string]string{}}
	casos := []struct{ url, contem, tipo string }{
		{"/cargo3d/", "cargo", "text/html"},
		{"/cargo3d/assets/a.js", "console.log", "text/javascript"},
		{"/cargo3d/../launcher/index.html", "cargo", "text/html"}, // não sai da pasta do app
		{"/cargo3d/rota/inexistente", "cargo", "text/html"},       // SPA fallback
	}
	for _, c := range casos {
		req := httptest.NewRequest("GET", "http://127.0.0.1/x", nil)
		req.URL.Path = c.url
		req.RemoteAddr = "127.0.0.1:5000"
		rec := httptest.NewRecorder()
		a.serve(rec, req)
		corpo := rec.Body.String()
		if rec.Code != 200 || !strings.Contains(corpo, c.contem) || strings.Contains(corpo, "segredo") {
			t.Errorf("%s: código %d corpo %q", c.url, rec.Code, corpo)
		}
		if !strings.HasPrefix(rec.Header().Get("Content-Type"), c.tipo) {
			t.Errorf("%s: tipo %q", c.url, rec.Header().Get("Content-Type"))
		}
	}
}

func TestEstadoMostraEmbutidoInstalado(t *testing.T) {
	s := New(webFalso(), nil, nil)
	req := httptest.NewRequest("GET", "/api/estado", nil)
	req.RemoteAddr = "127.0.0.1:5000"
	rec := httptest.NewRecorder()
	s.hEstado(rec, req)
	var r struct {
		Apps map[string]struct{ Instalado string } `json:"apps"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &r); err != nil {
		t.Fatal(err)
	}
	if r.Apps["cargo3d"].Instalado == "" {
		t.Fatalf("cargo3d deveria aparecer instalado: %s", rec.Body.String())
	}
}
