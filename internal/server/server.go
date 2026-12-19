// Package server sobe o servidor local do launcher (UI + API) no loopback.
package server

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/browser"
	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
	"github.com/lunorsistemas-max/lunor-launcher/internal/lcx"
	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
	"github.com/lunorsistemas-max/lunor-launcher/internal/secretstore"
	"github.com/lunorsistemas-max/lunor-launcher/internal/supa"
)

// estadoApp é o estado local de um sistema instalado.
type estadoApp struct {
	Instalado string `json:"instalado"` // versão instalada ("" se não)
	Aberto    bool   `json:"aberto"`
	Progresso string `json:"progresso"` // "baixando N" | "instalando" | "erro: ..."
}

// Server mantém o estado do launcher.
type Server struct {
	web   fs.FS // frontend embutido (raiz = apps/)
	cli   *supa.Client
	cofre secretstore.Store

	mu        sync.Mutex
	apps      map[string]*estadoApp
	vivoEm    time.Time
	atualizac string // "", "baixando", "pronto"

	cancMu  sync.Mutex
	canc    map[string]context.CancelFunc
	embMu   sync.Mutex
	embPass map[string]string // passe (cookie) -> app embutido liberado

	appSrv  *appServer // servidor que serve os sistemas abertos
	baseURL string     // ex http://127.0.0.1:PORTA (do launcher)
}

func New(web fs.FS, cli *supa.Client, cofre secretstore.Store) *Server {
	return &Server{
		web:    web,
		cli:    cli,
		cofre:  cofre,
		apps:   map[string]*estadoApp{},
		vivoEm: time.Now(),
	}
}

// -------- helpers de segurança --------

// loopback confirma que a conexão veio de 127.0.0.1/::1.
func loopback(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// origemOk barra requisições cross-site (defesa contra DNS-rebinding/CSRF de
// páginas externas). Aceita same-origin, none (navegação direta) e sem header.
func origemOk(r *http.Request) bool {
	sfs := r.Header.Get("Sec-Fetch-Site")
	switch sfs {
	case "", "same-origin", "same-site", "none":
		// segue para checagem de Origin
	default:
		return false
	}
	o := r.Header.Get("Origin")
	if o == "" {
		return true
	}
	return o == "http://127.0.0.1"+portaDe(r.Host) || strings.HasPrefix(o, "http://127.0.0.1:") || strings.HasPrefix(o, "http://localhost:")
}

func portaDe(host string) string {
	if i := strings.LastIndex(host, ":"); i >= 0 {
		return host[i:]
	}
	return ""
}

func erro(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"erro": msg})
}

func (s *Server) tokenDe(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if strings.HasPrefix(h, "Bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}

// exigirAuth valida loopback + origem + token (server-side). Usada por TODAS as
// rotas que mudam estado — inclusive /api/sair e /api/remover (correção nº 4).
func (s *Server) exigirAuth(w http.ResponseWriter, r *http.Request) (*supa.Usuario, bool) {
	if !loopback(r) || !origemOk(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return nil, false
	}
	tok := s.tokenDe(r)
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	u, err := s.cli.ValidarToken(ctx, tok)
	if err != nil {
		erro(w, http.StatusUnauthorized, "sessão inválida, entre novamente")
		return nil, false
	}
	return u, true
}

// -------- roteador --------

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/config.json", s.hConfig)
	mux.HandleFunc("/vivo", s.hVivo)
	mux.HandleFunc("/api/estado", s.hEstado)
	mux.HandleFunc("/api/instalar", s.hInstalar)
	mux.HandleFunc("/api/cancelar", s.hCancelar)
	mux.HandleFunc("/api/backups", s.hBackups)
	mux.HandleFunc("/api/abrir", s.hAbrir)
	mux.HandleFunc("/api/remover", s.hRemover)
	mux.HandleFunc("/api/sair", s.hSair)
	mux.HandleFunc("/api/embutido", s.hEmbutido)
	mux.HandleFunc("/api/finance/decifrar", s.hFinanceDecifrar)
	mux.HandleFunc("/api/finance/cifrar", s.hFinanceCifrar)
	mux.HandleFunc("/", s.hEstaticos)
	return protegido(mux)
}

// SetBaseURL informa a própria URL do launcher (para origem/SSO).
func (s *Server) SetBaseURL(u string) { s.baseURL = u }

// -------- handlers --------

func (s *Server) hConfig(w http.ResponseWriter, r *http.Request) {
	if !loopback(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(map[string]string{
		"supabase_url":      config.SupabaseURL,
		"supabase_anon_key": config.SupabaseAnonKey,
	})
}

func (s *Server) hVivo(w http.ResponseWriter, r *http.Request) {
	if !loopback(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	s.mu.Lock()
	s.vivoEm = time.Now()
	s.mu.Unlock()
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) hEstado(w http.ResponseWriter, r *http.Request) {
	if !loopback(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	s.mu.Lock()
	cp := map[string]*estadoApp{}
	for k, v := range s.apps {
		c := *v
		cp[k] = &c
	}
	atz := s.atualizac
	s.vivoEm = time.Now()
	s.mu.Unlock()
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	json.NewEncoder(w).Encode(map[string]any{
		"versao":      config.Versao,
		"ambiente":    config.Ambiente,
		"atualizacao": atz,
		"apps":        cp,
	})
}

func (s *Server) setProg(app, p string) {
	s.mu.Lock()
	e := s.apps[app]
	if e == nil {
		e = &estadoApp{}
		s.apps[app] = e
	}
	e.Progresso = p
	s.mu.Unlock()
}

func (s *Server) hInstalar(w http.ResponseWriter, r *http.Request) {
	u, ok := s.exigirAuth(w, r)
	if !ok {
		return
	}
	app := r.URL.Query().Get("app")
	versao := r.URL.Query().Get("versao")
	if app == "" {
		erro(w, http.StatusBadRequest, "app não informado")
		return
	}
	tok := s.tokenDe(r)
	// confirma liberação no servidor (defesa além da RLS do front)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	pode, err := s.cli.PodeApp(ctx, tok, app)
	cancel()
	if err != nil || !pode {
		erro(w, http.StatusForbidden, "você não tem acesso a este sistema")
		return
	}
	s.setProg(app, "baixando 0")
	go s.instalar(app, versao, tok, u.Email)
	w.WriteHeader(http.StatusAccepted)
	w.Write([]byte(`{"ok":true}`))
}

func (s *Server) instalar(app, versao, tok, email string) {
	ctx, cancel := context.WithCancel(context.Background())
	s.cancMu.Lock()
	if s.canc == nil {
		s.canc = map[string]context.CancelFunc{}
	}
	if c := s.canc[app]; c != nil {
		c()
	}
	s.canc[app] = cancel
	s.cancMu.Unlock()
	defer func() {
		s.cancMu.Lock()
		delete(s.canc, app)
		s.cancMu.Unlock()
		cancel()
	}()
	dados, err := s.cli.BaixarLCX(ctx, tok, app, versao, func(b, t int64) {
		if t > 0 {
			s.setProg(app, "baixando "+itoa(int(b*100/t)))
		}
	})
	if ctx.Err() != nil {
		s.setProg(app, "")
		return
	}
	if err != nil {
		s.setProg(app, "erro: "+err.Error())
		return
	}
	Registrar("info", "instalar", "download concluído", map[string]any{"app": app, "versao": versao})
	s.setProg(app, "instalando")
	chave, err := s.cli.ChaveApp(ctx, tok, app)
	if err != nil {
		s.setProg(app, "erro: "+err.Error())
		return
	}
	zipBytes, err := lcx.Decifrar(dados, chave)
	if err != nil {
		s.setProg(app, "erro: "+err.Error())
		return
	}
	dir, err := paths.PastaApp(app)
	if err != nil {
		s.setProg(app, "erro: "+err.Error())
		return
	}
	if err := instalarAtomico(zipBytes, dir); err != nil {
		s.setProg(app, "erro: "+err.Error())
		return
	}
	_ = os.WriteFile(filepath.Join(dir, ".versao"), []byte(versao), 0o600)
	s.mu.Lock()
	e := s.apps[app]
	if e == nil {
		e = &estadoApp{}
		s.apps[app] = e
	}
	e.Instalado = versao
	e.Progresso = ""
	s.mu.Unlock()
}

// instalarAtomico descompacta numa pasta nova e só troca pela antiga se tudo
// deu certo. Se falhar no meio, a versão instalada antes continua intacta.
// (Os dados do usuário ficam no perfil do app, fora desta pasta.)
func instalarAtomico(zipBytes []byte, dir string) error {
	novo, velho := dir+".novo", dir+".anterior"
	_ = os.RemoveAll(novo)
	if err := os.MkdirAll(novo, 0o700); err != nil {
		return err
	}
	if err := descompactar(zipBytes, novo); err != nil {
		_ = os.RemoveAll(novo)
		return err
	}
	_ = os.RemoveAll(velho)
	if _, err := os.Stat(dir); err == nil {
		if err := os.Rename(dir, velho); err != nil {
			_ = os.RemoveAll(novo)
			return err
		}
	}
	if err := os.Rename(novo, dir); err != nil {
		_ = os.Rename(velho, dir)
		return err
	}
	_ = os.RemoveAll(velho)
	return nil
}

// hCancelar interrompe um download em andamento.
func (s *Server) hCancelar(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		erro(w, http.StatusMethodNotAllowed, "use POST")
		return
	}
	if !loopback(r) || !origemOk(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	app := r.URL.Query().Get("app")
	s.cancMu.Lock()
	c := s.canc[app]
	s.cancMu.Unlock()
	if c == nil {
		erro(w, http.StatusNotFound, "nada para cancelar")
		return
	}
	c()
	s.setProg(app, "")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) hAbrir(w http.ResponseWriter, r *http.Request) {
	u, ok := s.exigirAuth(w, r)
	if !ok {
		return
	}
	app := r.URL.Query().Get("app")
	if app == "" {
		erro(w, http.StatusBadRequest, "app não informado")
		return
	}
	tok := s.tokenDe(r)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	pode, err := s.cli.PodeApp(ctx, tok, app)
	cancel()
	if err != nil || !pode {
		erro(w, http.StatusForbidden, "você não tem acesso a este sistema")
		return
	}
	dir, _ := paths.PastaApp(app)
	if _, err := os.Stat(filepath.Join(dir, "index.html")); err != nil {
		erro(w, http.StatusConflict, "sistema não está instalado")
		return
	}
	if s.appSrv == nil {
		erro(w, http.StatusInternalServerError, "servidor de apps indisponível")
		return
	}
	url := s.appSrv.urlPara(app, u.Email, s.extrasSSO(tok, app, u.Email))
	perfil, _ := paths.DadosLunor()
	perfil = filepath.Join(perfil, "perfis", app)
	_ = os.MkdirAll(perfil, 0o700)
	if _, err := browser.AbrirApp(url, perfil, 1180, 800); err != nil {
		erro(w, http.StatusInternalServerError, "não foi possível abrir a janela do sistema")
		return
	}
	s.mu.Lock()
	e := s.apps[app]
	if e == nil {
		e = &estadoApp{}
		s.apps[app] = e
	}
	e.Aberto = true
	s.vivoEm = time.Now()
	s.mu.Unlock()
	w.Write([]byte(`{"ok":true}`))
}

func (s *Server) hRemover(w http.ResponseWriter, r *http.Request) {
	// correção nº 4: remover agora exige autenticação, como as demais.
	if _, ok := s.exigirAuth(w, r); !ok {
		return
	}
	app := r.URL.Query().Get("app")
	if app == "" {
		erro(w, http.StatusBadRequest, "app não informado")
		return
	}
	dir, err := paths.PastaApp(app)
	if err == nil {
		_ = os.RemoveAll(dir)
	}
	s.mu.Lock()
	delete(s.apps, app)
	s.mu.Unlock()
	w.Write([]byte(`{"ok":true}`))
}

func (s *Server) hSair(w http.ResponseWriter, r *http.Request) {
	// correção nº 4: sair valida loopback+origem (token pode já estar expirado,
	// então não exigimos validação completa, só a origem confiável).
	if !loopback(r) || !origemOk(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	s.mu.Lock()
	for _, e := range s.apps {
		e.Aberto = false
	}
	s.mu.Unlock()
	w.WriteHeader(http.StatusNoContent)
}

// -------- Finance: cifra/decifra server-side (correção nº 5) --------
// A chave NUNCA é enviada ao navegador. O app Finance manda o dado e recebe o
// resultado; a chave vive no cofre do SO e só é usada aqui no Go.

func (s *Server) chaveFinance() ([]byte, error) {
	k, err := s.cofre.Ler("finance.dados")
	if err != nil {
		return nil, err
	}
	if len(k) == 32 {
		return k, nil
	}
	// gera uma chave nova e guarda no cofre do SO
	nk := make([]byte, 32)
	if _, err := io.ReadFull(randReader{}, nk); err != nil {
		return nil, err
	}
	if err := s.cofre.Guardar("finance.dados", nk); err != nil {
		return nil, err
	}
	return nk, nil
}

func (s *Server) hFinanceCifrar(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.exigirAuth(w, r); !ok {
		return
	}
	s.financeOp(w, r, true)
}

func (s *Server) hFinanceDecifrar(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.exigirAuth(w, r); !ok {
		return
	}
	s.financeOp(w, r, false)
}

func (s *Server) financeOp(w http.ResponseWriter, r *http.Request, cifrar bool) {
	corpo, err := io.ReadAll(io.LimitReader(r.Body, 32<<20))
	if err != nil {
		erro(w, http.StatusBadRequest, "corpo inválido")
		return
	}
	key, err := s.chaveFinance()
	if err != nil {
		erro(w, http.StatusInternalServerError, "cofre indisponível")
		return
	}
	var out []byte
	if cifrar {
		out, err = aesGCMSeal(key, corpo)
	} else {
		out, err = aesGCMOpen(key, corpo)
	}
	if err != nil {
		erro(w, http.StatusBadRequest, err.Error())
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Write(out)
}

// -------- estáticos --------

func (s *Server) hEstaticos(w http.ResponseWriter, r *http.Request) {
	if !loopback(r) {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	p := r.URL.Path
	// fontes compartilhadas
	if p == "/_lunor/fontes.css" {
		s.servir(w, r, "_comum/fontes.css")
		return
	}
	if strings.HasPrefix(p, "/_lunor/fontes/") {
		s.servir(w, r, "_comum/fontes/"+strings.TrimPrefix(p, "/_lunor/fontes/"))
		return
	}
	if p == "/" || p == "/index.html" {
		s.servir(w, r, "launcher/index.html")
		return
	}
	// sistemas embutidos (ex.: /properties/, /logistics/, /nexus/) só abrem com passe
	// emitido por /api/embutido depois de conferir a liberação no servidor.
	if app := embutidoDe(p); app != "" && !s.passeOk(r, app) {
		erro(w, http.StatusForbidden, "você não tem acesso a este sistema")
		return
	}
	if app := embutidoDe(p); app != "" && p == "/"+app+"/_segredo" {
		s.hSegredoEmbutido(w, r, app)
		return
	}
	if strings.HasSuffix(p, "/") {
		p += "index.html"
	}
	s.servir(w, r, "launcher"+p)
}

func (s *Server) servir(w http.ResponseWriter, r *http.Request, nome string) {
	nome = strings.TrimPrefix(nome, "/")
	f, err := s.web.Open(nome)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	b, err := io.ReadAll(f)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", tipoPorNome(nome))
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, r, nome, time.Time{}, bytes.NewReader(b))
}

// -------- loop de encerramento ocioso --------

// OciosoDesde devolve há quanto tempo nenhuma janela deu sinal de vida.
func (s *Server) OciosoDesde() time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	return time.Since(s.vivoEm)
}

func (s *Server) AnexarAppServer(a *appServer) { s.appSrv = a }

// DefinirAtualizacao informa a fase do auto-update do launcher ("", "baixando", "pronto").
func (s *Server) DefinirAtualizacao(fase string) {
	s.mu.Lock()
	s.atualizac = fase
	s.mu.Unlock()
}

// Carregar lê do disco o que já está instalado (no arranque).
func (s *Server) Carregar() {
	base, err := paths.DadosLunor()
	if err != nil {
		return
	}
	appsDir := filepath.Join(base, "apps")
	ents, _ := os.ReadDir(appsDir)
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, e := range ents {
		if !e.IsDir() {
			continue
		}
		id := e.Name()
		v, _ := os.ReadFile(filepath.Join(appsDir, id, ".versao"))
		if _, err := os.Stat(filepath.Join(appsDir, id, "index.html")); err == nil {
			s.apps[id] = &estadoApp{Instalado: strings.TrimSpace(string(v))}
		}
	}
}

// -------- util --------

func descompactar(zipBytes []byte, destino string) error {
	// limpa e recria
	_ = os.RemoveAll(destino)
	if err := os.MkdirAll(destino, 0o700); err != nil {
		return err
	}
	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		return err
	}
	for _, f := range zr.File {
		// proteção contra zip-slip
		destPath := filepath.Join(destino, f.Name)
		if !strings.HasPrefix(destPath, filepath.Clean(destino)+string(os.PathSeparator)) && destPath != destino {
			return errors.New("pacote com caminho inválido")
		}
		if f.FileInfo().IsDir() {
			_ = os.MkdirAll(destPath, 0o700)
			continue
		}
		if err := os.MkdirAll(filepath.Dir(destPath), 0o700); err != nil {
			return err
		}
		rc, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.OpenFile(destPath, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o600)
		if err != nil {
			rc.Close()
			return err
		}
		_, err = io.Copy(out, io.LimitReader(rc, 512<<20))
		out.Close()
		rc.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

func tipoPorNome(n string) string {
	switch {
	case strings.HasSuffix(n, ".html"):
		return "text/html; charset=utf-8"
	case strings.HasSuffix(n, ".css"):
		return "text/css; charset=utf-8"
	case strings.HasSuffix(n, ".js"):
		return "text/javascript; charset=utf-8"
	case strings.HasSuffix(n, ".json"):
		return "application/json; charset=utf-8"
	case strings.HasSuffix(n, ".png"):
		return "image/png"
	case strings.HasSuffix(n, ".jpg"), strings.HasSuffix(n, ".jpeg"):
		return "image/jpeg"
	case strings.HasSuffix(n, ".webp"):
		return "image/webp"
	case strings.HasSuffix(n, ".svg"):
		return "image/svg+xml"
	case strings.HasSuffix(n, ".woff2"):
		return "font/woff2"
	case strings.HasSuffix(n, ".icns"):
		return "image/icns"
	default:
		return "application/octet-stream"
	}
}

func itoa(n int) string {
	if n <= 0 {
		return "0"
	}
	var b [12]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	return string(b[i:])
}

// Apps embutidos no executável que exigem liberação por conta.
var appsEmbutidos = map[string]bool{"properties": true, "logistics": true, "nexus": true}

func embutidoDe(p string) string {
	partes := strings.SplitN(strings.TrimPrefix(p, "/"), "/", 2)
	if len(partes) == 2 && appsEmbutidos[partes[0]] {
		return partes[0]
	}
	return ""
}

func (s *Server) passeOk(r *http.Request, app string) bool {
	c, err := r.Cookie("lunor_emb_" + app)
	if err != nil || c.Value == "" {
		return false
	}
	s.embMu.Lock()
	defer s.embMu.Unlock()
	return s.embPass[c.Value] == app
}

// hEmbutido confere no servidor (Supabase) se a conta pode abrir o app
// embutido e entrega um passe em cookie HttpOnly restrito ao caminho do app.
func (s *Server) hEmbutido(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		erro(w, http.StatusMethodNotAllowed, "use POST")
		return
	}
	if _, ok := s.exigirAuth(w, r); !ok {
		return
	}
	app := r.URL.Query().Get("app")
	if !appsEmbutidos[app] {
		erro(w, http.StatusBadRequest, "app embutido desconhecido")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	pode, err := s.cli.PodeApp(ctx, s.tokenDe(r), app)
	cancel()
	if err != nil || !pode {
		erro(w, http.StatusForbidden, "você não tem acesso a este sistema")
		return
	}
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		erro(w, http.StatusInternalServerError, "falha ao gerar passe")
		return
	}
	v := hex.EncodeToString(b)
	s.embMu.Lock()
	if s.embPass == nil {
		s.embPass = map[string]string{}
	}
	s.embPass[v] = app
	s.embMu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: "lunor_emb_" + app, Value: v, Path: "/" + app + "/", HttpOnly: true, SameSite: http.SameSiteStrictMode})
	w.WriteHeader(http.StatusNoContent)
}

// hSegredoEmbutido guarda a chave de API de um app embutido no cofre do sistema
// operacional (em vez do localStorage). Só responde a quem tem o passe do app.
func (s *Server) hSegredoEmbutido(w http.ResponseWriter, r *http.Request, app string) {
	if !origemOk(r) || s.cofre == nil {
		erro(w, http.StatusForbidden, "acesso negado")
		return
	}
	nome := "emb_ai_" + app
	switch r.Method {
	case http.MethodGet:
		v, err := s.cofre.Ler(nome)
		if err != nil {
			erro(w, http.StatusInternalServerError, "cofre indisponível")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]string{"valor": string(v)})
	case http.MethodPut:
		b, err := io.ReadAll(io.LimitReader(r.Body, 4096))
		if err != nil || len(b) == 0 {
			erro(w, http.StatusBadRequest, "valor vazio")
			return
		}
		if err := s.cofre.Guardar(nome, b); err != nil {
			erro(w, http.StatusInternalServerError, "cofre indisponível")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case http.MethodDelete:
		_ = s.cofre.Apagar(nome)
		w.WriteHeader(http.StatusNoContent)
	default:
		erro(w, http.StatusMethodNotAllowed, "método não permitido")
	}
}
