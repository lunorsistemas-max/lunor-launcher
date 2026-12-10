// Package lcx decifra pacotes .lcx dos sistemas Lunor.
//
// Formato: AES-256-GCM. Layout do arquivo: nonce(12) | ciphertext | tag(16),
// onde o texto em claro é um ZIP com os arquivos do sistema.
package lcx

import (
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
)

const (
	nonceLen = 12
	tagLen   = 16
	keyLen   = 32 // AES-256
)

// decodChave aceita a chave em base64 ou hex e devolve 32 bytes.
func decodChave(chave string) ([]byte, error) {
	if b, err := base64.StdEncoding.DecodeString(chave); err == nil && len(b) == keyLen {
		return b, nil
	}
	if b, err := hex.DecodeString(chave); err == nil && len(b) == keyLen {
		return b, nil
	}
	// fallback: bytes crus
	if len(chave) == keyLen {
		return []byte(chave), nil
	}
	return nil, fmt.Errorf("chave com tamanho inválido (esperado %d bytes AES-256)", keyLen)
}

// Decifrar devolve o ZIP em claro a partir do conteúdo .lcx e da chave do app.
func Decifrar(lcx []byte, chave string) ([]byte, error) {
	key, err := decodChave(chave)
	if err != nil {
		return nil, err
	}
	if len(lcx) < nonceLen+tagLen {
		return nil, errors.New("pacote .lcx truncado ou corrompido")
	}
	bloco, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(bloco)
	if err != nil {
		return nil, err
	}
	nonce := lcx[:nonceLen]
	corpo := lcx[nonceLen:] // ciphertext || tag (o GCM do Go espera a tag no fim)
	claro, err := gcm.Open(nil, nonce, corpo, nil)
	if err != nil {
		return nil, errors.New("falha ao decifrar o sistema: chave incorreta ou pacote adulterado")
	}
	return claro, nil
}
