// Package finance trata a cifra dos dados do Finance e o backup cifrado.
//
// Correção de auditoria (problema nº 2): o backup do Finance agora é CIFRADO
// com uma senha escolhida pelo usuário, derivada por scrypt. Antes saía em claro.
package finance

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"errors"
	"io"
)

// Cabeçalho do arquivo de backup: "LUNORBK1" | salt(16) | nonce(12) | ciphertext|tag
var magia = []byte("LUNORBK1")

const (
	saltLen    = 16
	nonceLen   = 12
	pbkdf2Iter = 600_000 // PBKDF2-HMAC-SHA256
)

func derivar(senha string, salt []byte) ([]byte, error) {
	if len(senha) < 8 {
		return nil, errors.New("a senha do backup precisa ter ao menos 8 caracteres")
	}
	return pbkdf2.Key(sha256.New, senha, salt, pbkdf2Iter, 32)
}

// CifrarBackup recebe os dados em claro e a senha, e devolve o arquivo cifrado.
func CifrarBackup(claro []byte, senha string) ([]byte, error) {
	salt := make([]byte, saltLen)
	if _, err := io.ReadFull(rand.Reader, salt); err != nil {
		return nil, err
	}
	chave, err := derivar(senha, salt)
	if err != nil {
		return nil, err
	}
	bloco, err := aes.NewCipher(chave)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(bloco)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, nonceLen)
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	ct := gcm.Seal(nil, nonce, claro, magia)
	out := append([]byte{}, magia...)
	out = append(out, salt...)
	out = append(out, nonce...)
	out = append(out, ct...)
	return out, nil
}

// DecifrarBackup recupera os dados em claro a partir do arquivo e da senha.
func DecifrarBackup(arquivo []byte, senha string) ([]byte, error) {
	if len(arquivo) < len(magia)+saltLen+nonceLen+16 {
		return nil, errors.New("arquivo de backup inválido")
	}
	if string(arquivo[:len(magia)]) != string(magia) {
		return nil, errors.New("isto não é um backup do Lunor Finance")
	}
	p := len(magia)
	salt := arquivo[p : p+saltLen]
	p += saltLen
	nonce := arquivo[p : p+nonceLen]
	p += nonceLen
	ct := arquivo[p:]
	chave, err := derivar(senha, salt)
	if err != nil {
		return nil, err
	}
	bloco, err := aes.NewCipher(chave)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(bloco)
	if err != nil {
		return nil, err
	}
	claro, err := gcm.Open(nil, nonce, ct, magia)
	if err != nil {
		return nil, errors.New("senha do backup incorreta ou arquivo adulterado")
	}
	return claro, nil
}

// ImpressaoDigital devolve um hash curto para conferência (não reversível).
func ImpressaoDigital(b []byte) uint32 {
	h := sha256.Sum256(b)
	return binary.BigEndian.Uint32(h[:4])
}
