"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Icone } from "@/components/Icone";
import { useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { NOME_ETAPA, NOME_STATUS, NOME_VALIDADE, type EtapaOp, type Oportunidade, type Validade } from "@/domain/propostas";
import type { State, StatusOrc } from "@/domain/types";
import { registrarAuditoria } from "@/domain/auditoria";
import type { Relatorio } from "@/domain/relatorios";
import { agoraTexto, HOJE } from "@/domain/relogio";
import { baixarCsv, csvDoRelatorio } from "@/lib/csv";
import { abrirImpressao } from "@/lib/impressao";
import { htmlRelatorioFinanceiro } from "@/lib/relatorioFinanceiro";

export const rotulo = "mb-1 block text-xs font-semibold text-slate-600";
export const linkCls = "rounded font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600";
export const dm = (d?: string) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
export const dmCurto = (d?: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "—");
export const pct = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);
export const nomeCurto = (s: State, id?: string) => { const f = s.funcionarios.find((x) => x.id === id); return f ? `${f.nome.split(" ")[0]}${f.ativo ? "" : " (inativa)"}` : "—"; };
export const unCurta = (u: string) => u.replace("Unidade ", "");

/** Um recorte aberto a partir de um número: a lista mostra exatamente os registros contados. */
export interface Recorte { titulo: string; leadIds?: string[]; orcIds?: string[] }

const TOM_STATUS: Record<StatusOrc, string> = {
  rascunho: "bg-slate-100 text-slate-700", enviado: "bg-amber-100 text-amber-900", negociacao: "bg-sky-100 text-sky-900", aprovado: "bg-emerald-100 text-emerald-900",
  convertido: "bg-[#065f46] text-[#fff]", recusado: "bg-red-50 text-red-700", cancelado: "bg-slate-100 text-slate-500", indefinido: "bg-violet-100 text-violet-900",
};
const TOM_ETAPA: Record<EtapaOp, string> = {
  novo: TOM_STATUS.rascunho, em_atendimento: TOM_STATUS.rascunho, aguardando_proposta: TOM_STATUS.indefinido, aguardando_resposta: TOM_STATUS.enviado, negociacao: TOM_STATUS.negociacao,
  aprovada: TOM_STATUS.aprovado, ganha: TOM_STATUS.convertido, perdida: TOM_STATUS.recusado, sem_resposta: TOM_STATUS.cancelado, arquivada: TOM_STATUS.cancelado,
};
const pilula = "inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold";
export const SeloStatus = ({ s }: { s: StatusOrc }) => <span className={`${pilula} ${TOM_STATUS[s]}`}>{NOME_STATUS[s]}</span>;
export const SeloEtapa = ({ e }: { e: EtapaOp }) => <span className={`${pilula} ${TOM_ETAPA[e]}`}>{NOME_ETAPA[e]}</span>;
export const TextoValidade = ({ v, data }: { v: Validade; data?: string }) => (
  <span className={v === "vencida" ? "font-semibold text-red-700" : v === "proxima" ? "font-semibold text-amber-700" : "text-slate-600"}>{data ? dmCurto(data) : "—"}{v === "vencida" || v === "proxima" ? <span className="block text-[11px]">{NOME_VALIDADE[v]}</span> : null}</span>
);
/** Próximo retorno com o atraso escrito (a cor nunca vem sozinha). */
export function Retorno({ o }: { o: Oportunidade }) {
  if (!o.proximoContato) return <span className="text-slate-500">{o.semProximaAcao ? "Sem data" : "—"}</span>;
  return <span className={o.atrasada ? "font-semibold text-red-700" : o.paraHoje ? "font-semibold text-amber-700" : "text-slate-700"}>{o.paraHoje ? "Hoje" : dmCurto(o.proximoContato)}{o.atrasada && <span className="block text-[11px]">Atrasado</span>}</span>;
}

/** Painel lateral amplo (ficha da oportunidade): Esc fecha e o foco entra nele. */
export function Gaveta({ titulo, onFechar, travada, children }: { titulo: string; onFechar: () => void; /** há formulário aberto: clicar fora não fecha */ travada?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fechar = useRef(onFechar);
  useEffect(() => { fechar.current = onFechar; });
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") return fechar.current();
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary")].filter((x) => x.offsetParent !== null);
      const primeiro = f[0], ultimo = f[f.length - 1], atual = document.activeElement;
      if (e.shiftKey && (atual === primeiro || atual === ref.current)) { e.preventDefault(); ultimo?.focus(); }
      else if (!e.shiftKey && atual === ultimo) { e.preventDefault(); primeiro?.focus(); }
    };
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("keydown", tecla); document.body.style.overflow = rolagem; antes?.focus?.(); };
  }, []);
  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-slate-900/50" onMouseDown={(e) => { if (e.target === e.currentTarget && !travada) onFechar(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className="flex h-full w-full max-w-3xl flex-col overflow-hidden bg-[#fff] shadow-2xl outline-none">
        <div className="flex items-center justify-between gap-3 bg-apoio-800 px-4 py-3 text-white sm:px-6">
          <p className="truncate text-sm font-semibold">{titulo}</p>
          <button type="button" onClick={onFechar} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-white/30 hover:bg-white/10"><Icone nome="x" className="h-3.5 w-3.5" /> Fechar</button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-24 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/** Exporta exatamente as linhas filtradas (CSV que abre no Excel, ou impressão/PDF). Só com permissão; fica na auditoria. */
export function Exportar({ relatorio }: { relatorio: () => Omit<Relatorio, "id" | "descricao" | "resumo"> & { resumo?: Relatorio["resumo"] } }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  if (!u.pode("exportar_relatorios")) return null;
  const exportar = (formato: "CSV" | "PDF") => {
    const r: Relatorio = { id: "propostas", descricao: "", resumo: [], ...relatorio() };
    if (formato === "CSV") baixarCsv(`propostas-${HOJE}.csv`, csvDoRelatorio(r));
    else abrirImpressao(htmlRelatorioFinanceiro(r, { empresa: state.cadastro.empresa, geradoPor: state.funcionarios.find((f) => f.id === u.id)?.nome ?? "—", geradoEm: dm(agoraTexto()) }));
    run((s) => ({ ok: true, state: registrarAuditoria(s, { area: "dados", acao: `Relatório exportado (${formato})`, refId: "propostas", resumo: `${r.titulo} · ${r.periodoTexto} · ${r.filtrosTexto} · ${r.linhas.length} linha(s)` }, { porId: u.id, em: agoraTexto() }) }));
  };
  const cls = "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-orange-400 focus-visible:outline-2 focus-visible:outline-orange-600";
  return <span className="flex gap-2"><button type="button" className={cls} onClick={() => exportar("CSV")}>Exportar Excel (CSV)</button><button type="button" className={cls} onClick={() => exportar("PDF")}>PDF</button></span>;
}
