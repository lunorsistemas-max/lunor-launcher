package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/lunorsistemas-max/lunor-launcher/internal/supa"
)

// Testes dinâmicos contra o roteador completo (auditoria 3.8.5, fichas 41–50).
func novoAlvo() http.Handler {
	web := fstest.MapFS{"launcher/index.html": {Data: []byte("<html></html>")}}
	return New(web, supa.New(), nil).Handler()
}

func reqA(m, url, origem, remoto string, corpo string) *http.Request {
	r := httptest.NewRequest(m, url, strings.NewReader(corpo))
	r.RemoteAddr = remoto
	if origem != "" {
		r.Header.Set("Origin", origem)
	}
	return r
}

func TestAtaqueForaDoLoopback(t *testing.T) {
	h := novoAlvo()
	for _, u := range []string{"/", "/api/estado", "/config.json", "/api/instalar?app=rms"} {
		rr := httptest.NewRecorder()
		h.ServeHTTP(rr, reqA("GET", u, "", "192.168.0.10:5555", ""))
		if rr.Code != http.StatusForbidden {
			t.Errorf("%s fora do loopback: %d", u, rr.Code)
		}
	}
}

func TestAtaqueOrigemExterna(t *testing.T) {
	h := novoAlvo()
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, reqA("POST", "/api/remover?app=rms", "https://site-malicioso.com", "127.0.0.1:5555", ""))
	if rr.Code != http.StatusForbidden {
		t.Fatalf("CSRF de origem externa passou: %d", rr.Code)
	}
	r := reqA("POST", "/api/cancelar?app=rms", "", "127.0.0.1:5555", "")
	r.Header.Set("Sec-Fetch-Site", "cross-site")
	rr = httptest.NewRecorder()
	h.ServeHTTP(rr, r)
	if rr.Code != http.StatusForbidden {
		t.Fatalf("Sec-Fetch-Site cross-site passou: %d", rr.Code)
	}
}

func TestAtaqueSemToken(t *testing.T) {
	h := novoAlvo()
	for _, u := range []string{"/api/instalar?app=rms", "/api/abrir?app=rms", "/api/remover?app=rms"} {
		rr := httptest.NewRecorder()
		h.ServeHTTP(rr, reqA("POST", u, "", "127.0.0.1:5555", ""))
		if rr.Code != http.StatusUnauthorized && rr.Code != http.StatusForbidden {
			t.Errorf("%s sem token: %d", u, rr.Code)
		}
	}
}

func TestAtaqueRajada(t *testing.T) {
	h := novoAlvo()
	bloqueou := false
	for i := 0; i < limitePorJan+20; i++ {
		rr := httptest.NewRecorder()
		h.ServeHTTP(rr, reqA("GET", "/api/estado", "", "127.0.0.1:5555", ""))
		if rr.Code == http.StatusTooManyRequests {
			bloqueou = true
			break
		}
	}
	if !bloqueou {
		t.Fatal("rajada não foi limitada")
	}
}

func TestAtaquePathTraversal(t *testing.T) {
	h := novoAlvo()
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, reqA("POST", "/api/remover?app=..%2F..%2Fwindows", "", "127.0.0.1:5555", ""))
	if rr.Code != http.StatusBadRequest {
		t.Fatalf("path traversal no app: %d", rr.Code)
	}
}
