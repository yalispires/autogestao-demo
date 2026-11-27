"use client";
import { useState, type ReactNode } from "react";
import { Icone } from "@/components/Icone";
import type { ResultadoIndicador } from "@/domain/painel";

// Blocos compartilhados pelos três painéis iniciais (gestor, gerente, atendente). Mesmo desenho, conteúdos diferentes.

export const dm = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
export const pctTxt = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);

export type Cor = "laranja" | "azul" | "verde" | "ambar" | "violeta" | "ciano" | "vermelho" | "cinza";
export const tinta = (c: Cor) => `var(--serie-${c})`;

/** Cartão do painel: título, uma linha explicando o que se vê, ação discreta à direita. `solta` = só o título, sem moldura. */
export function Secao({ id, titulo, sub, acao, children, className = "", solta = false }: { id: string; titulo: string; sub?: string; acao?: ReactNode; children: ReactNode; className?: string; solta?: boolean }) {
  return (
    <section aria-labelledby={id} className={`flex min-w-0 flex-col ${solta ? "" : "rounded-xl border border-slate-200 bg-white p-4 sm:p-5"} ${className}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0"><h2 id={id} className="text-[1.125rem] font-semibold leading-snug text-apoio-800 text-balance">{titulo}</h2>{sub && <p className="text-xs text-slate-500 text-pretty">{sub}</p>}</div>
        {acao && <div className="text-xs text-slate-500">{acao}</div>}
      </div>
      {children}
    </section>
  );
}

/** Conteúdo de um cartão (a moldura é a da `Secao`: nada de cartão dentro de cartão). */
export const Superficie = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`min-w-0 flex-1 ${className}`}>{children}</div>;

/** Grade dos números do topo: um cartão por número. */
export function FaixaMetricas({ children, colunas = "sm:grid-cols-2 lg:grid-cols-3" }: { children: ReactNode; colunas?: string }) {
  return <div className={`grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 ${colunas}`}>{children}</div>;
}

const pctDoAnel = (v: number) => (v > 0 && v < 1 ? "<1%" : `${Math.round(v)}%`);

/** Anel de progresso: só aparece quando existe uma proporção de verdade (o texto embaixo do valor diz de quê). */
export function Anel({ pct, cor, tamanho = 76 }: { pct: number; cor: Cor; tamanho?: number }) {
  const r = 31, volta = 2 * Math.PI * r, cheio = (Math.max(0, Math.min(100, pct)) / 100) * volta;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: tamanho, height: tamanho }} aria-hidden>
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="8" className="stroke-slate-100" />
        {cheio > 0 && <circle cx="38" cy="38" r={r} fill="none" strokeWidth="8" strokeLinecap="round" stroke={tinta(cor)} strokeDasharray={`${cheio} ${volta}`} className="anim-surgir" />}
      </svg>
      <span className="absolute text-[13px] font-bold tabular-nums text-slate-900">{pctDoAnel(pct)}</span>
    </span>
  );
}

type Avaliacao = "bom" | "ruim" | "neutro";
const COR_AVAL: Record<Avaliacao, string> = { bom: "text-emerald-700", ruim: "text-red-700", neutro: "text-slate-500" };

/**
 * Um número do painel: nome, anel (ou ícone), valor, comparação com o período anterior e contexto.
 * Com `onAbrir` vira botão (abre a lista de onde o número vem); sem ele, é só leitura.
 */
export function Metrica({ rotulo, valor, semDado, comparacao, nota, dica, onAbrir, rotuloAbrir, tom, cor = "azul", icone = "bar-chart", anel, compacto }: {
  rotulo: string; valor: string; semDado?: string; comparacao?: { texto: string; avaliacao: Avaliacao; tendencia?: "subiu" | "caiu" | "igual" | null };
  nota?: string; dica?: string; onAbrir?: () => void; rotuloAbrir?: string; tom?: "alerta" | "ok"; cor?: Cor; icone?: string;
  /** pct null = ainda não há base para a proporção. */
  anel?: { pct: number | null; legenda: string };
  /** número complementar: menor, para não competir com os principais */ compacto?: boolean;
}) {
  const temProporcao = anel && anel.pct !== null && !semDado;
  // o laranja marca o que é comercial; as outras cores dizem a natureza do número
  const conteudo = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 pt-0.5 text-[13.5px] font-semibold leading-snug text-slate-600" title={dica}><span className="min-w-0 text-pretty">{rotulo}</span>{dica && <Icone nome="info" className="h-3.5 w-3.5 shrink-0 text-slate-400" />}</span>
        <span aria-hidden className={`grid shrink-0 place-items-center rounded-lg ${compacto ? "h-8 w-8" : "h-10 w-10"}`} style={{ color: tinta(tom === "alerta" ? "vermelho" : cor), background: `color-mix(in srgb, ${tinta(tom === "alerta" ? "vermelho" : cor)} 12%, white)` }}><Icone nome={tom === "alerta" ? "bell" : icone} className={compacto ? "h-4 w-4" : "h-5 w-5"} /></span>
      </span>
      {semDado ? <span className="mt-2 block text-sm font-medium text-slate-500 text-pretty">{semDado}</span> : <span className={`mt-1 block font-bold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere] ${compacto ? "text-[1.35rem]" : "text-[1.9rem]"} ${tom === "alerta" ? "text-red-700" : "text-slate-900"}`}>{valor}</span>}
      {comparacao && !semDado && (
        <span className={`mt-1 block text-xs font-semibold ${COR_AVAL[comparacao.avaliacao]}`}>
          {comparacao.tendencia === "subiu" && <span aria-hidden>↑ </span>}{comparacao.tendencia === "caiu" && <span aria-hidden>↓ </span>}{comparacao.texto}
        </span>
      )}
      {nota && <span className="mt-0.5 block text-xs text-slate-500 text-pretty">{nota}</span>}
      {temProporcao && (
        <span className="mt-2.5 block">
          <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="anim-surgir block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, anel.pct as number))}%`, background: tinta(tom === "alerta" ? "vermelho" : cor) }} /></span>
          {anel.legenda && <span className="mt-1 block text-xs text-slate-500 text-pretty">{pctDoAnel(anel.pct as number)} {anel.legenda}</span>}
        </span>
      )}
    </>
  );
  const base = `flex h-full min-w-0 flex-col rounded-xl border bg-white text-left ${compacto ? "p-3.5" : "p-4"} ${tom === "alerta" ? "border-red-200" : "border-slate-200"}`;
  return onAbrir
    ? <button type="button" onClick={onAbrir} aria-label={`${rotulo}: ${semDado ?? valor}${comparacao && !semDado ? `, ${comparacao.texto}` : ""}${anel && anel.pct !== null && !semDado ? `, ${Math.round(anel.pct)}% ${anel.legenda}` : ""}. ${rotuloAbrir ?? "Ver detalhes"}.${dica ? ` Como é calculado: ${dica}` : ""}`} className={`${base} transition-colors hover:border-orange-400 hover:bg-orange-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600`}>{conteudo}</button>
    : <div className={base}>{conteudo}{dica && <span className="sr-only">Como é calculado: {dica}</span>}</div>;
}

/** Métrica montada direto de um indicador do painel (com a regra de comparação que já existe). */
export function MetricaDeIndicador({ r, fmt, onAbrir, cor, icone, anel, compacto }: { r: ResultadoIndicador; fmt: (r: ResultadoIndicador) => string; onAbrir?: () => void; cor?: Cor; icone?: string; anel?: { pct: number | null; legenda: string }; compacto?: boolean }) {
  return <Metrica rotulo={r.def.nome} valor={fmt(r)} semDado={r.valor.tipo === "ok" ? undefined : r.valor.motivo} comparacao={r.comparacao} nota={r.nota} dica={r.def.formula} onAbrir={onAbrir} cor={cor} icone={icone} anel={anel} compacto={compacto} rotuloAbrir={`Ver ${r.registros.length} registro(s)`} tom={r.def.id === "receber_vencido" && r.valor.tipo === "ok" && r.valor.valor > 0 ? "alerta" : undefined} />;
}

/** Barras coloridas comparando itens: nome, valor em destaque e a barra proporcional. */
export function BarrasCor({ itens }: { itens: { id: string; rotulo: ReactNode; meio?: ReactNode; valor: ReactNode; pct: number; cor: Cor; sub?: ReactNode; onClick?: () => void; ariaLabel?: string }[] }) {
  return (
    <ul className="space-y-3">
      {itens.map((i) => {
        const corpo = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium text-slate-800">{i.rotulo}</span>{i.meio && <span className="ml-auto text-xs tabular-nums text-slate-500">{i.meio}</span>}<span className="shrink-0 font-bold tabular-nums text-slate-900">{i.valor}</span></span>
            <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${i.pct <= 0 ? 0 : Math.max(3, Math.min(100, i.pct))}%`, background: tinta(i.cor) }} /></span>
            {i.sub && <span className="mt-1 block text-xs text-slate-500">{i.sub}</span>}
          </>
        );
        return <li key={i.id}>{i.onClick ? <button type="button" onClick={i.onClick} aria-label={i.ariaLabel} className="block w-full rounded-md text-left hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-600">{corpo}</button> : corpo}</li>;
      })}
    </ul>
  );
}

/** Faixa final com os destaques em uma linha cada. */
export function Destaques({ itens }: { itens: { rotulo: string; valor: string; tom?: "ok" | "alerta" }[] }) {
  return (
    <dl className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 min-[560px]:grid-cols-2 xl:grid-cols-4">
      {itens.map((i) => <div key={i.rotulo} className="bg-white px-4 py-3"><dt className="text-xs font-semibold text-slate-500">{i.rotulo}</dt><dd className={`text-sm font-bold tabular-nums ${i.tom === "ok" ? "text-emerald-700" : i.tom === "alerta" ? "text-red-700" : "text-slate-900"}`}>{i.valor}</dd></div>)}
    </dl>
  );
}

/** Linha clicável de uma lista de trabalho. */
export function LinhaItem({ principal, secundario, direita, aux, onClick, rotulo, inteiro }: { principal: ReactNode; secundario?: ReactNode; direita?: ReactNode; aux?: ReactNode; onClick?: () => void; rotulo: string; /** mostra o texto todo, quebrando linha, em vez de cortar */ inteiro?: boolean }) {
  const corpo = (
    <>
      {aux && <span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-slate-700">{aux}</span>}
      <span className="min-w-0 flex-1"><span className={`block text-sm font-medium text-slate-900 ${inteiro ? "text-pretty" : "truncate"}`}>{principal}</span>{secundario && <span className={`block text-xs text-slate-500 ${inteiro ? "mt-0.5 text-pretty" : "truncate"}`}>{secundario}</span>}</span>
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

const TOM_ALERTA = { alta: { bolha: "bg-red-50 text-red-700", sinal: "▲" }, media: { bolha: "bg-amber-50 text-amber-700", sinal: "!" }, info: { bolha: "bg-sky-50 text-sky-900", sinal: "i" } } as const;
const SELO = { alta: "Urgente", media: "Atenção", info: "Informação" } as const;
/** Alerta com origem, explicação e a ação recomendada. A cor nunca vem sozinha: o texto também diz a gravidade. */
export function Alerta({ tom, titulo, detalhe, acao, onAcao }: { tom: keyof typeof TOM_ALERTA; titulo: string; detalhe?: string; acao?: string; onAcao?: () => void }) {
  return (
    <li className="flex items-start gap-3 border-b border-slate-100 py-3 first:pt-0 last:border-0 last:pb-0">
      <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${TOM_ALERTA[tom].bolha}`}>{TOM_ALERTA[tom].sinal}</span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900 text-pretty"><span className="sr-only">{SELO[tom]}: </span>{titulo}</span><span className="block text-xs text-slate-500 text-pretty">{SELO[tom]}{detalhe ? `. ${detalhe}` : ""}</span></span>
      {acao && onAcao && <button type="button" onClick={onAcao} className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600">{acao}</button>}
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

/** Cabeçalho do painel: faixa de boas-vindas em laranja (título e saudação) e, abaixo, os filtros. */
export function CabecalhoPainel({ titulo, saudacao, contexto, children }: { titulo: string; saudacao: string; contexto: string; children?: ReactNode }) {
  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 rounded-xl bg-orange-700 px-4 py-2.5 text-white sm:px-5">
        <h1 className="text-[1.5rem] font-bold leading-tight tracking-tight text-balance sm:text-[1.75rem]">{titulo}</h1>
        <p className="text-sm first-letter:uppercase"><strong className="font-bold">{saudacao}!</strong> {contexto}</p>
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
