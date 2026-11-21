"use client";
import { X } from "lucide-react";
import { btnCls } from "@/components/fase2/store";

export interface AlternativaItem { chave: string; rotulo: string; nota?: string; onClick: () => void }
export interface GrupoAlternativas { titulo: string; vazio: string; itens: AlternativaItem[] }

/** Janela por cima com TODOS os impedimentos e as saídas de um clique (outro instrutor, outro horário, outro carro). */
export function ImpedimentosModal({ titulo, subtitulo, lista, grupos, onFechar }: { titulo: string; subtitulo?: string; lista: string[]; grupos: GrupoAlternativas[]; onFechar: () => void }) {
  return (
    <div className="fixed inset-0 z-[66] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[6vh] backdrop-blur-[2px]" role="dialog" aria-modal aria-label={titulo} onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div><p className="text-base font-semibold text-slate-900">{titulo}</p><p className="text-xs text-slate-500">{subtitulo ?? `${lista.length} impedimento(s) encontrado(s) na agenda`}</p></div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"><X className="h-5 w-5" /></button>
        </div>
        <div className="max-h-[72vh] space-y-4 overflow-y-auto p-5">
          <ul className="space-y-2">{lista.map((m, i) => <li key={i} className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800"><X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{m}</span></li>)}</ul>
          {grupos.length > 0 && <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Resolver com um clique</p>}
          {grupos.map((g) => (
            <div key={g.titulo} className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-medium text-slate-800">{g.titulo}</p>
              {g.itens.length === 0 ? <p className="mt-1 text-xs text-slate-500">{g.vazio}</p> : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {g.itens.map((x) => <button key={x.chave} type="button" onClick={x.onClick} className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-sm font-medium text-emerald-800 hover:bg-emerald-100">{x.rotulo}{x.nota && <span className="ml-1 text-[11px] font-normal text-emerald-700/80">· {x.nota}</span>}</button>)}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3"><button type="button" className={btnCls} autoFocus onClick={onFechar}>Entendi</button></div>
      </div>
    </div>
  );
}
