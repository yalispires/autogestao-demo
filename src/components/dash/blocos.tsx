"use client";
import { useState, type ReactNode } from "react";
import { Icone } from "@/components/Icone";
import type { ResultadoIndicador } from "@/domain/painel";
import { useIrPara } from "@/components/fase2/store";
import { acoesDoPerfil } from "@/lib/menu";
import type { PerfilId } from "@/lib/profiles";

// Blocos compartilhados pelos três painéis iniciais (gestor, gerente, atendente). Mesmo desenho, conteúdos diferentes.

export const dm = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
export const pctTxt = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);

/** Área do painel: título, ação discreta à direita e conteúdo. */
export function Secao({ id, titulo, acao, children, className = "" }: { id: string; titulo: string; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`min-w-0 ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-base font-semibold tracking-tight text-slate-900 text-balance">{titulo}</h2>
        {acao && <div className="text-xs text-slate-500">{acao}</div>}
      </div>
      {children}
    </section>
  );
}

/** Superfície simples (uma só, sem cartão dentro de cartão). */
export const Superficie = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 ${className}`}>{children}</div>
);

/** Faixa de números: uma moldura só, com os valores separados por linhas finas (em vez de seis cartões iguais). */
export function FaixaMetricas({ children, colunas = "sm:grid-cols-3" }: { children: ReactNode; colunas?: string }) {
  return <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)] [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1 ${colunas}`}>{children}</div>;
}

type Avaliacao = "bom" | "ruim" | "neutro";
const COR_AVAL: Record<Avaliacao, string> = { bom: "text-emerald-700", ruim: "text-red-700", neutro: "text-slate-500" };

/**
 * Um número do painel: nome, valor, comparação com o período anterior e uma linha de contexto.
 * Com `onAbrir` vira botão (abre a lista de onde o número vem); sem ele, é só leitura.
 */
export function Metrica({ rotulo, valor, semDado, comparacao, nota, dica, onAbrir, rotuloAbrir, tom }: {
  rotulo: string; valor: string; semDado?: string; comparacao?: { texto: string; avaliacao: Avaliacao; tendencia?: "subiu" | "caiu" | "igual" | null };
  nota?: string; dica?: string; onAbrir?: () => void; rotuloAbrir?: string; tom?: "alerta" | "ok";
}) {
  const corValor = tom === "alerta" ? "text-red-700" : "text-slate-900";
  const conteudo = (
    <>
      <span className="flex items-center gap-1.5 text-[13px] font-medium text-slate-600" title={dica}>{rotulo}{dica && <Icone nome="info" className="h-3.5 w-3.5 text-slate-400" />}</span>
      {semDado ? <span className="mt-1 block text-sm font-medium text-slate-500 text-pretty">{semDado}</span> : <span className={`mt-0.5 block text-[1.65rem] font-semibold leading-tight tabular-nums ${corValor}`}>{valor}</span>}
      {comparacao && !semDado && (
        <span className={`mt-0.5 block text-xs font-medium ${COR_AVAL[comparacao.avaliacao]}`}>
          {comparacao.tendencia === "subiu" && <span aria-hidden>↑ </span>}{comparacao.tendencia === "caiu" && <span aria-hidden>↓ </span>}{comparacao.texto}
        </span>
      )}
      {nota && <span className="mt-0.5 block text-xs text-slate-500 text-pretty">{nota}</span>}
    </>
  );
  const base = "min-w-0 bg-white px-4 py-3.5 text-left";
  return onAbrir
    ? <button type="button" onClick={onAbrir} aria-label={`${rotulo}: ${semDado ?? valor}${comparacao && !semDado ? `, ${comparacao.texto}` : ""}. ${rotuloAbrir ?? "Ver detalhes"}.${dica ? ` Como é calculado: ${dica}` : ""}`} className={`${base} transition-colors hover:bg-orange-50/60 focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-600`}>{conteudo}</button>
    : <div className={base}>{conteudo}{dica && <span className="sr-only">Como é calculado: {dica}</span>}</div>;
}

/** Métrica montada direto de um indicador do painel (com a regra de comparação que já existe). */
export function MetricaDeIndicador({ r, fmt, onAbrir }: { r: ResultadoIndicador; fmt: (r: ResultadoIndicador) => string; onAbrir?: () => void }) {
  return <Metrica rotulo={r.def.nome} valor={fmt(r)} semDado={r.valor.tipo === "ok" ? undefined : r.valor.motivo} comparacao={r.comparacao} nota={r.nota} dica={r.def.formula} onAbrir={onAbrir} rotuloAbrir={`Ver ${r.registros.length} registro(s)`} tom={r.def.id === "receber_vencido" && r.valor.tipo === "ok" && r.valor.valor > 0 ? "alerta" : undefined} />;
}

/** Linha clicável de uma lista de trabalho. */
export function LinhaItem({ principal, secundario, direita, aux, onClick, rotulo }: { principal: ReactNode; secundario?: ReactNode; direita?: ReactNode; aux?: ReactNode; onClick?: () => void; rotulo: string }) {
  const corpo = (
    <>
      {aux && <span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-slate-700">{aux}</span>}
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{principal}</span>{secundario && <span className="block truncate text-xs text-slate-500">{secundario}</span>}</span>
      {direita && <span className="shrink-0 text-right text-sm">{direita}</span>}
    </>
  );
  return (
    <li>
      {onClick
        ? <button type="button" onClick={onClick} aria-label={rotulo} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-600">{corpo}</button>
        : <div className="flex w-full items-center gap-3 px-2 py-2">{corpo}</div>}
    </li>
  );
}

export const Lista = ({ children }: { children: ReactNode }) => <ul className="-mx-2 divide-y divide-slate-100">{children}</ul>;

/** Estado vazio curto e útil (nada de áreas grandes em branco). */
export function Vazio({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  return <p className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-sm text-slate-500">{children}{acao}</p>;
}

/** Lista que mostra só os primeiros itens e abre o resto sob demanda, sem cansar a tela. */
export function ListaCurta<T>({ itens, inicial = 4, passo = 6, vazio, render }: { itens: T[]; inicial?: number; passo?: number; vazio: ReactNode; render: (x: T, i: number) => ReactNode }) {
  const [n, setN] = useState(inicial);
  if (itens.length === 0) return <Vazio>{vazio}</Vazio>;
  const ver = itens.slice(0, n);
  return (
    <>
      <Lista>{ver.map(render)}</Lista>
      {itens.length > inicial && (
        <div className="mt-1 flex items-center justify-center gap-4 text-xs">
          {itens.length > n && <button type="button" className="rounded px-2 py-1 text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => setN(n + passo)}>Ver mais {Math.min(passo, itens.length - n)}{itens.length - n > passo ? ` (faltam ${itens.length - n})` : ""}</button>}
          {n > inicial && <button type="button" className="rounded px-2 py-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => setN(inicial)}>Mostrar menos</button>}
        </div>
      )}
    </>
  );
}

const TOM_ALERTA = { alta: "bg-red-50 text-red-800 ring-red-200", media: "bg-amber-50 text-amber-900 ring-amber-200", info: "bg-sky-50 text-sky-900 ring-sky-200" } as const;
const SELO = { alta: "urgente", media: "atenção", info: "informação" } as const;
/** Alerta com origem, explicação e a ação recomendada. A cor nunca vem sozinha: o texto também diz a gravidade. */
export function Alerta({ tom, titulo, detalhe, acao, onAcao }: { tom: keyof typeof TOM_ALERTA; titulo: string; detalhe?: string; acao?: string; onAcao?: () => void }) {
  return (
    <li className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl px-3 py-2 ring-1 ring-inset ${TOM_ALERTA[tom]}`}>
      <span className="min-w-0"><span className="block text-sm font-medium"><span className="mr-2 text-[11px] font-semibold">{SELO[tom]}</span>{titulo}</span>{detalhe && <span className="block text-xs opacity-80 text-pretty">{detalhe}</span>}</span>
      {acao && onAcao && <button type="button" onClick={onAcao} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold underline underline-offset-4 hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-orange-600">{acao}</button>}
    </li>
  );
}

/** Barra de progresso com valores para leitor de tela. */
export function Barra({ pct, rotulo, tom = "marca" }: { pct: number; rotulo: string; tom?: "marca" | "ok" | "atencao" }) {
  const cor = tom === "ok" ? "bg-emerald-500" : tom === "atencao" ? "bg-amber-500" : "bg-orange-600";
  return (
    <div role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${cor} transition-[width] duration-500 motion-reduce:transition-none`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** Ações rápidas existentes (as mesmas do botão flutuante e da busca global), em versão compacta. */
export function AcoesRapidas({ perfil, grande = false }: { perfil: PerfilId; grande?: boolean }) {
  const irPara = useIrPara();
  const acoes = acoesDoPerfil(perfil);
  return (
    <nav aria-label="Ações rápidas" className={`flex flex-wrap ${grande ? "gap-2.5" : "gap-2"}`}>
      {acoes.map((a) => (
        <button key={a.id} type="button" onClick={() => irPara(a.slug, a.intencao)}
          className={`inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white font-medium text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-orange-300 hover:bg-orange-50/60 hover:text-orange-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${grande ? "px-3.5 py-2.5 text-sm" : "min-h-10 px-3 py-1.5 text-[13px] sm:min-h-0"}`}>
          <Icone nome={a.icone} className={`shrink-0 text-orange-600 ${grande ? "h-[18px] w-[18px]" : "h-4 w-4"}`} />{a.label}
        </button>
      ))}
    </nav>
  );
}

/** Cabeçalho do painel: título, saudação, contexto e (opcional) filtros. */
export function CabecalhoPainel({ titulo, saudacao, contexto, children }: { titulo: string; saudacao: string; contexto: string; children?: ReactNode }) {
  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">{titulo}</h1>
          <p className="text-sm text-slate-500 first-letter:uppercase">{saudacao} · {contexto}</p>
        </div>
      </div>
      {children}
    </header>
  );
}

/** Esqueleto enquanto os dados salvos carregam (evita o painel "piscar" vazio). */
export function EsqueletoPainel() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Carregando painel">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200/70 motion-reduce:animate-none" />
      <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70 motion-reduce:animate-none" />
      <div className="grid gap-4 lg:grid-cols-3"><div className="h-64 animate-pulse rounded-2xl bg-slate-200/70 motion-reduce:animate-none lg:col-span-2" /><div className="h-64 animate-pulse rounded-2xl bg-slate-200/70 motion-reduce:animate-none" /></div>
    </div>
  );
}
