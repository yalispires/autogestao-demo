"use client";
// Janela sobre o painel: mostra a lista de um cartão sem sair da página. Fecha no X, no Esc ou tocando fora.
import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export function JanelaDoPainel({ titulo, sub, acao, onFechar, children }: { titulo: string; sub?: string; /** atalho para a tela completa, no rodapé */ acao?: { rotulo: string; onClick: () => void }; onFechar: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  useEffect(() => {
    // o <dialog> do navegador já prende o foco na janela e devolve ao botão quando fecha
    if (ref.current && !ref.current.open) ref.current.showModal();
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);
  const fechar = () => ref.current?.close();
  return (
    <dialog ref={ref} aria-labelledby={idTitulo} onClose={onFechar} onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl bg-white p-0 text-left shadow-2xl backdrop:bg-slate-900/40 backdrop:backdrop-blur-md">
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex items-start gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 id={idTitulo} className="text-lg font-bold text-orange-700">{titulo}</h2>
            {sub && <p className="text-xs text-slate-600">{sub}</p>}
          </div>
          <button type="button" aria-label="Fechar" onClick={fechar} className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-orange-600"><X className="h-5 w-5" aria-hidden /></button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">{children}</div>
        {acao && <footer className="flex justify-end border-t border-slate-200 px-4 py-3 sm:px-5"><button type="button" className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-orange-800 hover:border-orange-400 focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => { onFechar(); acao.onClick(); }}>{acao.rotulo}</button></footer>}
      </div>
    </dialog>
  );
}
