package update

import (
	"os"
	"path/filepath"
	"testing"
)

func TestRollbackDepoisDeFalhas(t *testing.T) {
	d := t.TempDir()
	exe := filepath.Join(d, "Lunor Launcher.exe")
	os.WriteFile(exe, []byte("nova"), 0o755)
	os.WriteFile(exe+".old", []byte("velha"), 0o755)
	os.WriteFile(exe+marcadorSufixo, []byte("0"), 0o600)
	for i := 1; i <= maxTentativas; i++ {
		if v, err := VerificarRollback(exe); v || err != nil {
			t.Fatalf("tentativa %d: não deveria reverter ainda (%v)", i, err)
		}
	}
	v, err := VerificarRollback(exe)
	if !v || err != nil {
		t.Fatalf("deveria reverter: %v %v", v, err)
	}
	if b, _ := os.ReadFile(exe); string(b) != "velha" {
		t.Fatalf("executável não voltou à versão anterior: %q", b)
	}
	if _, err := os.Stat(exe + marcadorSufixo); err == nil {
		t.Fatal("marcador não removido")
	}
}

func TestConfirmarApagaCopiaAnterior(t *testing.T) {
	d := t.TempDir()
	exe := filepath.Join(d, "l.exe")
	os.WriteFile(exe, []byte("nova"), 0o755)
	os.WriteFile(exe+".old", []byte("velha"), 0o755)
	os.WriteFile(exe+marcadorSufixo, []byte("1"), 0o600)
	Confirmar(exe)
	if _, err := os.Stat(exe + ".old"); err == nil {
		t.Fatal(".old deveria sumir")
	}
	if v, _ := VerificarRollback(exe); v {
		t.Fatal("sem marcador não deve reverter")
	}
}

func TestMaisNova(t *testing.T) {
	if !maisNova("3.0.10", "3.0.9") || maisNova("3.0.3", "3.0.4") || maisNova("3.0.4", "3.0.4") {
		t.Fatal("comparação de versões errada")
	}
}
