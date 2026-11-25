"use client";
import { useStore } from "@/components/fase2/store";
import { nomeMetrica, progressoPessoal, textoDoPremio, METRICAS_META, type ProgressoPessoal } from "@/domain/metas";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (mes: string) => `${MESES[+mes.slice(5, 7) - 1]} de ${mes.slice(0, 4)}`;
export const valorMeta = (p: ProgressoPessoal, v: number) => (METRICAS_META.find((m) => m.id === p.meta.metrica)!.dinheiro ? brl(v) : String(v));
const unidadeDe = (p: ProgressoPessoal, falta: number) => (p.meta.metrica === "matriculas" ? (falta === 1 ? " matrícula" : " matrículas") : p.meta.metrica === "aulas_dadas" || p.meta.metrica === "aulas_vendidas" ? (falta === 1 ? " aula" : " aulas") : "");

/** Progresso nos níveis da meta: quanto já fez, quanto falta para o próximo nível e o prêmio de cada um. */
export function Niveis({ p }: { p: ProgressoPessoal }) {
  const topo = p.niveis.at(-1)!.alvo;
  const largura = Math.min(100, (p.atual / topo) * 100);
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-2xl font-semibold tabular-nums text-slate-900">{valorMeta(p, p.atual)}</span>
        <span className="text-sm text-slate-500">{nomeMetrica(p.meta.metrica).toLowerCase()}</span>
      </p>
      <p className="mt-0.5 text-sm font-medium text-pretty text-slate-800" role="status">
        {p.proximo
          ? <>Faltam <strong className="tabular-nums text-orange-700">{valorMeta(p, p.proximo.falta)}{unidadeDe(p, p.proximo.falta)}</strong> para {p.nivelAtual === 0 ? "bater o nível 1" : `avançar para o nível ${p.proximo.numero}`}.</>
          : <span className="text-emerald-700">Todos os níveis batidos. Parabéns!</span>}
      </p>
      <div className="relative mt-3 h-3 rounded-full bg-slate-100" role="progressbar" aria-label="Progresso da meta" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(largura)}>
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${p.proximo ? "bg-orange-600" : "bg-emerald-500"}`} style={{ width: `${largura}%` }} />
        {p.niveis.slice(0, -1).map((n) => <span key={n.numero} aria-hidden className="absolute -top-0.5 h-4 w-0.5 -translate-x-1/2 rounded bg-slate-400" style={{ left: `${(n.alvo / topo) * 100}%` }} />)}
      </div>
      <ol className={`mt-3 grid gap-2 text-xs ${p.niveis.length === 3 ? "grid-cols-3" : p.niveis.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
        {p.niveis.map((n) => (
          <li key={n.numero} className={`rounded-xl px-2.5 py-2 ring-1 ring-inset ${n.atingido ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : p.proximo?.numero === n.numero ? "bg-orange-50 text-orange-900 ring-orange-200" : "bg-white text-slate-600 ring-slate-200"}`}>
            <span className="block font-semibold">Nível {n.numero}{n.atingido ? " · batido" : ""}</span>
            <span className="block tabular-nums">{valorMeta(p, n.alvo)}</span>
            {textoDoPremio(n) ? <span className="block tabular-nums">prêmio {textoDoPremio(n)}</span> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A meta do mês de uma pessoa (a dela mesma, nos painéis da vendedora e do instrutor). */
export function MinhaMeta({ funcionarioId }: { funcionarioId: string }) {
  const { state } = useStore();
  const p = progressoPessoal(state, funcionarioId, HOJE.slice(0, 7));
  if (!p) return <p className="text-sm text-slate-500">Sua meta de {nomeDoMes(HOJE.slice(0, 7))} ainda não foi definida. Fale com a gerência.</p>;
  return (
    <div>
      <Niveis p={p} />
      {p.premioCents > 0 && <p className="mt-2 text-xs text-slate-500">Prêmio garantido até agora: {brl(p.premioCents)}. Vale o do nível mais alto atingido{p.niveis[p.nivelAtual - 1]?.premioPct ? "; sendo porcentagem, cresce junto com a base até o fim do mês" : ""}.</p>}
    </div>
  );
}
