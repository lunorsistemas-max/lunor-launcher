package server

import (
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Proteções transversais do servidor local (auditoria 3.8.5, fichas de
// tamanho de requisição, rate limit, headers de segurança e validação de app).

const (
	limiteCorpo  = 32 << 20 // 32 MiB: maior payload legítimo (finance/cifrar)
	limiteJanela = time.Second
	limitePorJan = 60 // requisições /api por segundo
)

var reApp = regexp.MustCompile(`^[a-z][a-z0-9-]{1,31}$`)

// appValido barra ids de app fora do padrão (path traversal, enumeração).
func appValido(app string) bool { return reApp.MatchString(app) }

type limitador struct {
	mu     sync.Mutex
	inicio time.Time
	n      int
}

func (l *limitador) permitir(agora time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if agora.Sub(l.inicio) >= limiteJanela {
		l.inicio, l.n = agora, 0
	}
	l.n++
	return l.n <= limitePorJan
}

// protegido envolve o roteador com headers de segurança, limite de corpo,
// rate limit em /api e validação do parâmetro app.
func protegido(prox http.Handler) http.Handler {
	lim := &limitador{}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "SAMEORIGIN")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			h.Set("Cache-Control", "no-store")
			if !lim.permitir(time.Now()) {
				erro(w, http.StatusTooManyRequests, "muitas requisições, aguarde")
				return
			}
			if app := r.URL.Query().Get("app"); app != "" && !appValido(app) {
				erro(w, http.StatusBadRequest, "app inválido")
				return
			}
		}
		if r.Body != nil {
			r.Body = http.MaxBytesReader(w, r.Body, limiteCorpo)
		}
		prox.ServeHTTP(w, r)
	})
}
