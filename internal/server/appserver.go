package server

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
)

// appServer serve os sistemas instalados numa porta loopback própria e injeta o
// SSO (window.__LUNOR_SSO__) sem expor a chave de cifra ao navegador.
type appServer struct {
	ln      net.Listener
	baseURL string

	web fs.FS // front-end embutido (raiz = apps/), de onde saem os apps embutidos

	mu    sync.Mutex
	email map[string]string // app -> email da sessão atual
}

func NovoAppServer() (*appServer, error) {
	// Porta fixa para os sistemas (origem estável => cada sistema mantém sua
	// sessão). Cai para porta efêmera só se a fixa estiver ocupada.
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", config.PortaApps))
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return nil, err
		}
	}
	a := &appServer{
		ln:      ln,
		baseURL: "http://" + ln.Addr().String(),
		email:   map[string]string{},
	}
	srv := &http.Server{Handler: http.HandlerFunc(a.serve), ReadHeaderTimeout: 10 * time.Second}
	go srv.Serve(ln)
	return a, nil
}

func (a *appServer) urlPara(app, email string) string {
	a.mu.Lock()
	a.email[app] = email
	a.mu.Unlock()
	return a.baseURL + "/" + app + "/"
}

func (a *appServer) serve(w http.ResponseWriter, r *http.Request) {
	if !loopback(r) {
		http.Error(w, "acesso negado", http.StatusForbidden)
		return
	}
	parts := strings.SplitN(strings.TrimPrefix(r.URL.Path, "/"), "/", 2)
	app := parts[0]
	if app == "" {
		http.NotFound(w, r)
		return
	}
	rel := "index.html"
	if len(parts) == 2 && parts[1] != "" {
		rel = parts[1]
	}
	if _, ok := config.Embutido(app); ok {
		a.serveEmbutido(w, r, app, rel)
		return
	}
	dir, err := paths.PastaApp(app)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	clean := filepath.Clean(filepath.Join(dir, rel))
	if !strings.HasPrefix(clean, filepath.Clean(dir)+string(os.PathSeparator)) && clean != filepath.Clean(dir) {
		http.Error(w, "caminho inválido", http.StatusForbidden)
		return
	}
	b, err := os.ReadFile(clean)
	if err != nil {
		// SPA fallback para index
		b, err = os.ReadFile(filepath.Join(dir, "index.html"))
		if err != nil {
			http.NotFound(w, r)
			return
		}
		rel = "index.html"
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if strings.HasSuffix(rel, "index.html") {
		a.mu.Lock()
		email := a.email[app]
		a.mu.Unlock()
		b = injetarSSO(b, email)
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(b)
		return
	}
	w.Header().Set("Content-Type", tipoPorNome(rel))
	http.ServeContent(w, r, rel, time.Time{}, bytes.NewReader(b))
}

// injetarSSO insere window.__LUNOR_SSO__ logo após <head>, sem a chave de cifra.
func injetarSSO(html []byte, email string) []byte {
	payload, _ := json.Marshal(map[string]string{"email": email})
	script := []byte(`<script>window.__LUNOR_SSO__=` + string(payload) + `;</script>`)
	lower := bytes.ToLower(html)
	if i := bytes.Index(lower, []byte("<head>")); i >= 0 {
		pos := i + len("<head>")
		out := make([]byte, 0, len(html)+len(script))
		out = append(out, html[:pos]...)
		out = append(out, script...)
		out = append(out, html[pos:]...)
		return out
	}
	return append(script, html...)
}

// serveEmbutido serve um app que vem dentro do binário (web/apps/embutidos/<app>).
func (a *appServer) serveEmbutido(w http.ResponseWriter, r *http.Request, app, rel string) {
	if a.web == nil {
		http.NotFound(w, r)
		return
	}
	limpo := path.Clean("/" + rel)[1:] // sem "..": Clean de caminho absoluto não sobe da raiz
	if limpo == "" {
		limpo = "index.html"
	}
	base := "embutidos/" + app + "/"
	b, err := lerFS(a.web, base+limpo)
	if err != nil {
		b, err = lerFS(a.web, base+"index.html") // SPA fallback
		if err != nil {
			http.NotFound(w, r)
			return
		}
		limpo = "index.html"
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Type", tipoPorNome(limpo))
	http.ServeContent(w, r, limpo, time.Time{}, bytes.NewReader(b))
}

func lerFS(f fs.FS, nome string) ([]byte, error) {
	arq, err := f.Open(nome)
	if err != nil {
		return nil, err
	}
	defer arq.Close()
	if st, err := arq.Stat(); err != nil || st.IsDir() {
		return nil, fs.ErrNotExist
	}
	return io.ReadAll(arq)
}
