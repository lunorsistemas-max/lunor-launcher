//go:build darwin

package secretstore

import (
	"bytes"
	"errors"
	"os/exec"
	"strings"
)

type macStore struct{}

func New() Store { return macStore{} }

// Usa /usr/bin/security (sem cgo). A conta é o nome lógico do segredo.
func (macStore) Guardar(nome string, valor []byte) error {
	// -U atualiza se já existir; -w passa a senha; -s serviço; -a conta.
	cmd := exec.Command("/usr/bin/security", "add-generic-password",
		"-U", "-s", servico, "-a", nome, "-w", string(valor))
	var errb bytes.Buffer
	cmd.Stderr = &errb
	if err := cmd.Run(); err != nil {
		return errors.New("Keychain: " + strings.TrimSpace(errb.String()))
	}
	return nil
}

func (macStore) Ler(nome string) ([]byte, error) {
	cmd := exec.Command("/usr/bin/security", "find-generic-password",
		"-s", servico, "-a", nome, "-w")
	var out, errb bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &errb
	if err := cmd.Run(); err != nil {
		// item inexistente -> trata como vazio
		if strings.Contains(errb.String(), "could not be found") || strings.Contains(err.Error(), "exit status 44") {
			return nil, nil
		}
		return nil, errors.New("Keychain: " + strings.TrimSpace(errb.String()))
	}
	return bytes.TrimRight(out.Bytes(), "\n"), nil
}

func (macStore) Apagar(nome string) error {
	cmd := exec.Command("/usr/bin/security", "delete-generic-password",
		"-s", servico, "-a", nome)
	_ = cmd.Run() // idempotente: ignora "not found"
	return nil
}
