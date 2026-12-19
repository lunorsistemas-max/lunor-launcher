// Package config guarda as constantes do launcher.
package config

// Projeto Supabase (a anon key é pública por design — protegida por RLS no banco).
// CORE-010: são variáveis para o build de homologação apontar para outro projeto:
//
//	LUNOR_AMBIENTE=homologacao LUNOR_SUPABASE_URL=... LUNOR_SUPABASE_ANON=... bash scripts/build.sh
//
// Sem essas variáveis, o build é sempre de produção.
var (
	Ambiente        = "producao"
	SupabaseURL     = "https://cucwzueinzfgaybzsccr.supabase.co"
	SupabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1Y3d6dWVpbnpmZ2F5YnpzY2NyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2NDI2NzMsImV4cCI6MjExMDIxODY3M30.KMVxTNIeIeJFvHwRnYCoPraeK2NHq8Aox-J0qKqasA8"
	StorageBucket   = "apps"
	LauncherBucket  = "launcher"
)

// UpdatePubKeyB64 é a chave pública ed25519 (base64) que valida a assinatura dos
// pacotes de atualização. A chave privada correspondente NUNCA entra no binário
// nem no repositório: fica offline com o Gabriel. Enquanto estiver vazia, o
// auto-update exige que o manifesto traga uma assinatura válida — sem ela, o
// update é recusado (fail-closed).
const UpdatePubKeyB64 = "TH9tV+annyy0qjoDyJN018zBeeAt1B6FNqaPE9xJZYw="

// Versão deste launcher.
const Versao = "3.8.6"

// IdleShutdown: segundos sem nenhuma janela viva antes do launcher encerrar.
const IdleShutdownSegundos = 45

// Portas fixas no loopback. Precisam ser estáveis: a sessão do Supabase é
// guardada no localStorage do navegador, que é por origem (host+porta). Porta
// fixa = mesma origem sempre = login uma vez só (não perde a sessão a cada abertura).
const (
	PortaLauncher = 47830
	PortaApps     = 47831
)
