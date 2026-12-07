// Comando launcher: sobe o servidor local, abre a janela e cuida do ciclo de vida.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/lunorsistemas-max/lunor-launcher/internal/aviso"
	"github.com/lunorsistemas-max/lunor-launcher/internal/browser"
	"github.com/lunorsistemas-max/lunor-launcher/internal/config"
	"github.com/lunorsistemas-max/lunor-launcher/internal/paths"
	"github.com/lunorsistemas-max/lunor-launcher/internal/secretstore"
	"github.com/lunorsistemas-max/lunor-launcher/internal/server"
	"github.com/lunorsistemas-max/lunor-launcher/internal/supa"
	"github.com/lunorsistemas-max/lunor-launcher/internal/update"
	"github.com/lunorsistemas-max/lunor-launcher/web"
)

const tituloAviso = "Lunor Launcher"

func main() {
	log.SetFlags(log.LstdFlags)
	if f := abrirRegistro(); f != nil {
		defer f.Close()
	}
	exe, _ := os.Executable()
	log.Printf("Lunor Launcher %s iniciando (%s)", config.Versao, exe)
	defer func() {
		if r := recover(); r != nil {
			log.Printf("falha inesperada: %v", r)
			aviso.Erro(tituloAviso, fmt.Sprintf("O Lunor Launcher encontrou um erro e precisou fechar.\n\n%v\n\nDetalhes em: %s", r, caminhoRegistro()))
			os.Exit(1)
		}
	}()

	// Servidor na PORTA FIXA do loopback (origem estável => a sessão do Supabase
	// persiste no navegador e o usuário loga uma vez só). Se a porta já estiver
	// em uso, assume que o launcher já está aberto: abre a janela nele e sai
	// (instância única).
	baseURL := fmt.Sprintf("http://127.0.0.1:%d", config.PortaLauncher)
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", config.PortaLauncher))
	if err != nil {
		log.Printf("porta %d ocupada: %v", config.PortaLauncher, err)
		outra := versaoEmExecucao(baseURL)
		if outra == config.Versao {
			// instância única: este mesmo launcher já está aberto; só mostra a janela.
			perfil, _ := paths.DadosLunor()
			perfil = filepath.Join(perfil, "perfis", "_launcher")
			if _, err := browser.AbrirApp(baseURL+"/", perfil, 1040, 760); err != nil {
				aviso.Erro(tituloAviso, "O Lunor Launcher já está aberto, mas não foi possível mostrar a janela.\n\nAbra no navegador: "+baseURL)
			}
			return
		}
		quem := "Outro programa"
		if outra != "" {
			quem = "Uma versão antiga do Lunor Launcher (" + outra + ")"
		}
		log.Printf("conflito: %s na porta %d", quem, config.PortaLauncher)
		aviso.Erro(tituloAviso, quem+" já está aberto(a) neste computador e impede a versão "+config.Versao+" de iniciar.\n\n"+
			"Como resolver:\n1. Feche todas as janelas do Lunor Launcher.\n2. Abra o Gerenciador de Tarefas (Ctrl+Shift+Esc).\n"+
			"3. Encerre os processos \"Lunor Launcher\" que aparecerem.\n4. Abra este arquivo de novo.\n\nSe continuar, reinicie o computador.")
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
		log.Printf("servidor de apps: %v", err)
		aviso.Erro(tituloAviso, "Não foi possível iniciar o Lunor Launcher (servidor dos sistemas).\n\n"+err.Error()+"\n\nDetalhes em: "+caminhoRegistro())
		os.Exit(1)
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
		log.Printf("não abriu a janela: %v", err)
		aviso.Erro(tituloAviso, "O Lunor Launcher está rodando, mas não conseguiu abrir a janela.\n\nInstale o Google Chrome ou o Microsoft Edge, ou abra no navegador:\n"+baseURL)
	} else {
		log.Printf("janela aberta em %s", baseURL)
	}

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

// versaoEmExecucao pergunta ao que estiver na porta do launcher qual versão é.
// Devolve "" se não for um Lunor Launcher (ou se não responder).
func versaoEmExecucao(baseURL string) string {
	cli := &http.Client{Timeout: 3 * time.Second}
	r, err := cli.Get(baseURL + "/api/estado")
	if err != nil {
		return ""
	}
	defer r.Body.Close()
	var e struct {
		Versao string `json:"versao"`
	}
	if json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&e) != nil {
		return ""
	}
	return e.Versao
}

func caminhoRegistro() string {
	dir, err := paths.DadosLunor()
	if err != nil {
		return "launcher.log"
	}
	return filepath.Join(dir, "launcher.log")
}

// abrirRegistro grava o log em %LOCALAPPDATA%\Lunor\launcher.log (zera acima de 1 MB).
func abrirRegistro() *os.File {
	p := caminhoRegistro()
	if st, err := os.Stat(p); err == nil && st.Size() > 1<<20 {
		_ = os.Remove(p)
	}
	f, err := os.OpenFile(p, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return nil
	}
	log.SetOutput(io.MultiWriter(os.Stderr, f))
	return f
}
