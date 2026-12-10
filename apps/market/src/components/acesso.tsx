"use client";

import { useState, type ReactNode } from "react";
import { criarEmpresa, entrar, recuperarSenha, redefinirSenha } from "@/server/acoes";
import Link from "next/link";
import { Entrada, Enviar, FormAcao, Selecao } from "@/components/ui/form";
import { ToastProvider } from "@/components/ui/toast";
import { LogoMarket, SeloMarca } from "@/components/marca";

const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

export function TelaAcesso({ titulo, destaque, descricao, children }: { titulo: string; destaque: string; descricao: string; children: ReactNode }) {
  return (
    <ToastProvider>
      <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
        <section
          className="relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex"
          style={{ background: "linear-gradient(135deg, #c901ff 0%, #4521ef 50%, #030073 100%)" }}
        >
          <SeloMarca tamanho={40} />
          <div>
            <LogoMarket tamanho={44} />
            <p className="mt-10 max-w-md text-[28px] font-light leading-snug tracking-[-0.01em]">
              Estoque com validade, compras pela NF-e, preço e margem — cada filial isolada, cada número vindo do seu banco.
            </p>
          </div>
          <p className="text-sm text-white/75">Lunor. Uma nova visão do futuro.</p>
        </section>
        <section className="flex items-center justify-center px-4 py-12">
          <div className="vidro-denso brilho w-full max-w-sm rounded-[28px] p-7">
            <div className="mb-8 lg:hidden"><LogoMarket tamanho={16} /></div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {titulo} <span className="font-serif font-normal italic text-accent">{destaque}</span>
            </h1>
            <p className="mb-6 mt-1 text-sm text-muted">{descricao}</p>
            {children}
          </div>
        </section>
      </main>
    </ToastProvider>
  );
}

export function FormLogin({ modo, erroLink }: { modo: "supabase" | "local"; erroLink?: boolean }) {
  const [cadastro, setCadastro] = useState(false);
  return (
    <>
      <FormAcao acao={entrar} manterAberto>
        {(e) => (
          <>
            {erroLink && !e.erro && !e.ok && (
              <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                O link expirou ou já foi usado. Entre com sua senha ou peça um novo.
              </p>
            )}
            {e.ok && e.mensagem && <p role="status" className="rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm">{e.mensagem}</p>}
            <Entrada rotulo="E-mail" name="email" type="email" autoComplete="email" required erro={e.campos?.email} />
            {modo === "supabase" && (
              <Entrada rotulo="Senha" name="senha" type="password" autoComplete={cadastro ? "new-password" : "current-password"} required minLength={8} erro={e.campos?.senha} />
            )}
            <input type="hidden" name="modo" value={cadastro ? "cadastro" : "entrar"} />
            <Enviar className="w-full">{cadastro ? "Criar conta" : "Entrar"}</Enviar>
          </>
        )}
      </FormAcao>
      {modo === "supabase" ? (
        <div className="mt-4 flex justify-between gap-3 text-sm">
          <button onClick={() => setCadastro((c) => !c)} className="text-accent hover:underline">
            {cadastro ? "Já tenho conta" : "Criar uma conta"}
          </button>
          {!cadastro && <Link href="/recuperar" className="text-muted hover:text-text hover:underline">Esqueci minha senha</Link>}
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-muted">
          Modo de desenvolvimento: entrada só com e-mail, sem senha, com banco local. Em produção o login é pelo Supabase Auth e este modo fica desativado.
        </p>
      )}
    </>
  );
}

export function FormEmpresa() {
  return (
    <FormAcao acao={criarEmpresa} manterAberto>
      {(e) => (
        <>
          <Entrada rotulo="Nome do mercado" name="nome" required placeholder="Ex.: Mercado Bom Preço" erro={e.campos?.nome} />
          <Entrada rotulo="CNPJ (opcional)" name="cnpj" inputMode="numeric" erro={e.campos?.cnpj} ajuda="Só números" />
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Entrada rotulo="Primeira loja" name="filial" defaultValue="Loja principal" required erro={e.campos?.nome} />
            <Selecao rotulo="UF" name="uf" defaultValue="SP" opcoes={UFS.map((u) => ({ valor: u, nome: u }))} />
          </div>
          <Enviar className="w-full">Criar e começar</Enviar>
        </>
      )}
    </FormAcao>
  );
}

export function FormRecuperar() {
  return (
    <FormAcao acao={recuperarSenha} manterAberto>
      {(e) => (
        <>
          {e.ok && e.mensagem && <p role="status" className="rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-sm">{e.mensagem}</p>}
          <Entrada rotulo="E-mail da conta" name="email" type="email" autoComplete="email" required erro={e.campos?.email} />
          <Enviar className="w-full">Enviar link</Enviar>
          <Link href="/login" className="block text-center text-sm text-muted hover:text-text hover:underline">Voltar para entrar</Link>
        </>
      )}
    </FormAcao>
  );
}

export function FormNovaSenha() {
  return (
    <FormAcao acao={redefinirSenha} manterAberto>
      {(e) => (
        <>
          <Entrada rotulo="Nova senha" name="senha" type="password" autoComplete="new-password" required minLength={8} erro={e.campos?.senha} ajuda="Ao menos 8 caracteres" />
          <Entrada rotulo="Repita a nova senha" name="confirmacao" type="password" autoComplete="new-password" required erro={e.campos?.confirmacao} />
          <Enviar className="w-full">Salvar nova senha</Enviar>
        </>
      )}
    </FormAcao>
  );
}
