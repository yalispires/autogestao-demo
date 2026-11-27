"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Rascunho } from "@/domain/wizard";
import type { Resultado, State } from "@/domain/types";
import { seedInicial } from "@/domain/seed-inicial";
import { Balao } from "@/components/Balao";
import { CHAVE_SALVO, MIGRACAO_AULAS_MANUAIS, comPadroes, estadoValido, interpretar } from "@/lib/persistencia";
import { auditar, registrarAuditoria } from "@/domain/auditoria";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { aplicarBaixasAutomaticas, gerarRecorrencias } from "@/domain/finance";

interface Ctx {
  state: State; run: (fn: (s: State) => Resultado) => Resultado;
  /** Problema com os dados deste navegador (não leu ou não conseguiu salvar). Null = tudo certo. */
  falhaDados: "ilegivel" | "sem_salvar" | null;
  /** Texto original que não pôde ser lido (para baixar antes de recomeçar). */
  textoIlegivel: () => string;
  /** Muda a cada navegação feita pelo sistema: a tela é montada de novo, mesmo que o endereço seja o mesmo. */
  navegacao: number; /** Registra uma navegação, com a ação a abrir e a tela de destino. */ irCom: (intencao: string | null, destino: string) => void;
  /** Mostra um balão flutuante que continua na tela mesmo se o formulário que o gerou fechar. */
  avisar: (texto: string, ok?: boolean) => void;
  /** A última gravação tentada: os balões usam para aparecer de novo quando a ação se repete. */
  ultimaAcao: { n: number; erro: string; origem: Element | null };
  /** true depois de carregar o que estava salvo neste navegador. */
  pronto: boolean;
  /** Volta à base inicial (cidades, funcionários e locais informados + 5 alunos fictícios). */
  reset: () => void;
  /** Quem está "logado" nos portais de demonstração (instrutor e aluno). No sistema real virá do login. */
  atores: { instrutor?: string; aluno?: string; atendente?: string; gestor?: string; gerente?: string };
  setAtor: (perfil: "instrutor" | "aluno" | "atendente" | "gestor" | "gerente", id: string) => void;
  /** Substitui tudo pelos dados de demonstração. */
  carregarDemo: () => void;
  /** Substitui os dados por um backup (texto JSON). Devolve mensagem de erro, ou null se deu certo. */
  importar: (json: string) => string | null;
  /** Gera o texto JSON de backup de tudo. */
  exportar: () => string;
  rascunho: Rascunho | null; setRascunho: (r: Rascunho | null) => void;
  /** Ficha de aluno aberta (pode ser aberta de qualquer tela, pela pesquisa global). */
  fichaAlunoId: string | null; setFichaAlunoId: (id: string | null) => void;
  /** Intenção de uma ação rápida (ex.: "orcamentos:novo"): a tela de destino abre o formulário certo. */
  intencao: string | null; setIntencao: (i: string | null) => void;
}
const StoreCtx = createContext<Ctx | null>(null);

/** A base de partida já com os padrões do aplicativo (os mesmos dos dados salvos). */
const BASE = comPadroes(seedInicial);
/** O que o sistema faz sozinho: contas recorrentes e baixas automáticas que venceram. */
const rotinas = (s: State) => aplicarBaixasAutomaticas(s, HOJE);

export { usuarioDoPerfil } from "@/domain/usuarios";
import { usuarioDoPerfil } from "@/domain/usuarios";

/** Estado salvo automaticamente neste navegador (localStorage). Sem servidor ainda: o banco de dados real vem na Fase 7. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(BASE);
  const [pronto, setPronto] = useState(false);
  // Sempre a versão mais nova dos dados (uma resposta que chega atrasada não pode desfazer o que veio depois).
  const atualRef = useRef<State>(BASE);
  const gravadoRef = useRef<string | null>(null); // o último texto que esta aba leu ou gravou
  const ilegivelRef = useRef("");
  const [falhaDados, setFalha] = useState<"ilegivel" | "sem_salvar" | null>(null);
  const gravar = useCallback((s: State) => {
    if (ilegivelRef.current) return; // nunca grava por cima do que não conseguiu ler
    try { const txt = JSON.stringify(s); localStorage.setItem(CHAVE_SALVO, txt); gravadoRef.current = txt; setFalha(null); }
    catch { setFalha("sem_salvar"); }
  }, []);
  const aplicar = useCallback((s: State) => { atualRef.current = s; setState(s); gravar(s); }, [gravar]);
  /** Se outra aba gravou depois desta, passa a valer o que ela gravou. */
  const sincronizar = useCallback((): State => {
    try {
      const txt = localStorage.getItem(CHAVE_SALVO);
      if (txt && txt !== gravadoRef.current) {
        const d = interpretar(txt);
        if (d) { gravadoRef.current = txt; atualRef.current = d; setState(d); }
      }
    } catch { /* sem armazenamento: segue com a memória */ }
    return atualRef.current;
  }, []);
  const [atores, setAtores] = useState<{ instrutor?: string; aluno?: string; atendente?: string; gestor?: string; gerente?: string }>({});
  const [intencao, setIntencao] = useState<string | null>(null);
  const [destinoIntencao, setDestino] = useState("");
  const [navegacao, setNavegacao] = useState(0);
  const irCom = useCallback((i: string | null, destino: string) => { setIntencao(i); setDestino(destino); setNavegacao((n) => n + 1); }, []);
  const [fichaAlunoId, setFichaAlunoId] = useState<string | null>(null);
  const lerEndereco = useCallback((remontar?: boolean) => {
    const q = new URLSearchParams(window.location.search);
    const ir = q.get("ir");
    setIntencao(ir); setDestino(ir ? window.location.pathname.split("/")[2] ?? "" : "");
    const aluno = q.get("aluno");
    if (aluno) setFichaAlunoId(aluno);
    if (remontar) setNavegacao((n) => n + 1);
  }, []);
  // Carrega o que estava salvo (depois de montar, para o servidor e o navegador começarem iguais).
  useEffect(() => {
    let texto: string | null = null;
    try { texto = localStorage.getItem(CHAVE_SALVO); } catch { /* sem armazenamento */ }
    const salvo = texto ? interpretar(texto) : null;
    if (texto && !salvo) {
      // há dados, mas não dá para ler: guarda uma cópia e não grava nada por cima
      ilegivelRef.current = texto;
      try { localStorage.setItem(`${CHAVE_SALVO}:copia-ilegivel`, texto); } catch { /* sem espaço */ }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFalha("ilegivel");
    }
    // dados de antes dos pacotes flexíveis: guarda uma cópia recuperável antes de gravar no formato novo
    if (salvo && texto && !/"precos":\{"versao"/.test(texto)) {
      try { if (!localStorage.getItem(`${CHAVE_SALVO}:antes-dos-pacotes`)) localStorage.setItem(`${CHAVE_SALVO}:antes-dos-pacotes`, texto); } catch { /* sem espaço: segue sem a cópia */ }
    }
    if (salvo && texto && !texto.includes(MIGRACAO_AULAS_MANUAIS)) {
      try { if (!localStorage.getItem(`${CHAVE_SALVO}:antes-das-aulas-manuais`)) localStorage.setItem(`${CHAVE_SALVO}:antes-das-aulas-manuais`, texto); } catch { /* sem espaço: segue sem a cópia */ }
    }
    gravadoRef.current = texto;
    lerEndereco(); // abrir direto, atualizar a página ou abrir em outra aba mantém o filtro do endereço
    // Gera as despesas recorrentes dos próximos 60 dias (sem duplicar) e registra na auditoria como "sistema".
    // e dá as baixas automáticas que chegaram no prazo.
    if (salvo) aplicar(auditar(salvo, rotinas(gerarRecorrencias(salvo, HOJE)), { porId: "sistema", em: agoraTexto() }));
    else if (!texto) gravar(atualRef.current);
    try { const a = localStorage.getItem("autogestao:ator:v1"); if (a) setAtores(JSON.parse(a)); } catch { /* sem ator salvo */ }
    setPronto(true);
  }, [aplicar, gravar, lerEndereco]);
  useEffect(() => {
    const voltar = () => lerEndereco(true); // botões voltar e avançar do navegador
    window.addEventListener("popstate", voltar);
    return () => window.removeEventListener("popstate", voltar);
  }, [lerEndereco]);
  // Sinal de que os dados salvos já carregaram e a tela já foi refeita com eles (usado pelos testes e2e).
  useEffect(() => { if (pronto) document.documentElement.dataset.pronto = "1"; }, [pronto]);
  // Outra aba do mesmo navegador gravou: esta passa a mostrar o mesmo.
  useEffect(() => {
    const f = (e: StorageEvent) => { if (e.key === CHAVE_SALVO) sincronizar(); };
    window.addEventListener("storage", f);
    return () => window.removeEventListener("storage", f);
  }, [sincronizar]);
  useEffect(() => {
    if (!pronto) return;
    try { localStorage.setItem("autogestao:ator:v1", JSON.stringify(atores)); } catch { /* segue sem salvar */ }
  }, [atores, pronto]);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const caminho = usePathname();
  // Sair de uma tela e voltar começa do zero: a ficha aberta e o rascunho de matrícula não "grudam" na navegação.
  const telaAtual = caminho.split("/")[2] ?? "";
  const [telaAnterior, setTelaAnterior] = useState(telaAtual);
  if (telaAnterior !== telaAtual) {
    setTelaAnterior(telaAtual);
    if (telaAtual !== "alunos" && fichaAlunoId) setFichaAlunoId(null);
    if (telaAtual !== "matricula" && rascunho) setRascunho(null);
    // A ação pedida vale só na tela de destino: saiu dela, não reabre depois.
    if (intencao && destinoIntencao !== telaAtual) setIntencao(null);
  }
  const porId = usuarioDoPerfil(caminho.split("/")[1] ?? "", state, atores);
  // Quem está logado é, por padrão, quem negocia, conclui e recebe a venda (dá para trocar no passo de responsáveis).
  const definirRascunho = (r: Rascunho | null) => {
    const eu = state.funcionarios.find((f) => f.id === porId && f.ativo && f.cargo !== "instrutor");
    setRascunho(r && eu ? { ...r, operadorId: eu.id, caixaId: eu.id, ...(r.orcamentoId ? {} : { negociadorId: eu.id }) } : r);
  };
  const [recado, setRecado] = useState<{ t: string; ok: boolean; n: number } | null>(null);
  const avisar = useCallback((t: string, ok = true) => setRecado((r) => ({ t, ok, n: (r?.n ?? 0) + 1 })), []);
  const fecharRecado = useCallback(() => setRecado(null), []);
  const [ultimaAcao, setUltimaAcao] = useState<Ctx["ultimaAcao"]>({ n: 0, erro: "", origem: null });
  // Caminho único de gravação: aplica a operação sobre os dados mais novos, registra na auditoria e já salva.
  const run = useCallback((fn: (s: State) => Resultado) => {
    const lida = sincronizar();
    const comBaixas = rotinas(lida);
    const base = comBaixas === lida ? lida : auditar(lida, comBaixas, { porId: "sistema", em: agoraTexto() });
    const r = fn(base);
    if (r.ok) aplicar(auditar(base, r.state, { porId, em: agoraTexto() }));
    const origem = typeof document === "undefined" ? null : document.activeElement;
    setUltimaAcao((u) => ({ n: u.n + 1, erro: r.ok ? "" : r.erro, origem }));
    return r;
  }, [porId, sincronizar, aplicar]);
  const recomecar = (s: State) => { ilegivelRef.current = ""; aplicar(s); };
  return <StoreCtx.Provider value={{ state, run, avisar, ultimaAcao, pronto, falhaDados, textoIlegivel: () => ilegivelRef.current, navegacao, irCom, atores, setAtor: (perfil, id) => setAtores((a) => ({ ...a, [perfil]: id })), reset: () => recomecar(BASE), carregarDemo: () => { void Promise.all([import("@/domain/seed"), import("@/domain/seed-cenarios")]).then(([m, c]) => recomecar(c.comCenariosDePacotes(comPadroes(m.seed), HOJE))).catch(() => undefined); },
    exportar: () => JSON.stringify({ app: "autogestao", versao: 1, salvoEm: new Date().toISOString(), dados: state }, null, 1),
    importar: (json: string) => {
      try {
        const o = JSON.parse(json);
        const d = o?.app === "autogestao" ? o.dados : o;
        if (!estadoValido(d)) return "Arquivo inválido: não parece um backup do AutoGestão.";
        recomecar(registrarAuditoria(comPadroes(d), { area: "dados", acao: "Backup restaurado", refId: "backup", resumo: `Arquivo salvo em ${typeof o?.salvoEm === "string" ? o.salvoEm.slice(0, 16).replace("T", " ") : "data desconhecida"}` }, { porId, em: agoraTexto() }));
        return null;
      } catch { return "Não consegui ler o arquivo (JSON inválido)."; }
    }, rascunho, setRascunho: definirRascunho, fichaAlunoId, setFichaAlunoId, intencao, setIntencao }}>{children}{recado && <Balao key={recado.n} texto={recado.t} ok={recado.ok} onFechar={fecharRecado} />}</StoreCtx.Provider>;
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
  const { irCom } = useStore();
  const router = useRouter();
  const perfil = usePathname().split("/")[1];
  return (slug: string, intencao?: string) => { irCom(intencao ?? null, slug); router.push(`/${perfil}/${slug}${intencao ? `?ir=${encodeURIComponent(intencao)}` : ""}`); };
}

/** Abre a ficha completa de um aluno, de qualquer tela. */
export function useAbrirFicha() {
  const { setFichaAlunoId, irCom } = useStore();
  const router = useRouter();
  const perfil = usePathname().split("/")[1];
  /** `aba` (opcional) abre a ficha já numa seção, ex.: "lancamentos" (Financeiro). */
  return (alunoId: string, aba?: string) => { irCom(aba ? `ficha:${aba}` : null, "alunos"); setFichaAlunoId(alunoId); router.push(`/${perfil}/alunos?aluno=${encodeURIComponent(alunoId)}${aba ? `&ir=${encodeURIComponent(`ficha:${aba}`)}` : ""}`); };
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

/**
 * Resultado de uma ação, em balão flutuante. Fechado (no X ou pelo tempo), volta a aparecer se a mesma ação for tentada de novo
 * com o mesmo resultado: o mesmo erro, ou o mesmo sucesso disparado deste mesmo bloco da tela.
 */
export function Aviso({ msg, ok }: { msg: string; ok?: boolean }) {
  const { ultimaAcao } = useStore();
  const ancora = useRef<HTMLSpanElement>(null);
  const chave = `${ok ? 1 : 0}|${msg}`;
  const [visto, setVisto] = useState({ chave, fechado: false });
  if (visto.chave !== chave) setVisto({ chave, fechado: false });
  const fechar = useCallback(() => setVisto((v) => ({ ...v, fechado: true })), []);
  const acaoVista = useRef(ultimaAcao.n);
  useEffect(() => {
    if (acaoVista.current === ultimaAcao.n) return;
    acaoVista.current = ultimaAcao.n;
    const mesmoErro = !ok && ultimaAcao.erro === msg;
    const mesmoSucesso = !!ok && !ultimaAcao.erro && !!ultimaAcao.origem && !!ancora.current?.parentElement?.contains(ultimaAcao.origem);
    if (mesmoErro || mesmoSucesso) setVisto((v) => ({ ...v, fechado: false }));
  }, [ultimaAcao, msg, ok]);
  return (<><span ref={ancora} hidden />{msg && !visto.fechado && <Balao key={chave} texto={msg} ok={ok} onFechar={fechar} />}</>);
}

export const inputCls = "w-full min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500";
export const btnCls = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-orange-700 px-4 py-2 text-sm font-semibold text-white transition-[background-color,transform] hover:bg-orange-800 active:scale-[.98] disabled:bg-slate-200 disabled:text-slate-500 disabled:hover:bg-slate-200 disabled:active:scale-100";
export const btn2Cls = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-[background-color,border-color,color,transform] hover:border-orange-400 hover:bg-orange-50 hover:text-orange-800 active:scale-[.98] disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:hover:border-slate-200 disabled:active:scale-100";
