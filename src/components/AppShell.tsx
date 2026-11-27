"use client";
import { Bell, Menu, RefreshCw, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { todasPendencias } from "@/domain/pendencias";
import { HOJE } from "@/domain/relogio";
import { gruposDoPerfil, iconeDe, perfilComPermissoes } from "@/lib/menu";
import type { Perfil } from "@/lib/profiles";
import { useStore, usuarioDoPerfil } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { AcoesRapidas } from "./AcoesRapidas";
import { CommandPalette } from "./CommandPalette";
import { Icone } from "./Icone";

const iniciais = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

export function AppShell({ perfil: perfilBase, children }: { perfil: Perfil; children: ReactNode }) {
  const path = usePathname();
  const { state, irCom, navegacao, falhaDados, textoIlegivel, reset, setAtor, atores, pronto } = useStore();
  // O menu mostra só o que a pessoa tem permissão de abrir.
  const perfil = perfilComPermissoes(perfilBase, state, usuarioDoPerfil(perfilBase.id, state, atores));
  const [gaveta, setGaveta] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState(false);
  const equipe = perfil.id === "gestor" || perfil.id === "gerente" || perfil.id === "atendente";
  const grupos = gruposDoPerfil(perfil);
  const painel = equipe && (path === `/${perfil.id}/painel` || path === `/${perfil.id}/orcamentos`); // painéis e Central usam mais largura
  const atual = perfil.nav.find((n) => path === `/${perfil.id}/${n.slug}`);

  // atalho global: Ctrl/⌘ + K abre a pesquisa
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setBusca(true); } };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  const { id: usuarioId, alunoId } = useUsuarioAtual();
  const nomeAtor = perfil.id === "instrutor" ? state.funcionarios.find((f) => f.id === usuarioId)?.nome : perfil.id === "aluno" ? state.alunos.find((a) => a.id === alunoId)?.nome : undefined;
  const todas = equipe ? todasPendencias(state, HOJE) : [];
  const minhas = perfil.id === "atendente" ? todas.filter((p) => p.responsavelId === usuarioId) : todas;

  // menu claro: o laranja (a cor da empresa) marca onde a pessoa está
  const nav = (compacto: boolean) => (
    <nav className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 pb-4 pt-3" aria-label="Menu principal">
      {grupos.map((g) => (
        <div key={g.id}>
          {g.titulo && !compacto && <p className="mb-1 px-3 text-xs font-semibold text-slate-500">{g.titulo}</p>}
          {g.titulo && compacto && <div className="mx-3 mb-2 border-t border-slate-200" />}
          <ul className="space-y-0.5">
            {g.itens.map((n) => {
              const href = `/${perfil.id}/${n.slug}`;
              const ativo = path === href;
              const breve = n.fase > 5;
              return (
                <li key={n.slug}>
                  <Link
                    href={href} onClick={() => { setGaveta(false); irCom(null, n.slug); }} title={compacto ? n.label : undefined} aria-current={ativo ? "page" : undefined}
                    className={`group relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${ativo ? "bg-orange-100 font-semibold text-orange-800" : breve ? "text-slate-400 hover:bg-slate-100" : "font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"} ${compacto ? "justify-center" : ""}`}
                  >
                    {ativo && <span aria-hidden className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-orange-600" />}
                    <Icone nome={iconeDe(n.slug)} className={`h-[19px] w-[19px] shrink-0 ${ativo ? "text-orange-700" : "text-slate-500 group-hover:text-apoio-800"}`} />
                    {!compacto && <span className="flex-1 truncate">{n.label}</span>}
                    {!compacto && breve && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">em breve</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  // a logomarca e o nome são da empresa; o AutoGestão assina embaixo
  const empresa = state.cadastro.empresa ?? {};
  const marca = (compacto: boolean) => (
    <div className={`flex h-[4.25rem] shrink-0 items-center gap-2.5 border-b border-slate-200 px-4 ${compacto ? "justify-center px-0" : ""}`}>
      {empresa.logo
        // eslint-disable-next-line @next/next/no-img-element -- logo em base64 (data URL)
        ? <img src={empresa.logo} alt={compacto ? empresa.nome ?? "Logomarca da empresa" : ""} width={40} height={40} className="h-10 w-10 shrink-0 object-contain" />
        : <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-700 text-sm font-bold text-white">AG</span>}
      {!compacto && (empresa.nome
        ? <span className="min-w-0"><span className="block truncate text-[15px] font-bold leading-tight text-apoio-800">{empresa.nome}</span><span className="block text-[11px] font-medium text-slate-500" translate="no">AutoGestão</span></span>
        : <span className="text-lg font-bold tracking-tight text-apoio-800" translate="no">Auto<span className="text-orange-700">Gestão</span></span>)}
    </div>
  );

  const usuario = (compacto: boolean) => (
    <div className={`border-t border-slate-200 p-3 ${compacto ? "flex justify-center" : ""}`}>
      <div className={`flex items-center gap-3 rounded-xl bg-slate-100 p-2.5 ${compacto ? "p-1.5" : ""}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-apoio-800 text-xs font-bold text-white">{iniciais(nomeAtor ?? perfil.usuario)}</span>
        {!compacto && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{nomeAtor ?? perfil.usuario}</p>
            <Link href="/" className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-orange-800"><RefreshCw className="h-3 w-3" aria-hidden /> Trocar perfil · {perfil.nome}</Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen md:flex">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-orange-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">Pular para o conteúdo</a>
      {/* Menu lateral (computador): fica recolhido e abre sozinho quando o mouse passa (ou ao navegar por teclado) */}
      <div className="hidden w-[4.5rem] shrink-0 md:block" aria-hidden />
      <aside
        onMouseEnter={() => setAberto(true)} onMouseLeave={() => setAberto(false)}
        onFocus={() => setAberto(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAberto(false); }}
        className={`fixed left-0 top-0 z-40 hidden h-screen flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width,box-shadow] duration-200 md:flex ${aberto ? "w-64 shadow-xl shadow-slate-900/10" : "w-[4.5rem]"}`}
      >
        {marca(!aberto)}
        {nav(!aberto)}
        {usuario(!aberto)}
      </aside>

      {/* Menu em gaveta (celular) */}
      {gaveta && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-slate-900/40" onClick={() => setGaveta(false)} />
          <div className="relative flex h-full w-72 max-w-[85%] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between pr-3">{marca(false)}<button type="button" onClick={() => setGaveta(false)} aria-label="Fechar" className="rounded-lg p-2.5 text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
            {nav(false)}
            {usuario(false)}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-1 text-center text-[11px] text-slate-600">Versão de testes · dados salvos neste navegador · sem login real</div>
        {falhaDados && (
          <div role="alert" className="border-b border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 md:px-8">
            {falhaDados === "ilegivel" ? <><strong>Não consegui ler os dados salvos neste navegador.</strong> Nada foi apagado e nada novo está sendo salvo.{" "}
              <button type="button" className="font-semibold underline" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([textoIlegivel()], { type: "application/json" })); a.download = "autogestao-dados-nao-lidos.json"; a.click(); URL.revokeObjectURL(a.href); }}>Baixar cópia</button>{" · "}
              <button type="button" className="font-semibold underline" onClick={() => { if (confirm("Começar com a base inicial? A cópia dos dados não lidos continua guardada neste navegador.")) reset(); }}>Começar com a base inicial</button></>
              : <><strong>Não foi possível salvar neste navegador</strong> (espaço cheio ou bloqueado). O que for feito agora pode se perder: exporte um backup em Cadastros, Dados e backup.</>}
          </div>
        )}
        <header className="sticky top-0 z-30 flex min-h-[4.25rem] items-center gap-3 border-b border-slate-200 bg-white px-4 py-2.5 md:px-8">
          <button type="button" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" onClick={() => setGaveta(true)} aria-label="Abrir menu"><Menu className="h-5 w-5" /></button>
          <p className="hidden text-sm font-semibold text-slate-700 sm:block">{atual?.label ?? perfil.nome}</p>
          <div className="flex-1" />
          {(perfil.id === "instrutor" || perfil.id === "aluno" || perfil.id === "atendente" || perfil.id === "gestor" || perfil.id === "gerente") && (
            <label className="flex min-w-[7rem] max-w-xs flex-1 shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs text-slate-500 shadow-sm">
              <span className="hidden shrink-0 font-semibold sm:inline">Entrando como</span>
              <select
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-slate-800 outline-none"
                value={perfil.id === "aluno" ? alunoId : usuarioId} onChange={(e) => setAtor(perfil.id as "instrutor" | "aluno" | "atendente" | "gestor" | "gerente", e.target.value)} aria-label="Escolher quem está usando o portal (demonstração)"
              >
                {perfil.id !== "aluno"
                  ? state.funcionarios.filter((f) => f.cargo === perfil.id && f.ativo).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)
                  : state.alunos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </select>
            </label>
          )}
          {equipe && (
            <button type="button" onClick={() => setBusca(true)} className="flex h-10 w-full min-w-0 max-w-sm shrink items-center gap-2 rounded-2xl border border-slate-200 bg-white/80 px-3.5 text-sm text-slate-500 shadow-sm transition hover:border-orange-300 hover:shadow-md" aria-label="Pesquisar aluno ou tela">
              <Search className="h-4 w-4" aria-hidden /> <span className="flex-1 truncate text-left">Pesquisar aluno, tela ou ação…</span>
              <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-400 sm:block">Ctrl K</kbd>
            </button>
          )}
          {equipe && (
            <Link href={`/${perfil.id}/pendencias`} onClick={() => irCom(null, "pendencias")} className="relative rounded-2xl border border-slate-200 bg-white/80 p-2.5 text-slate-600 shadow-sm transition hover:border-orange-300 hover:text-orange-700" aria-label={`Pendências: ${minhas.length}`} title="Pendências">
              <Bell className="h-5 w-5" aria-hidden />
              {minhas.length > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-700 px-1 text-[10px] font-semibold text-white">{minhas.length}</span>}
            </Link>
          )}
        </header>
        <main id="conteudo" className={`mx-auto w-full flex-1 space-y-6 p-4 pb-32 md:pb-32 ${painel ? "max-w-[96rem] md:p-6" : "max-w-6xl md:p-8"}`}><Fragment key={`${pronto ? "dados" : "inicial"}:${path}:${navegacao}`}>{children}</Fragment></main>
        {perfil.id === "instrutor" && (
          <nav aria-label="Menu do instrutor" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur md:hidden">
            {perfil.nav.map((n) => {
              const href = `/${perfil.id}/${n.slug}`;
              const ativo = path === href;
              return (
                <Link key={n.slug} href={href} onClick={() => irCom(null, n.slug)} aria-current={ativo ? "page" : undefined} className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold ${ativo ? "text-orange-700" : "text-slate-500"}`}>
                  <Icone nome={iconeDe(n.slug)} className={`h-6 w-6 ${ativo ? "text-orange-600" : ""}`} />
                  <span className="truncate">{n.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {equipe && <AcoesRapidas perfil={perfil} onPesquisar={() => setBusca(true)} />}
      <CommandPalette perfil={perfil} aberto={busca} onFechar={() => setBusca(false)} />
    </div>
  );
}
