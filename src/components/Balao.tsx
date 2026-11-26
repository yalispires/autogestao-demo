"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icone } from "@/components/Icone";

const TEMPO = { ok: 6000, erro: 10000 };

/** Todos os balões ficam empilhados no mesmo lugar, acima de gavetas e janelas. */
function caixaDosBaloes() {
  let el = document.getElementById("baloes");
  if (!el) {
    el = document.createElement("div");
    el.id = "baloes";
    el.className = "pointer-events-none fixed bottom-24 left-1/2 z-[90] flex w-max max-w-[92vw] -translate-x-1/2 flex-col items-center gap-2 print:hidden";
    document.body.appendChild(el);
  }
  return el;
}

/** Balão flutuante de resultado: verde quando deu certo, vermelho quando deu erro. Some sozinho; com o ponteiro em cima, espera. */
export function Balao({ texto, ok, onFechar }: { texto: string; ok?: boolean; onFechar: () => void }) {
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const [parado, setParado] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setAlvo(caixaDosBaloes()); }, []);
  useEffect(() => {
    if (parado) return;
    const t = setTimeout(onFechar, ok ? TEMPO.ok : TEMPO.erro);
    return () => clearTimeout(t);
  }, [ok, parado, onFechar]);
  if (!alvo) return null;
  return createPortal(
    <div role={ok ? "status" : "alert"} onMouseEnter={() => setParado(true)} onMouseLeave={() => setParado(false)} onFocus={() => setParado(true)} onBlur={() => setParado(false)}
      className={`pointer-events-auto flex max-w-[92vw] items-start gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-xl sm:max-w-lg ${ok ? "bg-emerald-700 text-white" : "bg-red-700 text-white"}`}>
      <Icone nome={ok ? "check-circle" : "ban"} className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{texto}</span>
      <button type="button" aria-label="Fechar aviso" className="-m-1 shrink-0 rounded-lg p-1 hover:bg-white/20" onClick={onFechar}><Icone nome="x" className="h-4 w-4" /></button>
    </div>,
    alvo,
  );
}
