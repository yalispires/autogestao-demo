"use client";
import { Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { acoesDoPerfil } from "@/lib/menu";
import type { Perfil } from "@/lib/profiles";
import { useIrPara } from "@/components/fase2/store";
import { Icone } from "./Icone";

/** Botões flutuantes: pesquisa global e ações rápidas (abre um menu com as tarefas mais comuns). */
export function AcoesRapidas({ perfil, onPesquisar }: { perfil: Perfil; onPesquisar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const irPara = useIrPara();
  const acoes = acoesDoPerfil(perfil.id);
  if (acoes.length === 0) return null;

  return (
    <>
      {aberto && <button type="button" aria-label="Fechar ações rápidas" className="fixed inset-0 z-40 cursor-default bg-slate-900/20 backdrop-blur-[1px]" onClick={() => setAberto(false)} />}
      <div className="fixed bottom-5 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
        {aberto && (
          <ul className="flex flex-col items-end gap-2" aria-label="Ações rápidas">
            {[...acoes].reverse().map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => { setAberto(false); irPara(a.slug, a.intencao); }} className="flex items-center gap-3 rounded-full border border-slate-200 bg-white py-2 pl-4 pr-2 text-sm font-medium text-slate-700 shadow-lg transition hover:bg-slate-50">
                  {a.label}
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-50 text-orange-700"><Icone nome={a.icone} className="h-4 w-4" /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => { setAberto(false); onPesquisar(); }} aria-label="Pesquisar (Ctrl+K)" title="Pesquisar (Ctrl+K)" className="flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-slate-50">
            <Search className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label={aberto ? "Fechar ações rápidas" : "Ações rápidas"} title="Ações rápidas" className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-600 text-white shadow-xl shadow-orange-600/30 transition hover:bg-orange-700">
            {aberto ? <X className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
          </button>
        </div>
      </div>
    </>
  );
}
