package server

import (
	"crypto/rand"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/backup"
	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
)

const chaveBackup = "backup.chave"

func (s *Server) chaveDeBackup() ([]byte, error) {
	k, err := s.cofre.Ler(chaveBackup)
	if err == nil && len(k) == 32 {
		return k, nil
	}
	k = make([]byte, 32)
	if _, err := rand.Read(k); err != nil {
		return nil, err
	}
	return k, s.cofre.Guardar(chaveBackup, k)
}

func pastasBackup() (perfis, destino string, err error) {
	base, err := paths.DadosLunor()
	if err != nil {
		return "", "", err
	}
	destino, err = paths.PastaBackup()
	if err != nil {
		return "", "", err
	}
	return filepath.Join(base, "perfis"), filepath.Join(destino, "automatico"), nil
}

// BackupAutomatico roda um backup agora e depois a cada 24h (CORE-004).
func (s *Server) BackupAutomatico() {
	fazer := func() {
		if s.cofre == nil {
			return
		}
		k, err := s.chaveDeBackup()
		if err != nil {
			Registrar("erro", "backup", "sem chave de backup", nil)
			return
		}
		perfis, dest, err := pastasBackup()
		if err != nil {
			return
		}
		ini := time.Now()
		arq, err := backup.Criar(perfis, dest, k, 7)
		if err != nil {
			Registrar("erro", "backup", err.Error(), nil)
			return
		}
		Registrar("info", "backup", "backup criado", map[string]any{"arquivo": filepath.Base(arq), "ms": time.Since(ini).Milliseconds()})
	}
	time.Sleep(2 * time.Minute)
	fazer()
	t := time.NewTicker(24 * time.Hour)
	for range t.C {
		fazer()
	}
}

// hBackups lista (GET) e restaura (POST ?arquivo=) os backups (CORE-005).
func (s *Server) hBackups(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.exigirAuth(w, r); !ok {
		return
	}
	perfis, dest, err := pastasBackup()
	if err != nil {
		erro(w, 500, "pasta de backup indisponível")
		return
	}
	switch r.Method {
	case http.MethodGet:
		type item struct {
			Arquivo string    `json:"arquivo"`
			Em      time.Time `json:"em"`
			Bytes   int64     `json:"bytes"`
		}
		out := []item{}
		for _, p := range backup.Listar(dest) {
			if st, err := os.Stat(p); err == nil {
				out = append(out, item{filepath.Base(p), st.ModTime(), st.Size()})
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(out)
	case http.MethodPost:
		nome := filepath.Base(r.URL.Query().Get("arquivo"))
		if !strings.HasPrefix(nome, backup.Prefixo) || !strings.HasSuffix(nome, ".lbk") {
			erro(w, 400, "arquivo inválido")
			return
		}
		s.mu.Lock()
		for _, e := range s.apps {
			if e.Aberto {
				s.mu.Unlock()
				erro(w, 409, "feche os sistemas abertos antes de restaurar")
				return
			}
		}
		s.mu.Unlock()
		k, err := s.chaveDeBackup()
		if err != nil {
			erro(w, 500, "sem chave de backup")
			return
		}
		if err := backup.Restaurar(filepath.Join(dest, nome), perfis, k); err != nil {
			Registrar("erro", "restauracao", err.Error(), nil)
			erro(w, 500, "não foi possível restaurar: "+err.Error())
			return
		}
		Registrar("info", "restauracao", "dados restaurados", map[string]any{"arquivo": nome})
		w.WriteHeader(http.StatusNoContent)
	default:
		erro(w, 405, "método não permitido")
	}
}
