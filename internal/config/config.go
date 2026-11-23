// Package config guarda as constantes do launcher.
package config

// Projeto Supabase (a anon key é pública por design — protegida por RLS no banco).
const (
	SupabaseURL     = "https://cucwzueinzfgaybzsccr.supabase.co"
	SupabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1Y3d6dWVpbnpmZ2F5YnpzY2NyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2NDI2NzMsImV4cCI6MjExMDIxODY3M30.3zuGe6e0r9rJtF_8zHq7w1tQ9a5v3u8yZ9Yw0xqkqkk"
	StorageBucket   = "sistemas"
	LauncherBucket  = "launcher"
)

// UpdatePubKeyB64 é a chave pública ed25519 (base64) que valida a assinatura dos
// pacotes de atualização. A chave privada correspondente NUNCA entra no binário
// nem no repositório: fica offline com o Gabriel. Enquanto estiver vazia, o
// auto-update exige que o manifesto traga uma assinatura válida — sem ela, o
// update é recusado (fail-closed).
const UpdatePubKeyB64 = ""

// Versão deste launcher.
const Versao = "2.0.0"

// IdleShutdown: segundos sem nenhuma janela viva antes do launcher encerrar.
const IdleShutdownSegundos = 45
