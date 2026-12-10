// Package paths resolve diretórios de dados por sistema operacional.
package paths

import (
	"os"
	"path/filepath"
	"runtime"
)

// DadosLunor devolve a pasta base de dados do Lunor, criando-a se preciso.
//
//	Windows: %LOCALAPPDATA%\Lunor
//	macOS:   ~/Library/Application Support/Lunor
//	Linux:   ~/.local/share/Lunor  (XDG_DATA_HOME se definido)
func DadosLunor() (string, error) {
	var base string
	switch runtime.GOOS {
	case "windows":
		base = os.Getenv("LOCALAPPDATA")
		if base == "" {
			h, err := os.UserHomeDir()
			if err != nil {
				return "", err
			}
			base = filepath.Join(h, "AppData", "Local")
		}
	case "darwin":
		h, err := os.UserHomeDir()
		if err != nil {
			return "", err
		}
		base = filepath.Join(h, "Library", "Application Support")
	default:
		if x := os.Getenv("XDG_DATA_HOME"); x != "" {
			base = x
		} else {
			h, err := os.UserHomeDir()
			if err != nil {
				return "", err
			}
			base = filepath.Join(h, ".local", "share")
		}
	}
	dir := filepath.Join(base, "Lunor")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	return dir, nil
}

// PastaApp devolve ~/Lunor/apps/<id> (onde o sistema instalado fica).
func PastaApp(id string) (string, error) {
	base, err := DadosLunor()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, "apps", id)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	return dir, nil
}

// PastaBackup devolve ~/Lunor/backup.
func PastaBackup() (string, error) {
	base, err := DadosLunor()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(base, "backup")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	return dir, nil
}
