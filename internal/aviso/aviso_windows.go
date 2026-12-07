//go:build windows

package aviso

import (
	"syscall"
	"unsafe"
)

var (
	user32      = syscall.NewLazyDLL("user32.dll")
	messageBoxW = user32.NewProc("MessageBoxW")
)

const (
	mbOK          = 0x00000000
	mbIconError   = 0x00000010
	mbIconInfo    = 0x00000040
	mbSetForegrnd = 0x00010000
	mbTopmost     = 0x00040000
)

func mostrar(titulo, msg string, erro bool) {
	t, _ := syscall.UTF16PtrFromString(titulo)
	m, _ := syscall.UTF16PtrFromString(msg)
	estilo := uintptr(mbOK | mbSetForegrnd | mbTopmost | mbIconInfo)
	if erro {
		estilo = uintptr(mbOK | mbSetForegrnd | mbTopmost | mbIconError)
	}
	messageBoxW.Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), estilo)
}
