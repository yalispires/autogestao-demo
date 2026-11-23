"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Rascunho } from "@/domain/wizard";
import type { Resultado, State } from "@/domain/types";
import { seedInicial } from "@/domain/seed-inicial";
import { CHAVE_SALVO, comPadroes, estadoValido, lerSalvo } from "@/lib/persistencia";
import { auditar, registrarAuditoria } from "@/domain/auditoria";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { gerarRecorrencias } from "@/domain/finance";

interface Ctx {
  state: State; run: (fn: (s: State) => Resultado) => Resultado;
  /** true depois de carregar o que estava salvo neste navegador. */
  pronto: boolean;
  /** Volta à base inicial (cidades, funcionários e locais informados + 5 alunos fictícios). */
  reset: () => void;
  /** Quem está "logado" nos portais de demonstração (instrutor e aluno). No sistema real virá do login. */
  atores: { instrutor?: string; aluno?: string };
  setAtor: (perfil: "instrutor" | "aluno", id: string) => void;
  /** Substitui tudo pelos dados de demonstração. */
  carregarDemo: () => void;
  /** Substitui os dados por um backup (texto JSON). Devolve mensagem de erro, ou null se deu certo. */
  importar: (json: string) => string | null;
  /** Gera o texto JSON de backup de tudo. */
  exportar: () => string;
  rascunho: Rascunho | null; setRascunho: (r: Rascunho | null) => void;
  /** Ficha de aluno aberta (pode ser aberta de qualquer tela, pela pesquisa global). */
  fichaAlunoId: string | null; setFichaAlunoId: (id: string | null) => void;
  /** Intenção de uma ação rápida (ex.: "crm:novo"): a tela de destino abre o formulário certo. */
  intencao: string | null; setIntencao: (i: string | null) => void;
}
const StoreCtx = createContext<Ctx | null>(null);

/** Usuário de demonstração de cada perfil (no sistema real virá do login). Instrutor e aluno escolhem "quem são". */
const USUARIO_DO_PERFIL: Record<string, string> = { gestor: "F1", gerente: "F2", atendente: "F3", instrutor: "F4" };
export function usuarioDoPerfil(perfil: string, state: State, atores: { instrutor?: string; aluno?: string }): string {
  if (perfil === "instrutor") { const ins = state.funcionarios.filter((f) => f.cargo === "instrutor" && f.ativo); return ins.find((f) => f.id === atores.instrutor)?.id ?? ins[0]?.id ?? ""; }
  if (perfil === "aluno") return state.alunos.find((a) => a.id === atores.aluno)?.id ?? state.alunos[0]?.id ?? "";
  return USUARIO_DO_PERFIL[perfil] ?? "F3";
}

/** Estado salvo automaticamente neste navegador (localStorage). Sem servidor ainda: o banco de dados real vem na Fase 7. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(seedInicial);
  const [pronto, setPronto] = useState(false);
  const [atores, setAtores] = useState<{ instrutor?: string; aluno?: string }>({});
  // Carrega o que estava salvo (depois de montar, para o servidor e o navegador começarem iguais).
  useEffect(() => {
    const salvo = lerSalvo();
    // Gera as despesas recorrentes dos próximos 60 dias (sem duplicar) e registra na auditoria como "sistema".
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (salvo) setState(auditar(salvo, gerarRecorrencias(salvo, HOJE), { porId: "sistema", em: agoraTexto() }));
    try { const a = localStorage.getItem("autogestao:ator:v1"); if (a) setAtores(JSON.parse(a)); } catch { /* sem ator salvo */ }
    setPronto(true);
  }, []);
  // Sinal de que os dados salvos já carregaram e a tela já foi refeita com eles (usado pelos testes e2e).
  useEffect(() => { if (pronto) document.documentElement.dataset.pronto = "1"; }, [pronto]);
  // Salva a cada mudança.
  useEffect(() => {
    if (!pronto) return; // só depois de carregar o salvo (senão apagaria o que estava salvo)
    const t = setTimeout(() => { try { localStorage.setItem(CHAVE_SALVO, JSON.stringify(state)); } catch { /* sem espaço ou bloqueado: segue sem salvar */ } }, 300);
    const sair = () => { try { localStorage.setItem(CHAVE_SALVO, JSON.stringify(state)); } catch { /* idem */ } };
    window.addEventListener("pagehide", sair);
    return () => { clearTimeout(t); window.removeEventListener("pagehide", sair); };
  }, [state, pronto]);
  useEffect(() => {
    if (!pronto) return;
    try { localStorage.setItem("autogestao:ator:v1", JSON.stringify(atores)); } catch { /* segue sem salvar */ }
  }, [atores, pronto]);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [fichaAlunoId, setFichaAlunoId] = useState<string | null>(null);
  const [intencao, setIntencao] = useState<string | null>(null);
  const caminho = usePathname();
  // Sair de uma tela e voltar começa do zero: a ficha aberta e o rascunho de matrícula não "grudam" na navegação.
  const telaAtual = caminho.split("/")[2] ?? "";
  const [telaAnterior, setTelaAnterior] = useState(telaAtual);
  if (telaAnterior !== telaAtual) {
    setTelaAnterior(telaAtual);
    if (telaAtual !== "alunos" && fichaAlunoId) setFichaAlunoId(null);
    if (telaAtual !== "matricula" && rascunho) setRascunho(null);
  }
  const porId = usuarioDoPerfil(caminho.split("/")[1] ?? "", state, atores);
  // Caminho único de gravação: aplica a operação e registra na auditoria o que ela mudou (dinheiro, vendas, contratos...).
  const run = useCallback((fn: (s: State) => Resultado) => {
    const r = fn(state);
    if (r.ok) setState(auditar(state, r.state, { porId, em: agoraTexto() }));
    return r;
  }, [state, porId]);
  return <StoreCtx.Provider value={{ state, run, pronto, atores, setAtor: (perfil, id) => setAtores((a) => ({ ...a, [perfil]: id })), reset: () => setState(seedInicial), carregarDemo: () => { void import("@/domain/seed").then((m) => setState(m.seed)).catch(() => undefined); },
    exportar: () => JSON.stringify({ app: "autogestao", versao: 1, salvoEm: new Date().toISOString(), dados: state }, null, 1),
    importar: (json: string) => {
      try {
        const o = JSON.parse(json);
        const d = o?.app === "autogestao" ? o.dados : o;
        if (!estadoValido(d)) return "Arquivo inválido: não parece um backup do AutoGestão.";
        setState(registrarAuditoria(comPadroes(d), { area: "dados", acao: "Backup restaurado", refId: "backup", resumo: `Arquivo salvo em ${typeof o?.salvoEm === "string" ? o.salvoEm.slice(0, 16).replace("T", " ") : "data desconhecida"}` }, { porId, em: agoraTexto() }));
        return null;
      } catch { return "Não consegui ler o arquivo (JSON inválido)."; }
    }, rascunho, setRascunho, fichaAlunoId, setFichaAlunoId, intencao, setIntencao }}>{children}</StoreCtx.Provider>;
}

/** Abre o assistente de matrícula (já pré-preenchido) na tela "Nova matrícula" do perfil atual. */
export function useIniciarMatricula() {
  const { setRascunho } = useStore();
  const router = useRouter();
  const perfil = usePathname().split("/")[1];
  return (r: Rascunho) => { setRascunho(r); router.push(`/${perfil}/matricula`); };
}

/** Ir para uma tela do perfil atual, opcionalmente já com a ação aberta (intenção). */
export function useIrPara() {
  const { setIntencao } = useStore();
  const router = useRouter();
  const perfil = usePathname().split("/")[1];
  return (slug: string, intencao?: string) => { setIntencao(intencao ?? null); router.push(`/${perfil}/${slug}`); };
}

/** Abre a ficha completa de um aluno, de qualquer tela. */
export function useAbrirFicha() {
  const { setFichaAlunoId, setIntencao } = useStore();
  const router = useRouter();
  const perfil = usePathname().split("/")[1];
  /** `aba` (opcional) abre a ficha já numa seção, ex.: "lancamentos" (Financeiro). */
  return (alunoId: string, aba?: string) => { setIntencao(aba ? `ficha:${aba}` : null); setFichaAlunoId(alunoId); router.push(`/${perfil}/alunos`); };
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("StoreProvider ausente");
  return c;
}

export const nomeFunc = (s: State, id: string) => {
  const f = s.funcionarios.find((x) => x.id === id);
  return f ? `${f.nome}${f.ativo ? "" : " (inativa)"}` : "—";
};

export function Aviso({ msg, ok }: { msg: string; ok?: boolean }) {
  if (!msg) return null;
  return <p role="status" className={`rounded-lg px-3 py-2 text-sm ${ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg}</p>;
}

export const inputCls = "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400";
export const btnCls = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700 active:scale-[.98] disabled:opacity-40";
export const btn2Cls = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-800 active:scale-[.98] disabled:opacity-50";
