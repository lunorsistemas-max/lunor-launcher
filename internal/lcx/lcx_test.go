package lcx

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"io"
	"testing"
)

// cria um .lcx de teste com o mesmo layout (nonce|ct|tag) que o produtor real.
func montarLCX(t *testing.T, chave, claro []byte) []byte {
	t.Helper()
	bloco, _ := aes.NewCipher(chave)
	gcm, _ := cipher.NewGCM(bloco)
	nonce := make([]byte, nonceLen)
	io.ReadFull(rand.Reader, nonce)
	ct := gcm.Seal(nil, nonce, claro, nil)
	return append(nonce, ct...)
}

func TestDecifrarOK(t *testing.T) {
	chave := make([]byte, keyLen)
	io.ReadFull(rand.Reader, chave)
	claro := []byte("PK\x03\x04 conteudo do zip do sistema")
	pkg := montarLCX(t, chave, claro)

	out, err := Decifrar(pkg, base64.StdEncoding.EncodeToString(chave))
	if err != nil {
		t.Fatalf("decifrar: %v", err)
	}
	if !bytes.Equal(out, claro) {
		t.Fatal("conteúdo não bate")
	}
}

func TestDecifrarAdulterado(t *testing.T) {
	chave := make([]byte, keyLen)
	io.ReadFull(rand.Reader, chave)
	pkg := montarLCX(t, chave, []byte("abc"))
	pkg[len(pkg)-1] ^= 0xFF // corrompe a tag
	if _, err := Decifrar(pkg, base64.StdEncoding.EncodeToString(chave)); err == nil {
		t.Fatal("deveria recusar pacote adulterado")
	}
}

func TestChaveInvalida(t *testing.T) {
	if _, err := Decifrar([]byte("qualquer"), "chave-curta"); err == nil {
		t.Fatal("deveria recusar chave inválida")
	}
}
