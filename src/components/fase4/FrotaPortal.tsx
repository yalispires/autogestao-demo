"use client";
import { useState } from "react";
import { Badge, Card, Chips } from "@/components/ui";
import { TIPOS_MANUTENCAO, atualizarManutencao } from "@/domain/portal";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { nomeCurto } from "./shared";

const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";

/** Gerência: tudo que os instrutores registraram de combustível, com consumo por veículo. */
export function CombustivelGerencia() {
  const { state } = useStore();
  const [veic, setVeic] = useState("");
  const todos = [...(state.frota.abastecimentos ?? [])].sort((a, b) => (b.data + b.id).localeCompare(a.data + a.id));
  const lista = todos.filter((a) => !veic || a.veiculoId === veic);
  const veiculos = state.frota.veiculos.filter((v) => todos.some((a) => a.veiculoId === v.id));
  const litros = lista.reduce((s, a) => s + a.litros, 0);
  const gasto = lista.reduce((s, a) => s + a.valorCents, 0);
  // consumo médio: km rodados entre o primeiro e o último abastecimento / litros (sem o 1º, que enche o que veio antes)
  const consumo = (id: string) => {
    const l = todos.filter((a) => a.veiculoId === id).sort((a, b) => a.km - b.km);
    if (l.length < 2) return null;
    const km = l[l.length - 1].km - l[0].km; const lt = l.slice(1).reduce((s, a) => s + a.litros, 0);
    return lt > 0 && km > 0 ? km / lt : null;
  };
  const media = veic ? consumo(veic) : null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Gasto</p><p className="text-lg font-bold tabular-nums sm:text-2xl">{brl(gasto)}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Litros</p><p className="text-lg font-bold tabular-nums sm:text-2xl">{litros.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Consumo</p><p className="text-lg font-bold tabular-nums sm:text-2xl">{media ? `${media.toFixed(1).replace(".", ",")} km/L` : "—"}</p><p className="text-[11px] text-slate-500">{veic ? "do veículo escolhido" : "escolha um veículo"}</p></div>
      </div>
      <Chips small label="Veículo" value={veic} onChange={setVeic} options={[{ id: "", label: "Todos os veículos" }, ...veiculos.map((v) => ({ id: v.id, label: nomeCurto(v) }))]} />
      <Card title={`Abastecimentos (${lista.length})`}>
        <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
          <table className="w-full min-w-[38rem] text-sm">
            <thead className="bg-slate-50"><tr>{["Data", "Veículo", "Instrutor", "Litros", "Valor", "R$/L", "KM"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {lista.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-center text-slate-400">Nenhum abastecimento registrado pelos instrutores.</td></tr>}
              {lista.map((a) => { const v = state.frota.veiculos.find((x) => x.id === a.veiculoId); return <tr key={a.id}><td className="px-2 py-2">{data(a.data)}</td><td className="px-2 py-2">{v ? nomeCurto(v) : "—"}</td><td className="px-2 py-2">{nomeFunc(state, a.instrutorId)}</td><td className="px-2 py-2 tabular-nums">{a.litros.toLocaleString("pt-BR")}</td><td className="px-2 py-2 tabular-nums">{brl(a.valorCents)}</td><td className="px-2 py-2 tabular-nums">{(a.valorCents / 100 / a.litros).toFixed(2).replace(".", ",")}</td><td className="px-2 py-2 tabular-nums">{a.km.toLocaleString("pt-BR")}</td></tr>; })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">O consumo é uma estimativa (km rodados ÷ litros abastecidos, sem contar o primeiro registro).</p>
      </Card>
    </div>
  );
}

/** Gerência: solicitações de manutenção dos instrutores, com acompanhamento. */
export function ManutencaoGerencia() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [filtro, setFiltro] = useState<"abertas" | "todas">("abertas");
  const [nota, setNota] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const todas = [...(state.frota.manutencoes ?? [])].sort((a, b) => b.id.localeCompare(a.id));
  const lista = todas.filter((m) => filtro === "todas" || m.status !== "resolvida");
  const agir = (id: string, status: "em_andamento" | "resolvida") => {
    const r = run((s) => atualizarManutencao(s, id, { status, nota: nota[id], usuarioId: u.id, hoje: HOJE }));
    setMsg({ t: r.ok ? (status === "resolvida" ? "Marcada como resolvida." : "Marcada como em andamento.") : r.erro, ok: r.ok });
  };
  return (
    <div className="space-y-4">
      <Chips small label="Filtro" value={filtro} onChange={setFiltro} options={[{ id: "abertas", label: `Em aberto (${todas.filter((m) => m.status !== "resolvida").length})` }, { id: "todas", label: `Todas (${todas.length})` }]} />
      <Aviso msg={msg.t} ok={msg.ok} />
      {lista.length === 0 && <Card><p className="text-sm text-slate-500">Nenhuma solicitação {filtro === "abertas" ? "em aberto" : "registrada"}.</p></Card>}
      {lista.map((m) => {
        const v = state.frota.veiculos.find((x) => x.id === m.veiculoId);
        return (
          <Card key={m.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{TIPOS_MANUTENCAO.find((t) => t.id === m.tipo)?.label} · {v ? nomeCurto(v) : "—"}</p><p className="text-xs text-slate-500">pedido por {nomeFunc(state, m.instrutorId)} em {data(m.data)}</p></div>
              <Badge tom={m.status === "resolvida" ? "ok" : m.status === "em_andamento" ? "media" : "alta"}>{m.status === "em_andamento" ? "em andamento" : m.status}</Badge>
            </div>
            <p className="mt-2 text-sm">{m.descricao}</p>
            {m.status === "resolvida" && <p className="mt-1 text-xs text-slate-500">Resolvida em {m.resolvidaEm ? data(m.resolvidaEm) : "—"}{m.nota ? ` · ${m.nota}` : ""}</p>}
            {m.status !== "resolvida" && (
              <div className="mt-3 space-y-2">
                <input className={inputCls} placeholder="Observação para o instrutor (opcional)" maxLength={120} value={nota[m.id] ?? ""} onChange={(e) => setNota({ ...nota, [m.id]: e.target.value })} />
                <div className="flex flex-wrap gap-2">{m.status === "aberta" && <button className={btn2Cls} onClick={() => agir(m.id, "em_andamento")}>Iniciar</button>}<button className={btnCls} onClick={() => agir(m.id, "resolvida")}>Marcar resolvida</button></div>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
