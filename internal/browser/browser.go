// Package browser abre uma janela de app (Chrome/Edge/Brave) apontando para uma URL local.
package browser

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

// candidatos devolve os caminhos de navegadores baseados em Chromium por SO.
func candidatos() []string {
	switch runtime.GOOS {
	case "windows":
		pf := os.Getenv("ProgramFiles")
		pfx := os.Getenv("ProgramFiles(x86)")
		la := os.Getenv("LOCALAPPDATA")
		return []string{
			filepath.Join(pf, "Google/Chrome/Application/chrome.exe"),
			filepath.Join(pfx, "Google/Chrome/Application/chrome.exe"),
			filepath.Join(la, "Google/Chrome/Application/chrome.exe"),
			filepath.Join(pf, "Microsoft/Edge/Application/msedge.exe"),
			filepath.Join(pfx, "Microsoft/Edge/Application/msedge.exe"),
			filepath.Join(pf, "BraveSoftware/Brave-Browser/Application/brave.exe"),
			filepath.Join(pfx, "BraveSoftware/Brave-Browser/Application/brave.exe"),
		}
	case "darwin":
		return []string{
			"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
			"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
			"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
		}
	default:
		for _, n := range []string{"google-chrome", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"} {
			if p, err := exec.LookPath(n); err == nil {
				return []string{p}
			}
		}
		return nil
	}
}

func primeiroExistente(c []string) string {
	for _, p := range c {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	return ""
}

// AbrirApp abre a URL numa janela dedicada (modo --app) com perfil próprio.
// Devolve o processo iniciado (ou nil se abriu no navegador padrão/Safari).
func AbrirApp(url, perfilDir string, largura, altura int) (*os.Process, error) {
	bin := primeiroExistente(candidatos())
	if bin != "" {
		args := []string{
			"--app=" + url,
			"--user-data-dir=" + perfilDir,
			"--no-first-run",
			"--no-default-browser-check",
		}
		if largura > 0 && altura > 0 {
			args = append(args, "--window-size="+itoa(largura)+","+itoa(altura))
		}
		cmd := exec.Command(bin, args...)
		if err := cmd.Start(); err != nil {
			return nil, err
		}
		return cmd.Process, nil
	}
	// fallback: navegador padrão do SO.
	return nil, abrirPadrao(url)
}

func abrirPadrao(url string) error {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		return exec.Command("open", url).Start()
	default:
		return exec.Command("xdg-open", url).Start()
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	neg := n < 0
	if neg {
		n = -n
	}
	var b [20]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		b[i] = '-'
	}
	return string(b[i:])
}
