// Comando launcher: sobe o servidor local, abre a janela e cuida do ciclo de vida.
package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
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

	// atualização reversível: se a versão nova falhou ao iniciar, volta à anterior
	if exe := update.ExecutavelAtual(); exe != "" {
		if voltou, _ := update.VerificarRollback(exe); voltou {
			log.Printf("atualização revertida para a versão anterior")
			c := exec.Command(exe, os.Args[1:]...)
			_ = c.Start()
			return
		}
	}

	// Servidor na PORTA FIXA do loopback (origem estável => a sessão do Supabase
	// persiste no navegador e o usuário loga uma vez só). Se a porta já estiver
	// em uso, assume que o launcher já está aberto: abre a janela nele e sai
	// (instância única).
	baseURL := fmt.Sprintf("http://127.0.0.1:%d", config.PortaLauncher)
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", config.PortaLauncher))
	if err != nil {
		perfil, _ := paths.DadosLunor()
		perfil = filepath.Join(perfil, "perfis", "_launcher")
		_, _ = browser.AbrirApp(baseURL+"/", perfil, 1040, 760)
		return
	}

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
		ReadTimeout:       2 * time.Minute,
		IdleTimeout:       2 * time.Minute,
		MaxHeaderBytes:    64 << 10,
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

	// confirma a atualização pendente quando a janela der sinal de vida
	go func() {
		time.Sleep(5 * time.Second) // ignora o "vivo" inicial do próprio servidor
		for i := 0; i < 120; i++ {
			time.Sleep(time.Second)
			if globalSrv.OciosoDesde() < 2*time.Second {
				update.Confirmar(update.ExecutavelAtual())
				return
			}
		}
	}()

	// backup automático diário dos dados dos apps (cifrado, 7 cópias)
	go srv.BackupAutomatico()
	server.Registrar("info", "inicio", "launcher iniciado", map[string]any{"versao": config.Versao})

	// checagem de atualização em segundo plano (assinada; fail-closed)
	go verificarUpdate(cli)

	// encerramento ocioso: se nenhuma janela der sinal de vida por N segundos, sai.
	ociosoLoop(httpSrv)
}

func verificarUpdate(cli *supa.Client) {
	// verifica ao abrir e depois de tempos em tempos (atualização automática)
	aplicar := func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		rel, err := update.Verificar(ctx, cli)
		if err != nil || rel == nil {
			return
		}
		log.Printf("atualização %s disponível", rel.Versao)
		if globalSrv != nil {
			globalSrv.DefinirAtualizacao("baixando")
		}
		novo, err := update.Baixar(ctx, rel, update.DirDoExecutavel())
		if err != nil {
			// fail-closed: sem assinatura válida (ou chave não configurada), não aplica.
			log.Printf("update não aplicado: %v", err)
			if globalSrv != nil {
				globalSrv.DefinirAtualizacao("")
			}
			return
		}
		if globalSrv != nil {
			globalSrv.DefinirAtualizacao("pronto")
		}
		time.Sleep(1 * time.Second)
		if err := update.Aplicar(novo); err != nil {
			log.Printf("falha ao aplicar update: %v", err)
			if globalSrv != nil {
				globalSrv.DefinirAtualizacao("")
			}
		}
	}
	time.Sleep(4 * time.Second)
	aplicar()
	tick := time.NewTicker(6 * time.Hour)
	defer tick.Stop()
	for range tick.C {
		aplicar()
	}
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
