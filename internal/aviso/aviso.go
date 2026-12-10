// Package aviso mostra mensagens ao usuário fora do navegador (o launcher não tem
// console no Windows; sem isto, qualquer falha ao abrir passaria em silêncio).
package aviso

// Erro mostra uma caixa de erro e bloqueia até o usuário fechar.
func Erro(titulo, msg string) { mostrar(titulo, msg, true) }

// Info mostra uma caixa informativa e bloqueia até o usuário fechar.
func Info(titulo, msg string) { mostrar(titulo, msg, false) }
