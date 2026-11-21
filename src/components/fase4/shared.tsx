"use client";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { Badge, Chips } from "@/components/ui";
import { diaSemana } from "@/lib/tempo";
import { addDays } from "@/lib/money";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { locaisDe } from "@/domain/cadastro";
import type { State, TipoVeiculo, Veiculo } from "@/domain/types";
import { useStore } from "@/components/fase2/store";

/** Relógio da demonstração: o sistema real usará a hora do servidor. */
export const AGORA = agoraTexto();

/** Lista dos locais de prova cadastrados (UAI para o teórico, bancas para o prático), por cidade. Ao escolher, já define a cidade. Permite digitar outro local. */
export function CampoLocalProva({ tipo, cidade, value, onPick, onText, inputClass }: { tipo: string; cidade: string; value: string; onPick: (local: string, cidade: string) => void; onText: (v: string) => void; inputClass: string }) {
  const { state } = useStore();
  const lista = tipo === "teorico" ? locaisDe(state, "teorica") : tipo === "pratico" ? locaisDe(state, "pratica") : [];
  const cidades = [...new Set(lista.map((l) => l.cidade))];
  return (
    <div className="space-y-3">
      {cidades.map((c) => (
        <div key={c}>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{c}</p>
          <Chips small label={`Locais em ${c}`} value={lista.some((l) => l.cidade === c && l.nome === value && cidade === c) ? value : null} onChange={(n) => onPick(n, c)} options={lista.filter((l) => l.cidade === c).map((l) => ({ id: l.nome, label: l.nome }))} />
        </div>
      ))}
      {lista.length === 0 && (tipo === "teorico" || tipo === "pratico") && <p className="text-xs text-amber-700">Nenhum local cadastrado para este tipo. Gestor/gerente cadastram em Cadastros → Locais de prova.</p>}
      <input className={inputClass} placeholder={lista.length ? "Ou digite outro local" : "Local da prova"} maxLength={60} value={value} onChange={(e) => onText(e.target.value)} />
    </div>
  );
}

export const diaLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" });
export const diasAFrente = (s: State, n: number, de = HOJE) => {
  const r: string[] = [];
  for (let i = 0; r.length < n && i < n + 14; i++) { const d = addDays(de, i); if (diaSemana(d) !== 0 || s.config.mostrarDomingo) r.push(d); }
  return r;
};
export const ICONE: Record<TipoVeiculo, string> = { carro: "🚗", moto: "🏍️", carreta: "🚛", onibus: "🚌", simulador: "🎮" };
export const nomeVeiculo = (v: Veiculo) => `${ICONE[v.tipo]} ${v.modelo} · ${v.placa}`;
export const nomeCurto = (v: Veiculo) => `${v.modelo} ${v.placa.slice(-4)}`;
export const nomeInstrutor = (s: State, id: string) => s.funcionarios.find((f) => f.id === id)?.nome.split(" ")[0] ?? "—";

/** Escolher um aluno pesquisando (3+ letras ou *). Mostra o escolhido com opção de trocar. */
export function SeletorAluno({ alunoId, onChange, ids }: { alunoId: string; onChange: (id: string) => void; ids?: string[] }) {
  const { state } = useStore();
  const itens = ids ? state.alunos.filter((a) => ids.includes(a.id)) : state.alunos;
  const b = useBusca(itens, (a) => [a.nome, a.cpf, a.codigo], 8);
  const sel = state.alunos.find((a) => a.id === alunoId);
  if (sel) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2">
        <p className="text-sm"><strong>{sel.nome}</strong> <span className="font-mono text-xs text-slate-500">{sel.codigo}</span></p>
        <button type="button" className="text-xs font-medium text-orange-700 underline" onClick={() => onChange("")}>Trocar aluno</button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <CampoBusca b={b} placeholder="Nome, CPF ou ID do aluno" rotulo="Pesquisar aluno" />
      {b.modo !== "curto" && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
          {b.visiveis.map((a) => <li key={a.id}><button type="button" className="w-full px-3 py-2 text-left hover:bg-slate-50" onClick={() => onChange(a.id)}><strong>{a.nome}</strong> <span className="font-mono text-xs text-slate-500">{a.codigo}</span></button></li>)}
          {b.achados === 0 && <li className="px-3 py-2 text-slate-500">Ninguém encontrado.</li>}
        </ul>
      )}
      <MaisResultados b={b} />
    </div>
  );
}

export const Asterisco = () => <Badge tom="alta">*** parcela em atraso</Badge>;
