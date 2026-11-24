package server

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"errors"
	"io"
)

// randReader adapta crypto/rand para io.Reader.
type randReader struct{}

func (randReader) Read(p []byte) (int, error) { return rand.Read(p) }

const fgcmNonce = 12

func aesGCMSeal(key, claro []byte) ([]byte, error) {
	bloco, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(bloco)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, fgcmNonce)
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	ct := gcm.Seal(nil, nonce, claro, nil)
	return append(nonce, ct...), nil
}

func aesGCMOpen(key, dados []byte) ([]byte, error) {
	if len(dados) < fgcmNonce+16 {
		return nil, errors.New("dado cifrado inválido")
	}
	bloco, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(bloco)
	if err != nil {
		return nil, err
	}
	nonce := dados[:fgcmNonce]
	ct := dados[fgcmNonce:]
	claro, err := gcm.Open(nil, nonce, ct, nil)
	if err != nil {
		return nil, errors.New("falha ao decifrar")
	}
	return claro, nil
}
