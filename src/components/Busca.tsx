"use client";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { MIN_BUSCA, filtrarPorBusca, type ModoBusca } from "@/lib/busca";

const PAGINA = 50;

/** Pesquisa de lista: nada aparece até digitar 3+ caracteres, ou "*" para listar todos. Mostra 50 por vez. */
export function useBusca<T>(itens: T[], campos: (t: T) => (string | undefined)[], porPagina = PAGINA) {
  const [q, setQ] = useState("");
  const [limite, setLimite] = useState(porPagina);
  const { modo, resultados } = filtrarPorBusca(itens, q, campos);
  return {
    q, modo, total: itens.length, achados: resultados.length, resultados,
    visiveis: resultados.slice(0, limite), restam: Math.max(0, resultados.length - limite),
    setQ: (v: string) => { setQ(v); setLimite(porPagina); },
    mais: () => setLimite((l) => l + porPagina),
  };
}

export interface BuscaInfo { q: string; setQ: (v: string) => void; modo: ModoBusca; achados: number; total: number; restam: number; mais: () => void }

export function CampoBusca({ b, placeholder = "Pesquisar por nome, CPF ou ID", rotulo = "Pesquisar" }: { b: BuscaInfo; placeholder?: string; rotulo?: string }) {
  const msg = b.modo === "curto"
    ? `Digite pelo menos ${MIN_BUSCA} letras para pesquisar — ou * para listar todos (${b.total}).`
    : b.modo === "todos" ? `Lista completa: ${b.achados} resultado(s).`
    : b.achados === 0 ? `Nenhum resultado para “${b.q.trim()}”.` : `${b.achados} resultado(s).`;
  return (
    <div className="space-y-1">
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icone nome="search" className="h-4 w-4" /></span>
        <input
          type="search" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm shadow-sm" aria-label={rotulo} placeholder={`${placeholder} (mín. ${MIN_BUSCA} letras, * lista todos)`}
          maxLength={60} autoComplete="off" value={b.q} onChange={(e) => b.setQ(e.target.value)}
        />
      </div>
      <p className={`text-xs ${b.modo === "busca" && b.achados === 0 ? "text-red-700" : "text-slate-500"}`} role="status">{msg}</p>
    </div>
  );
}

export function MaisResultados({ b }: { b: BuscaInfo }) {
  if (b.restam <= 0) return null;
  return <button type="button" className="mt-2 w-full rounded-lg border border-slate-300 bg-white py-2 text-sm font-medium hover:bg-slate-50" onClick={b.mais}>Mostrar mais ({b.restam} restantes)</button>;
}
