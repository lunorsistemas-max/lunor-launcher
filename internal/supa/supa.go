// Package supa é um cliente mínimo da API REST/Auth/Storage do Supabase.
package supa

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
)

type Client struct {
	base string
	anon string
	http *http.Client
}

func New() *Client {
	return &Client{
		base: strings.TrimRight(config.SupabaseURL, "/"),
		anon: config.SupabaseAnonKey,
		http: &http.Client{Timeout: 30 * time.Second},
	}
}

// Usuario é o essencial do usuário autenticado.
type Usuario struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

// ValidarToken confirma, no servidor, que o access_token é válido e devolve o
// usuário. É a fonte de verdade da autenticação — nunca confiamos só no front.
func (c *Client) ValidarToken(ctx context.Context, token string) (*Usuario, error) {
	if token == "" {
		return nil, errors.New("token vazio")
	}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/auth/v1/user", nil)
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := c.do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, errors.New("token inválido ou expirado")
	}
	var u Usuario
	if err := json.NewDecoder(resp.Body).Decode(&u); err != nil {
		return nil, err
	}
	if u.ID == "" {
		return nil, errors.New("usuário não identificado")
	}
	return &u, nil
}

// Liberacoes devolve os apps liberados para o token (lê a tabela com RLS, então
// o Supabase já filtra para o próprio usuário). "*" significa todos.
func (c *Client) Liberacoes(ctx context.Context, token string) (map[string]bool, error) {
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/rest/v1/liberacoes?select=app", nil)
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := c.do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		b, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("liberacoes %d: %s", resp.StatusCode, string(b))
	}
	var linhas []struct {
		App string `json:"app"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&linhas); err != nil {
		return nil, err
	}
	out := map[string]bool{}
	for _, l := range linhas {
		out[l.App] = true
	}
	return out, nil
}

// PodeApp confirma no servidor que o usuário tem liberação para o app (ou "*").
func (c *Client) PodeApp(ctx context.Context, token, app string) (bool, error) {
	// fonte única: comercial_tem_acesso (liberação manual OU assinatura vigente)
	corpo, _ := json.Marshal(map[string]string{"p_app": app})
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/rest/v1/rpc/comercial_tem_acesso", bytes.NewReader(corpo))
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		b, _ := io.ReadAll(resp.Body)
		return false, fmt.Errorf("acesso %d: %s", resp.StatusCode, string(b))
	}
	var ok bool
	if err := json.NewDecoder(resp.Body).Decode(&ok); err != nil {
		return false, err
	}
	return ok, nil
}

// ChaveApp lê a chave de cifra do app na tabela chaves (RLS: só liberado a quem
// tem acesso). Devolve a string da chave (base64/hex).
func (c *Client) ChaveApp(ctx context.Context, token, app string) (string, error) {
	u := c.base + "/rest/v1/chaves?select=chave&app=eq." + url.QueryEscape(app)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/vnd.pgrst.object+json")
	resp, err := c.do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return "", errors.New("não foi possível obter a chave do sistema (sem acesso?)")
	}
	var r struct {
		Chave string `json:"chave"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&r); err != nil {
		return "", err
	}
	if r.Chave == "" {
		return "", errors.New("chave do sistema vazia")
	}
	return r.Chave, nil
}

// BaixarLCX baixa apps/<app>.lcx do Storage autenticado usando o token do usuário.
func (c *Client) BaixarLCX(ctx context.Context, token, app, versao string, prog func(baixado, total int64)) ([]byte, error) {
	obj := fmt.Sprintf("%s/%s.lcx", config.StorageBucket, app)
	u := c.base + "/storage/v1/object/authenticated/" + obj
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err := c.do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("download do sistema falhou (%d)", resp.StatusCode)
	}
	total := resp.ContentLength
	var buf []byte
	tmp := make([]byte, 64*1024)
	var baixado int64
	for {
		n, err := resp.Body.Read(tmp)
		if n > 0 {
			buf = append(buf, tmp[:n]...)
			baixado += int64(n)
			if prog != nil {
				prog(baixado, total)
			}
		}
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
	}
	return buf, nil
}

// Release é um registro da tabela launcher (uma linha por SO).
type Release struct {
	SO         string `json:"so"`
	Versao     string `json:"versao"`
	SHA256     string `json:"sha256"`
	URL        string `json:"url"`
	Assinatura string `json:"assinatura"` // ed25519 base64 do binário (novo na 2.0)
}

// UltimoRelease devolve o release mais novo para o SO informado.
func (c *Client) UltimoRelease(ctx context.Context, so string) (*Release, error) {
	u := c.base + "/rest/v1/launcher?select=so,versao,sha256,url,assinatura&so=eq." + url.QueryEscape(so) + "&order=criado_em.desc&limit=1"
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+c.anon)
	resp, err := c.do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("manifesto de update %d", resp.StatusCode)
	}
	var arr []Release
	if err := json.NewDecoder(resp.Body).Decode(&arr); err != nil {
		return nil, err
	}
	if len(arr) == 0 {
		return nil, nil
	}
	return &arr[0], nil
}

// do executa a requisição repetindo com espera crescente quando a falha é
// temporária (rede, 429 ou 5xx). Só repete métodos idempotentes (GET/HEAD).
func (c *Client) do(req *http.Request) (*http.Response, error) {
	idem := req.Method == http.MethodGet || req.Method == http.MethodHead
	espera := 400 * time.Millisecond
	for tent := 1; ; tent++ {
		resp, err := c.http.Do(req)
		temporaria := err != nil || resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode >= 500
		if !idem || !temporaria || tent >= 3 || req.Context().Err() != nil {
			return resp, err
		}
		if resp != nil {
			resp.Body.Close()
		}
		select {
		case <-req.Context().Done():
			return nil, req.Context().Err()
		case <-time.After(espera):
		}
		espera *= 3
	}
}

// RPC chama uma função do banco (POST /rest/v1/rpc/<fn>) com o token do
// próprio usuário, para que a função enxergue auth.email()/auth.uid().
func (c *Client) RPC(ctx context.Context, token, fn string, corpo any) (json.RawMessage, error) {
	b, err := json.Marshal(corpo)
	if err != nil {
		return nil, err
	}
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/rest/v1/rpc/"+url.PathEscape(fn), strings.NewReader(string(b)))
	req.Header.Set("apikey", c.anon)
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	dados, err := io.ReadAll(io.LimitReader(resp.Body, 256<<10))
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("rpc %s %d", fn, resp.StatusCode)
	}
	if !json.Valid(dados) {
		return nil, errors.New("rpc " + fn + ": resposta inválida")
	}
	return json.RawMessage(dados), nil
}
