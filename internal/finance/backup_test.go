package finance

import (
	"bytes"
	"testing"
)

func TestBackupRoundtrip(t *testing.T) {
	claro := []byte(`{"analises":[{"cliente":"ACME","ltv":0.62}]}`)
	senha := "senha-forte-123"
	cif, err := CifrarBackup(claro, senha)
	if err != nil {
		t.Fatalf("cifrar: %v", err)
	}
	if bytes.Contains(cif, []byte("ACME")) {
		t.Fatal("dado sensível vazou em claro no backup")
	}
	out, err := DecifrarBackup(cif, senha)
	if err != nil {
		t.Fatalf("decifrar: %v", err)
	}
	if !bytes.Equal(out, claro) {
		t.Fatal("roundtrip não bate")
	}
}

func TestBackupSenhaErrada(t *testing.T) {
	cif, _ := CifrarBackup([]byte("x"), "senha-certa-1")
	if _, err := DecifrarBackup(cif, "senha-errada-9"); err == nil {
		t.Fatal("deveria falhar com senha errada")
	}
}

func TestBackupSenhaCurta(t *testing.T) {
	if _, err := CifrarBackup([]byte("x"), "curta"); err == nil {
		t.Fatal("deveria exigir senha de ao menos 8 caracteres")
	}
}
