package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/x509"
	"encoding/base64"
	"encoding/pem"
	"testing"
)

func TestLerChave(t *testing.T) {
	_, pk, _ := ed25519.GenerateKey(rand.Reader)
	der, _ := x509.MarshalPKCS8PrivateKey(pk)
	casos := map[string][]byte{
		"pem":     pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der}),
		"semente": []byte(base64.StdEncoding.EncodeToString(pk.Seed())),
		"inteira": []byte(base64.StdEncoding.EncodeToString(pk)),
	}
	for nome, b := range casos {
		got, err := lerChave(b)
		if err != nil || !got.Equal(pk) {
			t.Errorf("%s: err=%v", nome, err)
		}
	}
	if _, err := lerChave([]byte("lixo!")); err == nil {
		t.Error("lixo deveria falhar")
	}
}
