package server

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestInjetarSSOComMarca(t *testing.T) {
	html := []byte("<html><head><title>x</title></head></html>")
	extra := map[string]json.RawMessage{
		"rmsMarca":  json.RawMessage(`{"marca":"pier8","nome":"</script><script>alert(1)</script>"}`),
		"rmsExtras": json.RawMessage(`[]`),
		"email":     json.RawMessage(`"outro@x.com"`),
	}
	out := string(injetarSSO(html, "dono@lunor.com", extra))
	if strings.Contains(out, "</script><script>alert") {
		t.Fatal("conteúdo da marca fechou o <script>")
	}
	i := strings.Index(out, "window.__LUNOR_SSO__=")
	j := strings.Index(out[i:], ";</script>")
	var sso map[string]json.RawMessage
	if err := json.Unmarshal([]byte(out[i+len("window.__LUNOR_SSO__="):i+j]), &sso); err != nil {
		t.Fatalf("SSO não é JSON: %v", err)
	}
	if string(sso["email"]) != `"dono@lunor.com"` {
		t.Fatalf("e-mail do SSO foi trocado: %s", sso["email"])
	}
	if !strings.Contains(string(sso["rmsMarca"]), "pier8") || string(sso["rmsExtras"]) != "[]" {
		t.Fatalf("marca não entrou no SSO: %v", sso)
	}
}

func TestInjetarSSOSemExtra(t *testing.T) {
	out := string(injetarSSO([]byte("<head></head>"), "a@b.com", nil))
	if !strings.Contains(out, `window.__LUNOR_SSO__={"email":"a@b.com"};`) {
		t.Fatalf("SSO inesperado: %s", out)
	}
}
