// Package update verifica e aplica atualizações do launcher com segurança.
//
// Correção de auditoria (problema nº 3): além do sha256, o pacote precisa de uma
// ASSINATURA ed25519 válida, conferida contra uma chave pública embutida cuja
// privada fica offline. Sem assinatura válida, o update é RECUSADO (fail-closed).
package update

import (
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
	"github.com/lunorsistemas-max/lunor-launcher/internal/supa"
)

// Status de atualização exposto ao front.
type Status struct {
	Fase   string // "", "baixando", "pronto"
	Versao string
}

// soAtual mapeia GOOS para o valor usado na coluna launcher.so.
func soAtual() string {
	switch runtime.GOOS {
	case "windows":
		return "windows"
	case "darwin":
		return "mac"
	default:
		return runtime.GOOS
	}
}

// maisNova compara "1.9.0" com "2.0.0" de forma simples (numérica por segmento).
func maisNova(remota, local string) bool {
	rp := strings.Split(remota, ".")
	lp := strings.Split(local, ".")
	for i := 0; i < len(rp) || i < len(lp); i++ {
		var a, b int
		if i < len(rp) {
			fmt.Sscanf(rp[i], "%d", &a)
		}
		if i < len(lp) {
			fmt.Sscanf(lp[i], "%d", &b)
		}
		if a != b {
			return a > b
		}
	}
	return false
}

// Verificar consulta o manifesto e devolve o release se houver versão mais nova.
func Verificar(ctx context.Context, cli *supa.Client) (*supa.Release, error) {
	rel, err := cli.UltimoRelease(ctx, soAtual())
	if err != nil || rel == nil {
		return nil, err
	}
	if !maisNova(rel.Versao, config.Versao) {
		return nil, nil
	}
	return rel, nil
}

// pubKey decodifica a chave pública embutida.
func pubKey() (ed25519.PublicKey, error) {
	if config.UpdatePubKeyB64 == "" {
		return nil, errors.New("chave pública de update não configurada")
	}
	b, err := base64.StdEncoding.DecodeString(config.UpdatePubKeyB64)
	if err != nil || len(b) != ed25519.PublicKeySize {
		return nil, errors.New("chave pública de update inválida")
	}
	return ed25519.PublicKey(b), nil
}

// Baixar baixa o binário do release, confere sha256 E a assinatura ed25519.
// Só devolve o caminho do arquivo baixado se TUDO conferir.
func Baixar(ctx context.Context, rel *supa.Release, destDir string) (string, error) {
	pk, err := pubKey()
	if err != nil {
		return "", fmt.Errorf("update recusado: %w", err)
	}
	if rel.Assinatura == "" {
		return "", errors.New("update recusado: release sem assinatura")
	}
	assinatura, err := base64.StdEncoding.DecodeString(rel.Assinatura)
	if err != nil || len(assinatura) != ed25519.SignatureSize {
		return "", errors.New("update recusado: assinatura malformada")
	}

	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, rel.URL, nil)
	hc := &http.Client{Timeout: 10 * time.Minute}
	resp, err := hc.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return "", fmt.Errorf("download do update falhou (%d)", resp.StatusCode)
	}
	dados, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", err
	}

	// 1) integridade por sha256
	soma := sha256.Sum256(dados)
	if !strings.EqualFold(hex.EncodeToString(soma[:]), rel.SHA256) {
		return "", errors.New("update recusado: sha256 não confere")
	}
	// 2) autenticidade por assinatura ed25519 (sobre os bytes do binário)
	if !ed25519.Verify(pk, dados, assinatura) {
		return "", errors.New("update recusado: assinatura inválida")
	}

	if err := os.MkdirAll(destDir, 0o700); err != nil {
		return "", err
	}
	nome := filepath.Join(destDir, "LunorLauncher-"+rel.Versao+".novo")
	if err := os.WriteFile(nome, dados, 0o700); err != nil {
		return "", err
	}
	return nome, nil
}
