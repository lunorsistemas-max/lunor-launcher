package supa

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestRepeteFalhaTemporaria(t *testing.T) {
	var n int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if atomic.AddInt32(&n, 1) < 3 {
			w.WriteHeader(503)
			return
		}
		w.WriteHeader(200)
	}))
	defer srv.Close()
	c := &Client{http: &http.Client{Timeout: 5 * time.Second}}
	req, _ := http.NewRequest("GET", srv.URL, nil)
	resp, err := c.do(req)
	if err != nil || resp.StatusCode != 200 || n != 3 {
		t.Fatalf("esperava sucesso na 3ª tentativa: %v %v n=%d", err, resp, n)
	}
}

func TestNaoRepetePost(t *testing.T) {
	var n int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { atomic.AddInt32(&n, 1); w.WriteHeader(503) }))
	defer srv.Close()
	c := &Client{http: &http.Client{Timeout: 5 * time.Second}}
	req, _ := http.NewRequest("POST", srv.URL, nil)
	c.do(req)
	if n != 1 {
		t.Fatalf("POST repetido %d vezes", n)
	}
}
