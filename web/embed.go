// Package web embute o front-end (telas) dentro do binário.
package web

import (
	"embed"
	"io/fs"
)

//go:embed all:apps
var arquivos embed.FS

// FS devolve o sistema de arquivos com raiz em apps/ (ex.: "launcher/index.html").
func FS() fs.FS {
	sub, err := fs.Sub(arquivos, "apps")
	if err != nil {
		panic(err)
	}
	return sub
}
