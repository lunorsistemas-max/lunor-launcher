// Package backup faz cópias automáticas e cifradas dos dados dos apps
// (perfis/<app>) e restaura com segurança (CORE-004 / CORE-005).
//
// Formato: AES-256-GCM sobre um zip. Chave aleatória guardada no cofre do SO.
// Mantém as N cópias mais recentes. Pastas de cache do navegador ficam de fora.
package backup

import (
	"archive/zip"
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// Prefixo dos arquivos de backup automático.
const Prefixo = "lunor-dados-"

var ignorar = map[string]bool{"Cache": true, "Code Cache": true, "GPUCache": true, "ShaderCache": true, "GrShaderCache": true, "DawnCache": true, "Crashpad": true, "component_crx_cache": true}

func cifrar(chave, claro []byte) ([]byte, error) {
	b, err := aes.NewCipher(chave)
	if err != nil {
		return nil, err
	}
	g, err := cipher.NewGCM(b)
	if err != nil {
		return nil, err
	}
	n := make([]byte, g.NonceSize())
	if _, err := rand.Read(n); err != nil {
		return nil, err
	}
	return append(n, g.Seal(nil, n, claro, []byte("lunor-backup-v1"))...), nil
}

func decifrar(chave, dados []byte) ([]byte, error) {
	b, err := aes.NewCipher(chave)
	if err != nil {
		return nil, err
	}
	g, err := cipher.NewGCM(b)
	if err != nil {
		return nil, err
	}
	if len(dados) < g.NonceSize() {
		return nil, errors.New("backup corrompido")
	}
	return g.Open(nil, dados[:g.NonceSize()], dados[g.NonceSize():], []byte("lunor-backup-v1"))
}

// Criar compacta origem (pula _launcher e caches), cifra e grava em destino.
// Devolve o caminho do arquivo criado. Mantém só as `manter` cópias mais novas.
func Criar(origem, destino string, chave []byte, manter int) (string, error) {
	if len(chave) != 32 {
		return "", errors.New("chave de backup inválida")
	}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	err := filepath.WalkDir(origem, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil // arquivo em uso/sem permissão: segue com o resto
		}
		rel, _ := filepath.Rel(origem, p)
		if rel == "." {
			return nil
		}
		partes := strings.Split(filepath.ToSlash(rel), "/")
		if partes[0] == "_launcher" || ignorar[d.Name()] {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if d.IsDir() || !d.Type().IsRegular() {
			return nil
		}
		f, err := os.Open(p)
		if err != nil {
			return nil
		}
		defer f.Close()
		w, err := zw.Create(filepath.ToSlash(rel))
		if err != nil {
			return err
		}
		_, err = io.Copy(w, f)
		return err
	})
	if err != nil {
		return "", err
	}
	if err := zw.Close(); err != nil {
		return "", err
	}
	cifrado, err := cifrar(chave, buf.Bytes())
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(destino, 0o700); err != nil {
		return "", err
	}
	nome := filepath.Join(destino, Prefixo+time.Now().Format("20060102-150405")+".lbk")
	tmp := nome + ".tmp"
	if err := os.WriteFile(tmp, cifrado, 0o600); err != nil {
		return "", err
	}
	if err := os.Rename(tmp, nome); err != nil {
		return "", err
	}
	podar(destino, manter)
	return nome, nil
}

// Listar devolve os backups do mais novo para o mais antigo.
func Listar(destino string) []string {
	m, _ := filepath.Glob(filepath.Join(destino, Prefixo+"*.lbk"))
	sort.Sort(sort.Reverse(sort.StringSlice(m)))
	return m
}

func podar(destino string, manter int) {
	if manter <= 0 {
		return
	}
	l := Listar(destino)
	for i := manter; i < len(l); i++ {
		_ = os.Remove(l[i])
	}
}

// Restaurar decifra o backup e substitui os dados em destino de forma atômica:
// só troca depois de extrair tudo; a versão atual fica em destino+".antes-restauracao".
func Restaurar(arquivo, destino string, chave []byte) error {
	dados, err := os.ReadFile(arquivo)
	if err != nil {
		return err
	}
	claro, err := decifrar(chave, dados)
	if err != nil {
		return errors.New("backup inválido ou de outro computador")
	}
	zr, err := zip.NewReader(bytes.NewReader(claro), int64(len(claro)))
	if err != nil {
		return err
	}
	novo := destino + ".restaurando"
	_ = os.RemoveAll(novo)
	for _, f := range zr.File {
		alvo := filepath.Join(novo, filepath.FromSlash(f.Name))
		if !strings.HasPrefix(alvo, filepath.Clean(novo)+string(os.PathSeparator)) {
			return fmt.Errorf("caminho inválido no backup: %s", f.Name)
		}
		if err := os.MkdirAll(filepath.Dir(alvo), 0o700); err != nil {
			return err
		}
		r, err := f.Open()
		if err != nil {
			return err
		}
		w, err := os.OpenFile(alvo, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
		if err != nil {
			r.Close()
			return err
		}
		_, err = io.Copy(w, io.LimitReader(r, 2<<30))
		r.Close()
		w.Close()
		if err != nil {
			return err
		}
	}
	// preserva o perfil do próprio Launcher (não faz parte do backup)
	if _, err := os.Stat(filepath.Join(destino, "_launcher")); err == nil {
		_ = os.Rename(filepath.Join(destino, "_launcher"), filepath.Join(novo, "_launcher"))
	}
	antes := destino + ".antes-restauracao"
	_ = os.RemoveAll(antes)
	if _, err := os.Stat(destino); err == nil {
		if err := os.Rename(destino, antes); err != nil {
			return err
		}
	}
	if err := os.Rename(novo, destino); err != nil {
		_ = os.Rename(antes, destino)
		return err
	}
	return nil
}
