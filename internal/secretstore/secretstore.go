// Package secretstore guarda segredos (como a chave de cifra do Finance) usando
// o cofre nativo do sistema operacional, sem exigir senha do usuário.
//
//	Windows: DPAPI (cofre da conta do usuário)
//	macOS:   Keychain (via /usr/bin/security)
//	Linux:   libsecret (via secret-tool) com fallback cifrado em arquivo
package secretstore

// Store é o contrato do cofre de segredos.
type Store interface {
	// Guardar salva um segredo sob um nome lógico.
	Guardar(nome string, valor []byte) error
	// Ler recupera um segredo; devolve (nil, nil) se não existir.
	Ler(nome string) ([]byte, error)
	// Apagar remove um segredo (idempotente).
	Apagar(nome string) error
}

const servico = "app.lunor.launcher"
