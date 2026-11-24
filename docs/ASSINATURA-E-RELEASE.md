# Assinatura, atualização e release — Lunor Launcher 2.0

Este documento cobre os pontos da auditoria que dependem de **ação do Gabriel**
(certificados pagos e chave de assinatura). O código já está pronto para todos eles.

## 1. Assinatura do aplicativo (problema nº 1 da auditoria)

Sem assinatura paga, o Windows e o macOS mostram aviso de "desenvolvedor não
identificado". O código não resolve isso sozinho — exige certificados que são
seus. **Não** instrua o usuário a rodar `xattr -dr com.apple.quarantine` (isso
desarma o Gatekeeper); essa instrução foi removida do LEIA-ME.

### macOS — Developer ID (US$ 99/ano)
```bash
# depois de gerar o .app:
codesign --deep --force --options runtime \
  --sign "Developer ID Application: SEU NOME (TEAMID)" "Lunor Launcher.app"
# notarização:
xcrun notarytool submit "Lunor Launcher.zip" --apple-id SEU_EMAIL \
  --team-id TEAMID --password SENHA-DE-APP --wait
xcrun stapler staple "Lunor Launcher.app"
```

### Windows — Authenticode
```powershell
signtool sign /fd SHA256 /a /tr http://timestamp.digicert.com /td SHA256 "Lunor Launcher.exe"
```
(Certificado OV/EV de uma CA, ou cert da sua empresa.)

## 2. Atualização assinada (problema nº 3 — já resolvido no código)

O auto-update agora exige **assinatura ed25519** além do sha256 (`internal/update`).
Fluxo seguro, com a chave privada **offline** (nunca no repositório/binário):

```bash
# uma vez: gerar o par de chaves (guarde a privada em local seguro, offline)
go run ./scripts/gerachave   # (criar conforme necessário) OU use openssl/age

# a cada release, assinar o binário:
#   assinatura = ed25519_sign(privada, bytes_do_binario)  -> base64
```

Depois:
1. Cole a **chave pública** (base64) em `internal/config.go` → `UpdatePubKeyB64`.
2. Faça o upload do binário no bucket `launcher`.
3. Insira a linha na tabela `launcher` com `so`, `versao`, `sha256`, `url` e
   `assinatura` (base64). Sem `assinatura` válida, o launcher **recusa** o update.

> Enquanto `UpdatePubKeyB64` estiver vazia, o auto-update fica desligado
> (fail-closed): nada é baixado/aplicado. Isso é intencional e seguro.

## 3. Build

```bash
./scripts/build.sh      # gera dist/ (Windows .exe + binário universal do Mac)
```
O empacotamento final do `.app` (Info.plist + ícone) e o `.zip` de entrega
seguem como antes; só acrescente a etapa de assinatura acima.

## 4. Teste no Mac (limitação da auditoria)

O primeiro teste real do `.app` precisa ser feito num Mac — não há Mac no
ambiente de build. Rode, confirme que abre a janela, faz login, instala e abre
um sistema, e que o Keychain guarda a chave do Finance na primeira vez.
