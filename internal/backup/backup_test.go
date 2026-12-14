package backup

import (
	"crypto/rand"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestBackupERestauracao(t *testing.T) {
	d := t.TempDir()
	perfis := filepath.Join(d, "perfis")
	os.MkdirAll(filepath.Join(perfis, "rms", "Default", "IndexedDB"), 0o700)
	os.MkdirAll(filepath.Join(perfis, "rms", "Default", "Cache"), 0o700)
	os.MkdirAll(filepath.Join(perfis, "_launcher"), 0o700)
	os.WriteFile(filepath.Join(perfis, "rms", "Default", "IndexedDB", "dados.db"), []byte("pedidos importantes"), 0o600)
	os.WriteFile(filepath.Join(perfis, "rms", "Default", "Cache", "lixo"), []byte("cache"), 0o600)
	os.WriteFile(filepath.Join(perfis, "_launcher", "sessao"), []byte("launcher"), 0o600)
	chave := make([]byte, 32)
	rand.Read(chave)
	dest := filepath.Join(d, "backups")
	var ultimo string
	for i := 0; i < 3; i++ {
		a, err := Criar(perfis, dest, chave, 2)
		if err != nil {
			t.Fatal(err)
		}
		ultimo = a
		time.Sleep(1100 * time.Millisecond) // nomes com segundos distintos
	}
	if n := len(Listar(dest)); n > 2 {
		t.Fatalf("deveria manter 2 cópias, tem %d", n)
	}
	// perde os dados e restaura
	os.WriteFile(filepath.Join(perfis, "rms", "Default", "IndexedDB", "dados.db"), []byte("estragado"), 0o600)
	if err := Restaurar(ultimo, perfis, chave); err != nil {
		t.Fatal(err)
	}
	b, _ := os.ReadFile(filepath.Join(perfis, "rms", "Default", "IndexedDB", "dados.db"))
	if string(b) != "pedidos importantes" {
		t.Fatalf("restauração errada: %q", b)
	}
	if _, err := os.Stat(filepath.Join(perfis, "rms", "Default", "Cache", "lixo")); err == nil {
		t.Fatal("cache não deveria estar no backup")
	}
	if b, _ := os.ReadFile(filepath.Join(perfis, "_launcher", "sessao")); string(b) != "launcher" {
		t.Fatal("perfil do launcher deveria ser preservado")
	}
	outra := make([]byte, 32)
	if err := Restaurar(ultimo, perfis, outra); err == nil {
		t.Fatal("chave errada deveria falhar")
	}
}
