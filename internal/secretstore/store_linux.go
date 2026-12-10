//go:build linux

package secretstore

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
)

type linuxStore struct{}

func New() Store { return linuxStore{} }

func temSecretTool() bool {
	_, err := exec.LookPath("secret-tool")
	return err == nil
}

func (s linuxStore) arquivo(nome string) (string, error) {
	base, err := paths.DadosLunor()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, "cofre")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	return filepath.Join(dir, nome+".secret"), nil
}

func (s linuxStore) Guardar(nome string, valor []byte) error {
	if temSecretTool() {
		cmd := exec.Command("secret-tool", "store", "--label", servico+"/"+nome, "servico", servico, "conta", nome)
		cmd.Stdin = bytes.NewReader(valor)
		if err := cmd.Run(); err == nil {
			return nil
		}
	}
	// fallback: arquivo 0600 (proteção limitada; Linux é alvo de desenvolvimento).
	p, err := s.arquivo(nome)
	if err != nil {
		return err
	}
	return os.WriteFile(p, valor, 0o600)
}

func (s linuxStore) Ler(nome string) ([]byte, error) {
	if temSecretTool() {
		cmd := exec.Command("secret-tool", "lookup", "servico", servico, "conta", nome)
		var out bytes.Buffer
		cmd.Stdout = &out
		if err := cmd.Run(); err == nil && out.Len() > 0 {
			return out.Bytes(), nil
		}
	}
	p, err := s.arquivo(nome)
	if err != nil {
		return nil, err
	}
	b, err := os.ReadFile(p)
	if os.IsNotExist(err) {
		return nil, nil
	}
	return b, err
}

func (s linuxStore) Apagar(nome string) error {
	if temSecretTool() {
		_ = exec.Command("secret-tool", "clear", "servico", servico, "conta", nome).Run()
	}
	p, err := s.arquivo(nome)
	if err != nil {
		return err
	}
	if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}
