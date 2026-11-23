// Comando launcher: sobe o servidor local, abre a janela e cuida do ciclo de vida.
package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/browser"
	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
	"github.com/lunorsistemas-max/lunor-launcher/internal/secretstore"
	"github.com/lunorsistemas-max/lunor-launcher/internal/server"
	"github.com/lunorsistemas-max/lunor-launcher/internal/supa"
	"github.com/lunorsistemas-max/lunor-launcher/internal/update"
	"github.com/lunorsistemas-max/lunor-launcher/web"
)

func main() {
	log.SetFlags(0)

	// instância única + servidor na porta loopback
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatalf("não foi possível iniciar o servidor local: %v", err)
	}
	baseURL := "http://" + ln.Addr().String()

	cli := supa.New()
	cofre := secretstore.New()

	srv := server.New(web.FS(), cli, cofre)
	srv.SetBaseURL(baseURL)
	srv.Carregar()
	globalSrv = srv

	appSrv, err := server.NovoAppServer()
	if err != nil {
		log.Fatalf("servidor de apps: %v", err)
	}
	srv.AnexarAppServer(appSrv)

	httpSrv := &http.Server{
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 15 * time.Second,
	}
	go func() {
		if err := httpSrv.Serve(ln); err != nil && err != http.ErrServerClosed {
			log.Printf("servidor encerrado: %v", err)
		}
	}()

	// abre a janela principal do launcher
	perfil, _ := paths.DadosLunor()
	perfil = filepath.Join(perfil, "perfis", "_launcher")
	_ = os.MkdirAll(perfil, 0o700)
	if _, err := browser.AbrirApp(baseURL+"/", perfil, 1040, 760); err != nil {
		fmt.Println("Abra o Lunor Launcher em:", baseURL)
	}

	// checagem de atualização em segundo plano (assinada; fail-closed)
	go verificarUpdate(cli)

	// encerramento ocioso: se nenhuma janela der sinal de vida por N segundos, sai.
	ociosoLoop(httpSrv)
}

func verificarUpdate(cli *supa.Client) {
	time.Sleep(4 * time.Second)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	rel, err := update.Verificar(ctx, cli)
	if err != nil || rel == nil {
		return
	}
	// Há versão nova. O download exige assinatura ed25519 válida; se a chave
	// pública ainda não foi configurada, Baixar recusa e nada é aplicado.
	log.Printf("atualização %s disponível", rel.Versao)
}

func ociosoLoop(httpSrv *http.Server) {
	// dá um tempo inicial para a primeira janela abrir e chamar /vivo
	time.Sleep(10 * time.Second)
	limite := time.Duration(config.IdleShutdownSegundos) * time.Second
	tick := time.NewTicker(5 * time.Second)
	defer tick.Stop()
	for range tick.C {
		if ocioso := globalSrv.OciosoDesde(); ocioso > limite {
			ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			_ = httpSrv.Shutdown(ctx)
			cancel()
			os.Exit(0)
		}
	}
}

// globalSrv é preenchido em main para o loop de ociosidade.
var globalSrv *server.Server
