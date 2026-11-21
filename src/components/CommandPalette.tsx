"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { filtrarPorBusca, MIN_BUSCA, parseBusca } from "@/lib/busca";
import { acoesDoPerfil, iconeDe } from "@/lib/menu";
import type { Perfil } from "@/lib/profiles";
import { norm } from "@/lib/busca";
import { useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { Icone } from "./Icone";

interface Item { id: string; grupo: string; titulo: string; detalhe?: string; icone: string; executar: () => void }

/** Pesquisa global: abre a ficha de um aluno, vai a uma tela ou dispara uma ação rápida. Atalho: Ctrl+K. */
export function CommandPalette({ perfil, aberto, onFechar }: { perfil: Perfil; aberto: boolean; onFechar: () => void }) {
  const { state } = useStore();
  const router = useRouter();
  const irPara = useIrPara();
  const abrirFicha = useAbrirFicha();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  if (!aberto) return null;

  const equipe = perfil.id === "gestor" || perfil.id === "gerente" || perfil.id === "atendente";
  const fechar = () => { setQ(""); setIdx(0); onFechar(); };
  const p = parseBusca(q);
  const termo = norm(q);

  const itens: Item[] = [];
  if (equipe && p.modo !== "curto") {
    const r = filtrarPorBusca(state.alunos, q, (a) => [a.nome, a.nomeSocial, a.cpf, a.codigo, a.telefone]).resultados.slice(0, 6);
    for (const a of r) itens.push({ id: `a-${a.id}`, grupo: "Alunos", titulo: a.nome, detalhe: `${a.codigo} · ${a.unidade.replace("Unidade ", "")}`, icone: "graduation-cap", executar: () => { abrirFicha(a.id); fechar(); } });
  }
  if (equipe) {
    for (const a of acoesDoPerfil(perfil.id)) {
      if (!termo || norm(a.label).includes(termo)) itens.push({ id: `x-${a.id}`, grupo: "Ações rápidas", titulo: a.label, icone: a.icone, executar: () => { irPara(a.slug, a.intencao); fechar(); } });
    }
  }
  for (const n of perfil.nav) {
    if (!termo || norm(n.label).includes(termo)) itens.push({ id: `n-${n.slug}`, grupo: "Ir para", titulo: n.label, icone: iconeDe(n.slug), executar: () => { router.push(`/${perfil.id}/${n.slug}`); fechar(); } });
  }
  const lista = itens.slice(0, 14);
  const atual = Math.min(idx, Math.max(0, lista.length - 1));

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") fechar();
    else if (e.key === "ArrowDown") { e.preventDefault(); setIdx(Math.min(lista.length - 1, atual + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx(Math.max(0, atual - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); lista[atual]?.executar(); }
  };

  let ultimoGrupo = "";
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-slate-900/40 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar(); }} role="dialog" aria-modal aria-label="Pesquisa global">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="h-5 w-5 text-slate-400" aria-hidden />
          <input
            autoFocus type="search" value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }} onKeyDown={tecla} maxLength={60} autoComplete="off"
            placeholder={equipe ? "Pesquisar aluno (nome, CPF ou ID), tela ou ação…" : "Ir para…"} aria-label="Pesquisar"
            className="h-14 w-full bg-transparent text-base outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-500 sm:block">Esc</kbd>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {equipe && p.modo === "curto" && q.trim() !== "" && <p className="px-3 py-2 text-xs text-slate-500">Digite pelo menos {MIN_BUSCA} letras para pesquisar alunos.</p>}
          {lista.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-500">Nada encontrado.</p>}
          {lista.map((it, i) => {
            const cab = it.grupo !== ultimoGrupo; ultimoGrupo = it.grupo;
            return (
              <div key={it.id}>
                {cab && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{it.grupo}</p>}
                <button type="button" onMouseEnter={() => setIdx(i)} onClick={it.executar} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${i === atual ? "bg-orange-50 text-orange-900" : "text-slate-700 hover:bg-slate-50"}`}>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${i === atual ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-500"}`}><Icone nome={it.icone} className="h-4 w-4" /></span>
                  <span className="flex-1 truncate font-medium">{it.titulo}</span>
                  {it.detalhe && <span className="font-mono text-xs text-slate-400">{it.detalhe}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">↑↓ para escolher · Enter para abrir · digite <strong>*</strong> para ver todos os alunos</p>
      </div>
    </div>
  );
}
