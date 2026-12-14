package server

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
)

// Registro estruturado (CORE-014): uma linha JSON por evento em
// ~/Lunor/logs/launcher.log, com rotação em 5 MB (mantém 3 arquivos).
// Nunca registrar token, senha, e-mail, CPF/CNPJ ou valores financeiros.
var regMu sync.Mutex

const regMax = 5 << 20

func arquivoRegistro() string {
	base, err := paths.DadosLunor()
	if err != nil {
		return ""
	}
	d := filepath.Join(base, "logs")
	_ = os.MkdirAll(d, 0o700)
	return filepath.Join(d, "launcher.log")
}

// Registrar grava um evento. campos devem ser técnicos (ids, tempos, códigos).
func Registrar(nivel, operacao, msg string, campos map[string]any) {
	regMu.Lock()
	defer regMu.Unlock()
	arq := arquivoRegistro()
	if arq == "" {
		return
	}
	if st, err := os.Stat(arq); err == nil && st.Size() > regMax {
		_ = os.Remove(arq + ".2")
		_ = os.Rename(arq+".1", arq+".2")
		_ = os.Rename(arq, arq+".1")
	}
	ev := map[string]any{"em": time.Now().UTC().Format(time.RFC3339Nano), "nivel": nivel, "op": operacao, "msg": msg}
	for k, v := range campos {
		if k == "token" || k == "email" || k == "senha" {
			continue
		}
		ev[k] = v
	}
	b, _ := json.Marshal(ev)
	f, err := os.OpenFile(arq, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return
	}
	defer f.Close()
	_, _ = f.Write(append(b, '\n'))
}
