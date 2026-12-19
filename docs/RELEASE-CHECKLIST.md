# Checklist de release do Launcher

1. Branch + PR; `go vet ./...` e `go test ./...` verdes.
2. Subir `Versao` em `internal/config/config.go`.
3. `scripts/build.sh` → `dist/Lunor Launcher.exe`; anotar sha256.
4. Assinar Authenticode (quando houver certificado): `signtool sign /fd SHA256 /tr <tsa> /td SHA256`.
5. Assinar ed25519 offline (`cmd/assinar`) e publicar na tabela/bucket `launcher` com `so`, `sha256`, `assinatura`.
6. Atualizar `docs/SBOM.md` e notas de versão.
7. Instalar em Windows 10 e 11 limpos: primeiro início, login, abrir cada app, update a partir da versão anterior, rollback forçado.
8. Conferir `get_advisors` de segurança do Supabase sem itens novos.
9. Registrar a atualização (ATU-NNN) no /admin.
