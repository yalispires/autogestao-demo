"use client";
import { Info } from "lucide-react";
import { usePathname } from "next/navigation";
import { Icone } from "@/components/Icone";
import { iconeDe } from "@/lib/menu";
import { brl } from "@/lib/money";
import { isValidElement, type ReactNode } from "react";

/** Título de página: um título claro, uma linha de apoio e ações à direita. */
export function PageHeader({ titulo, subtitulo, acoes }: { titulo: string; subtitulo?: string; acoes?: ReactNode }) {
  const slug = usePathname().split("/")[2] ?? "";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700"><Icone nome={iconeDe(slug)} className="h-[22px] w-[22px]" /></span>
        <div className="min-w-0">
          <h1 className="text-[1.6rem] font-bold leading-tight tracking-tight text-apoio-800 sm:text-[1.85rem]">{titulo}</h1>
          {subtitulo && <p className="mt-0.5 max-w-2xl text-sm text-slate-600 text-pretty">{subtitulo}</p>}
        </div>
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}

/** Cartão de conteúdo: branco sobre o fundo neutro. Dentro dele, separe com espaço e linha, não com outro cartão. */
export function Card({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[1.125rem] font-semibold leading-snug text-apoio-800">{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[13px] font-semibold text-slate-600">{label}</p>
      <p className="mt-1.5 text-[1.65rem] font-bold leading-none tracking-tight text-slate-900 tabular-nums">{value}</p>
      {note && <p className="mt-1.5 text-xs text-slate-500">{note}</p>}
    </div>
  );
}

// situação sempre com o mesmo sentido: ok = verde, media = âmbar, alta = vermelho, info = azul (em andamento),
// baixa = cinza (neutro/inativo), marca = escolhido ou próximo passo
const tons = {
  alta: "bg-red-50 text-red-700 ring-red-200",
  media: "bg-amber-50 text-amber-800 ring-amber-200",
  baixa: "bg-slate-100 text-slate-600 ring-slate-200",
  ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  info: "bg-sky-50 text-sky-800 ring-sky-200",
  marca: "bg-orange-100 text-orange-800 ring-orange-200",
} as const;

export function Badge({ tom = "info", children }: { tom?: keyof typeof tons; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${tons[tom]}`}>{children}</span>;
}

/** Observação do protótipo: fica recolhida num selo discreto para não poluir a tela. */
export function Simulado({ children }: { children: ReactNode }) {
  return (
    <details className="group w-fit max-w-full rounded-full border border-amber-200 bg-amber-50/70 px-3 py-1 text-xs text-amber-900 open:w-full open:rounded-2xl open:py-2">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium">
        <Info className="h-3.5 w-3.5" aria-hidden /> Observação do protótipo
      </summary>
      <div className="mt-1.5 leading-relaxed">{children}</div>
    </details>
  );
}

// ---------- Escolhas: lista suspensa ----------
/** Texto puro de um rótulo (que pode ter ícone ou negrito), para usar dentro de uma lista suspensa. */
function textoDe(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textoDe).join("");
  if (isValidElement(n)) return textoDe((n.props as { children?: ReactNode }).children);
  return "";
}

/**
 * Escolha entre opções, como LISTA SUSPENSA (antes eram botões soltos na tela).
 * Sem valor escolhido (value = null), mostra "Selecione…". O nome continua "Chips" para não mexer em todas as telas.
 * Use `botoes` só onde botões forem mesmo melhores.
 */
export function Chips<T extends string>({ options, value, onChange, label, small, botoes }: {
  options: { id: T; label: ReactNode }[]; value: T | null; onChange: (v: T) => void; label?: string; small?: boolean; botoes?: boolean;
}) {
  if (botoes) {
    return (
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            type="button" key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 font-medium transition active:scale-[.97] ${small ? "py-1 text-xs" : "py-1.5 text-sm"} ${
              o.id === value ? "border-transparent bg-orange-700 text-white" : "border-slate-200 bg-white text-slate-700 shadow-sm hover:border-orange-300 hover:bg-orange-50/60 hover:text-orange-700"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }
  // Valor que não está entre as opções (ex.: um prazo digitado à mão) aparece como "Selecione…", nunca como a 1ª opção.
  const escolhido = value !== null && options.some((o) => o.id === value) ? value : null;
  return (
    <label className="inline-flex max-w-full flex-wrap items-center gap-2">
      {label && <span className="text-xs font-medium text-slate-500">{label}</span>}
      <select
        aria-label={label} value={escolhido ?? NENHUM}
        onChange={(e) => { if (e.target.value !== NENHUM) onChange(e.target.value as T); }}
        className={`min-w-[9rem] max-w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-800 shadow-sm transition hover:border-orange-300 focus-visible:outline-2 focus-visible:outline-orange-500 ${small ? "py-1.5 text-xs" : "py-2 text-sm"} ${escolhido === null ? "text-slate-500" : ""}`}
      >
        {escolhido === null && <option value={NENHUM}>Selecione…</option>}
        {options.map((o) => <option key={o.id} value={o.id}>{textoDe(o.label).replace(/\s+/g, " ").trim()}</option>)}
      </select>
    </label>
  );
}
const NENHUM = "__nenhum__";

export function Secao({ n, titulo, children }: { n?: number; titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-800">
        {n && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-700 text-[11px] font-bold text-white">{n}</span>}
        {titulo}
      </h3>
      {children}
    </div>
  );
}

export function Stepper({ nome, value, onChange }: { nome: string; value: number; onChange: (v: number) => void }) {
  const b = "flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-lg leading-none hover:bg-slate-50";
  return (
    <div className="mt-2 flex items-center gap-3">
      <button type="button" className={`${b} disabled:opacity-40`} aria-label={`Diminuir ${nome}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>−</button>
      <span className="w-5 text-center text-sm font-semibold" aria-live="polite">{value}</span>
      <button type="button" className={b} aria-label={`Aumentar ${nome}`} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

/** Item de catálogo clicável: toque para adicionar, +/− para ajustar. */
export function ItemTile({ nome, precoCents, tag, qtd, onChange, disabled }: {
  nome: string; precoCents: number; tag?: string; qtd: number; onChange: (q: number) => void; disabled?: boolean;
}) {
  const ativo = qtd > 0;
  return (
    <div className={`rounded-2xl border p-3.5 shadow-sm transition ${ativo ? "border-orange-400 bg-orange-50/70 ring-2 ring-orange-500/15" : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md"} ${disabled ? "opacity-60" : ""}`}>
      <button type="button" disabled={disabled} onClick={() => !ativo && onChange(1)} className="block w-full text-left" aria-label={ativo ? nome : `Adicionar ${nome}`}>
        <span className="block text-sm font-medium leading-tight">{nome}</span>
        <span className="block text-xs text-slate-500">{brl(precoCents)}{tag ? ` · ${tag}` : ""}</span>
      </button>
      {ativo && !disabled && <Stepper nome={nome} value={qtd} onChange={onChange} />}
      {ativo && disabled && <p className="mt-2 text-xs font-semibold text-orange-700">{qtd}x</p>}
    </div>
  );
}

/** Detalhes recolhidos: mantém a tela limpa. */
export function Mais({ resumo = "Mais opções", children }: { resumo?: string; children: ReactNode }) {
  return (
    <details className="rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-2.5">
      <summary className="cursor-pointer text-xs font-semibold text-orange-700 hover:text-orange-900">{resumo}</summary>
      <div className="mt-2 space-y-2 text-sm">{children}</div>
    </details>
  );
}

/** Abas principais da tela: barra única, com ícone opcional em cada aba. */
export function Abas<T extends string>({ options, value, onChange, label }: {
  options: { id: T; label: ReactNode; icone?: string }[]; value: T; onChange: (v: T) => void; label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
      {options.map((o) => (
        <button
          type="button" role="tab" key={o.id} aria-selected={o.id === value} onClick={() => onChange(o.id)}
          className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
            o.id === value ? "bg-orange-100 text-orange-800 shadow-[inset_0_-3px_0_var(--marca-600)]" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {o.icone && <Icone nome={o.icone} className="h-4 w-4" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
