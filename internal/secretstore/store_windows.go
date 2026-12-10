//go:build windows

package secretstore

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"

	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
)

var (
	crypt32           = syscall.NewLazyDLL("crypt32.dll")
	kernel32          = syscall.NewLazyDLL("kernel32.dll")
	procProtectData   = crypt32.NewProc("CryptProtectData")
	procUnprotectData = crypt32.NewProc("CryptUnprotectData")
	procLocalFree     = kernel32.NewProc("LocalFree")
)

type dataBlob struct {
	cbData uint32
	pbData *byte
}

func novoBlob(d []byte) *dataBlob {
	if len(d) == 0 {
		return &dataBlob{}
	}
	return &dataBlob{cbData: uint32(len(d)), pbData: &d[0]}
}

func (b *dataBlob) bytes() []byte {
	out := make([]byte, b.cbData)
	copy(out, unsafe.Slice(b.pbData, b.cbData))
	return out
}

// CRYPTPROTECT_UI_FORBIDDEN = 0x1 (sem prompts de UI)
const uiForbidden = 0x1

type winStore struct{}

func New() Store { return winStore{} }

func (winStore) caminho(nome string) (string, error) {
	base, err := paths.DadosLunor()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, "cofre")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	return filepath.Join(dir, nome+".dpapi"), nil
}

func (s winStore) Guardar(nome string, valor []byte) error {
	in := novoBlob(valor)
	var out dataBlob
	r, _, err := procProtectData.Call(
		uintptr(unsafe.Pointer(in)), 0, 0, 0, 0, uiForbidden,
		uintptr(unsafe.Pointer(&out)),
	)
	if r == 0 {
		return err
	}
	defer procLocalFree.Call(uintptr(unsafe.Pointer(out.pbData)))
	cifrado := out.bytes()
	p, err := s.caminho(nome)
	if err != nil {
		return err
	}
	return os.WriteFile(p, cifrado, 0o600)
}

func (s winStore) Ler(nome string) ([]byte, error) {
	p, err := s.caminho(nome)
	if err != nil {
		return nil, err
	}
	cifrado, err := os.ReadFile(p)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	in := novoBlob(cifrado)
	var out dataBlob
	r, _, err := procUnprotectData.Call(
		uintptr(unsafe.Pointer(in)), 0, 0, 0, 0, uiForbidden,
		uintptr(unsafe.Pointer(&out)),
	)
	if r == 0 {
		return nil, err
	}
	defer procLocalFree.Call(uintptr(unsafe.Pointer(out.pbData)))
	return out.bytes(), nil
}

func (s winStore) Apagar(nome string) error {
	p, err := s.caminho(nome)
	if err != nil {
		return err
	}
	if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}
