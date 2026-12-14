// Comando assinar: assina um binário do Lunor Launcher com a chave privada
// ed25519 (que fica OFFLINE com o Gabriel) e imprime sha256, assinatura e o
// SQL da tabela launcher. Antes de assinar, confere se a chave privada
// corresponde à chave pública embutida (config.UpdatePubKeyB64).
//
// Uso: assinar -chave caminho/da/privada -arquivo "Lunor Launcher.exe" -versao 3.8.3 [-so windows]
//
// A chave aceita: PEM PKCS#8 (openssl genpkey -algorithm ed25519) ou base64
// de 32 bytes (semente) ou 64 bytes (privada completa).
package main

import (
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"

	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
)

const baseURL = "https://cucwzueinzfgaybzsccr.supabase.co/storage/v1/object/public/launcher/"

func lerChave(b []byte) (ed25519.PrivateKey, error) {
	if blk, _ := pem.Decode(b); blk != nil {
		k, err := x509.ParsePKCS8PrivateKey(blk.Bytes)
		if err != nil {
			return nil, fmt.Errorf("PEM inválido: %w", err)
		}
		pk, ok := k.(ed25519.PrivateKey)
		if !ok {
			return nil, errors.New("a chave PEM não é ed25519")
		}
		return pk, nil
	}
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(b)))
	if err != nil {
		return nil, errors.New("chave não é PEM nem base64")
	}
	switch len(raw) {
	case ed25519.SeedSize:
		return ed25519.NewKeyFromSeed(raw), nil
	case ed25519.PrivateKeySize:
		return ed25519.PrivateKey(raw), nil
	}
	return nil, fmt.Errorf("tamanho de chave inesperado: %d bytes", len(raw))
}

func main() {
	chave := flag.String("chave", "", "arquivo da chave privada ed25519")
	arq := flag.String("arquivo", "", "binário a assinar")
	ver := flag.String("versao", config.Versao, "versão do release")
	so := flag.String("so", "windows", "sistema (windows ou mac)")
	flag.Parse()
	if *chave == "" || *arq == "" {
		flag.Usage()
		os.Exit(2)
	}
	kb, err := os.ReadFile(*chave)
	if err != nil {
		fmt.Fprintln(os.Stderr, "erro ao ler a chave:", err)
		os.Exit(1)
	}
	pk, err := lerChave(kb)
	if err != nil {
		fmt.Fprintln(os.Stderr, "erro:", err)
		os.Exit(1)
	}
	pub := base64.StdEncoding.EncodeToString(pk.Public().(ed25519.PublicKey))
	if pub != config.UpdatePubKeyB64 {
		fmt.Fprintln(os.Stderr, "PARE: esta chave privada NÃO corresponde à chave pública do launcher. Nada foi assinado.")
		os.Exit(1)
	}
	dados, err := os.ReadFile(*arq)
	if err != nil {
		fmt.Fprintln(os.Stderr, "erro ao ler o binário:", err)
		os.Exit(1)
	}
	h := sha256.Sum256(dados)
	sig := ed25519.Sign(pk, dados)
	if !ed25519.Verify(pk.Public().(ed25519.PublicKey), dados, sig) {
		fmt.Fprintln(os.Stderr, "falha na verificação da assinatura")
		os.Exit(1)
	}
	nome := "LunorLauncher-" + *ver + ".exe"
	if *so != "windows" {
		nome = "LunorLauncher-" + *ver + "-" + *so
	}
	s, a := hex.EncodeToString(h[:]), base64.StdEncoding.EncodeToString(sig)
	fmt.Printf("versao:     %s\nso:         %s\nsha256:     %s\nassinatura: %s\nenvie como: %s\n\n", *ver, *so, s, a, nome)
	fmt.Printf("insert into launcher (versao, so, sha256, url, assinatura) values ('%s', '%s', '%s', '%s%s', '%s');\n", *ver, *so, s, baseURL, nome, a)
}
