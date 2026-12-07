//go:build !windows

package aviso

import (
	"fmt"
	"os"
	"os/exec"
	"runtime"
)

func mostrar(titulo, msg string, erro bool) {
	fmt.Fprintf(os.Stderr, "%s: %s\n", titulo, msg)
	if runtime.GOOS == "darwin" {
		icone := "note"
		if erro {
			icone = "stop"
		}
		script := fmt.Sprintf("display dialog %q with title %q buttons {\"OK\"} default button 1 with icon %s", msg, titulo, icone)
		_ = exec.Command("osascript", "-e", script).Run()
	}
}
