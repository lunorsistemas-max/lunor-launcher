package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestAppValido(t *testing.T) {
	for _, ok := range []string{"finance", "rms", "properties", "nexus-2"} {
		if !appValido(ok) {
			t.Errorf("%q deveria ser válido", ok)
		}
	}
	for _, ruim := range []string{"", "../x", "A", "a/b", "fin%2e", "x\x00"} {
		if appValido(ruim) {
			t.Errorf("%q deveria ser inválido", ruim)
		}
	}
}

func TestLimitador(t *testing.T) {
	l := &limitador{}
	agora := time.Now()
	for i := 0; i < limitePorJan; i++ {
		if !l.permitir(agora) {
			t.Fatal("bloqueou antes do limite")
		}
	}
	if l.permitir(agora) {
		t.Fatal("não bloqueou acima do limite")
	}
	if !l.permitir(agora.Add(limiteJanela)) {
		t.Fatal("não liberou na janela seguinte")
	}
}

func TestProtegidoHeadersEApp(t *testing.T) {
	h := protegido(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) }))
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, httptest.NewRequest("GET", "/api/estado", nil))
	if rr.Header().Get("X-Content-Type-Options") != "nosniff" || rr.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("headers de segurança ausentes")
	}
	rr = httptest.NewRecorder()
	h.ServeHTTP(rr, httptest.NewRequest("GET", "/api/abrir?app=../../x", nil))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("app inválido passou: %d", rr.Code)
	}
}
