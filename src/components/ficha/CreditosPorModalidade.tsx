"use client";
// Aulas do aluno separadas por tipo, com as ações de cada uma: agendar, comprar mais, histórico, conferir e converter.
import { useState } from "react";
import { Card } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { converterAulas, definirCambioDoCredito, podeConverter, simularConversao } from "@/domain/conversao";
import { creditosPorModalidade, type SaldoModalidade } from "@/domain/creditos";
import { nomeDaLinha } from "@/domain/linhas";
import { CATEGORIAS_AULA, emStandby, nomeModalidade, temCambio } from "@/domain/modalidades";
import { HOJE } from "@/domain/relogio";
import type { Aluno, Cambio } from "@/domain/types";
import { brl, parseBrl } from "@/lib/money";
import { Dinheiro } from "@/components/Dinheiro";

const rot = "mb-1 block text-xs font-medium text-slate-600";
type Msg = (r: { ok: boolean; erro?: string }, t: string) => boolean;

export function CreditosPorModalidade({ aluno, onAgendar, onComprar, onFinanceiro }: {
  aluno: Aluno; onAgendar: (modalidade: string) => void; onComprar: (bloco: { categoria: string; cambio?: Cambio }) => void; onFinanceiro: () => void;
}) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const [aberto, setAberto] = useState<{ id: string; o: "historico" | "converter" | "conferir" } | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const dizer: Msg = (r, t) => { setMsg({ t: r.ok ? t : r.erro!, ok: r.ok }); if (r.ok) setAberto(null); return r.ok; };
  const saldos = creditosPorModalidade(state, aluno.id);
  const alternar = (id: string, o: "historico" | "converter" | "conferir") => setAberto(aberto?.id === id && aberto.o === o ? null : { id, o });

  return (
    <Card title="Aulas práticas por tipo">
      {saldos.length === 0 && <p className="text-sm text-slate-600">Nenhuma aula contratada. Use “Comprar serviços”.</p>}
      <ul className="space-y-3">
        {saldos.map((x) => (
          <li key={x.id} className={`rounded-2xl border bg-white p-3 ${x.aConferir ? "border-amber-400" : "border-slate-200"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-bold uppercase text-slate-900">{x.nome}</h3>
              <p className="text-sm"><span className="text-slate-600">Disponíveis:</span> <strong className="text-lg tabular-nums">{x.disponiveis}</strong></p>
            </div>
            <dl className="mt-1 grid grid-cols-3 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
              {([["Contratadas", x.contratadas], ["Liberadas", x.liberadas], ["Utilizadas", x.utilizadas], ["Reservadas", x.reservadas], ["Aguardando pagamento", x.naoLiberadas]] as const).map(([n, v]) => <div key={n}><dt className="text-xs text-slate-600">{n}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
            </dl>
            {x.convertidas > 0 && <p className="mt-1 text-xs text-slate-600">{x.convertidas} aula(s) deste tipo foram convertidas para outro câmbio.</p>}
            {x.aConferir && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">Compra antiga que não diz se as aulas são manuais ou automáticas. Elas não valem na agenda até a gerência conferir.</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              {!x.aConferir && x.contratadas > 0 && <button type="button" className={`${btnCls} !px-3 !py-1.5 !text-xs`} disabled={x.disponiveis < 1} onClick={() => onAgendar(x.id)}>Agendar aula</button>}
              {!x.aConferir && <button type="button" className={`${btn2Cls} !px-3 !py-1.5 !text-xs`} onClick={() => onComprar({ categoria: x.categoria, cambio: x.cambio })}>Comprar aulas extras</button>}
              {x.aConferir && u.gerencia && <button type="button" className={`${btnCls} !px-3 !py-1.5 !text-xs`} onClick={() => alternar(x.id, "conferir")}>Conferir câmbio</button>}
              {!x.aConferir && temCambio(x.categoria) && x.contratadas > 0 && (u.gerencia
                ? <button type="button" className={`${btn2Cls} !px-3 !py-1.5 !text-xs`} onClick={() => alternar(x.id, "converter")}>Converter manual/automático</button>
                : <span className="self-center text-xs text-slate-600">Conversão: peça ao gerente.</span>)}
              <button type="button" className={`${btn2Cls} !px-3 !py-1.5 !text-xs`} aria-expanded={aberto?.id === x.id && aberto.o === "historico"} onClick={() => alternar(x.id, "historico")}>Histórico</button>
              <button type="button" className="text-xs font-semibold text-orange-700 underline" onClick={onFinanceiro}>Ver financeiro</button>
            </div>
            {aberto?.id === x.id && aberto.o === "historico" && <Historico aluno={aluno} saldo={x} />}
            {aberto?.id === x.id && aberto.o === "converter" && <Converter saldo={x} dizer={dizer} />}
            {aberto?.id === x.id && aberto.o === "conferir" && <Conferir saldo={x} dizer={dizer} />}
          </li>
        ))}
      </ul>
      <Aviso msg={msg.t} ok={msg.ok} />
    </Card>
  );
}

function Historico({ aluno, saldo }: { aluno: Aluno; saldo: SaldoModalidade }) {
  const { state } = useStore();
  const conversoes = (state.fin.conversoes ?? []).filter((c) => c.alunoId === aluno.id && c.categoria === saldo.categoria && (c.de === saldo.cambio || c.para === saldo.cambio));
  return (
    <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
      <p className="font-semibold">Compras de origem (a mais antiga é usada primeiro)</p>
      <ul className="space-y-1">{saldo.linhas.map((l) => { const v = state.vendas.find((y) => y.id === l.vendaId); return (
        <li key={`${l.vendaId}-${l.conversaoId ?? ""}`}>{l.vendaId}{v ? ` de ${data(v.criadaEm)}, vendida por ${nomeFunc(state, v.negociadorId)}` : ""}{l.conversaoId ? ` (veio da conversão ${l.conversaoId})` : ""}: {l.contratado} contratada(s), {l.liberado} liberada(s), {l.utilizado} usada(s) ou marcada(s){v ? `. Itens: ${v.itens.map((i) => nomeDaLinha(state, i)).join("; ")}` : ""}</li>); })}</ul>
      {conversoes.length > 0 && (<><p className="font-semibold">Conversões</p><ul className="space-y-1">{conversoes.map((c) => <li key={c.id}>{data(c.em)}, {nomeFunc(state, c.porId)}: {c.quantidade} aula(s) de {nomeModalidade(c.categoria, c.de)} para {nomeModalidade(c.categoria, c.para)}. Origem {brl(c.valorOrigemCents)}, destino {brl(c.valorDestinoCents)}, diferença {brl(c.diferencaCents)}. Motivo: {c.justificativa}</li>)}</ul></>)}
    </div>
  );
}

function Converter({ saldo, dizer }: { saldo: SaldoModalidade; dizer: Msg }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const origens = saldo.linhas.map((l) => ({ l, max: podeConverter(state, { vendaId: l.vendaId, conversaoId: l.conversaoId, categoria: saldo.categoria, cambio: saldo.cambio }) })).filter((x) => x.max > 0);
  const [k, setK] = useState(0);
  const [qtd, setQtd] = useState("1");
  const [motivo, setMotivo] = useState("");
  const [manual, setManual] = useState("");
  const para: Cambio = saldo.cambio === "manual" ? "automatico" : "manual";
  const origem = origens[k] ?? origens[0];
  if (!origem) return <p className="mt-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-950">Nada para converter: as aulas deste tipo estão usadas ou marcadas. Desmarque ou remarque antes.</p>;
  const base = { vendaId: origem.l.vendaId, conversaoId: origem.l.conversaoId, categoria: saldo.categoria, cambio: saldo.cambio, para, quantidade: Number(qtd) || 0, hoje: HOJE, ...(manual ? { precoDestinoManualCents: parseBrl(manual) } : {}) };
  const sim = simularConversao(state, base);
  return (
    <form className="mt-2 space-y-2 rounded-xl border border-orange-300 bg-orange-50 p-3 text-sm" onSubmit={(e) => { e.preventDefault(); dizer(run((s) => converterAulas(s, { ...base, justificativa: motivo, usuarioId: u.id })), "Conversão registrada."); }}>
      <p className="font-semibold">Converter para {nomeModalidade(saldo.categoria, para)}</p>
      <div className="flex flex-wrap items-end gap-3">
        {origens.length > 1 && <label className="block"><span className={rot}>Compra de origem</span><select className={`${inputCls} !w-52`} value={k} onChange={(e) => setK(Number(e.target.value))}>{origens.map((x, i) => <option key={i} value={i}>{x.l.vendaId} (até {x.max})</option>)}</select></label>}
        <label className="block"><span className={rot}>Quantas aulas (até {origem.max})</span><input className={`${inputCls} !w-24`} inputMode="numeric" value={qtd} onChange={(e) => setQtd(e.target.value.replace(/\D/g, "").slice(0, 3))} /></label>
        {!sim.ok && sim.semPreco && <label className="block"><span className={rot}>Preço autorizado do destino (R$)</span><Dinheiro className={`${inputCls} !w-36`} inputMode="decimal" value={manual} onChange={(e) => setManual(e.target.value.replace(/[^\d,]/g, "").slice(0, 10))} /></label>}
      </div>
      {sim.ok ? (
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div><dt className="text-xs text-slate-600">Valor da origem</dt><dd className="font-semibold tabular-nums">{brl(sim.valorOrigemCents)}</dd></div>
          <div><dt className="text-xs text-slate-600">Valor do destino</dt><dd className="font-semibold tabular-nums">{brl(sim.valorDestinoCents)}</dd></div>
          <div><dt className="text-xs text-slate-600">{sim.diferencaCents >= 0 ? "Aluno paga a diferença" : "A favor do aluno"}</dt><dd className="font-bold tabular-nums">{brl(Math.abs(sim.diferencaCents))}</dd></div>
        </dl>
      ) : <p className="text-xs text-red-700">{sim.erro}</p>}
      {sim.ok && <p className="text-xs text-slate-700">{sim.diferencaCents > 0 ? "Será criada uma cobrança. As aulas novas só liberam depois que ela for paga." : sim.diferencaCents < 0 ? "Nada é devolvido sozinho: vira pendência para a gerência analisar." : "Sem diferença de valor."}</p>}
      <label className="block"><span className={rot}>Motivo *</span><input className={inputCls} maxLength={160} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
      <button type="submit" className={btnCls} disabled={!sim.ok || motivo.trim().length < 5}>Confirmar conversão</button>
    </form>
  );
}

function Conferir({ saldo, dizer }: { saldo: SaldoModalidade; dizer: Msg }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [categoria, setCategoria] = useState(saldo.categoria);
  const [cambio, setCambio] = useState<Cambio | "">("");
  const [motivo, setMotivo] = useState("");
  const l = saldo.linhas[0];
  return (
    <form className="mt-2 space-y-2 rounded-xl border border-amber-400 bg-amber-50 p-3" onSubmit={(e) => { e.preventDefault(); dizer(run((s) => definirCambioDoCredito(s, { vendaId: l.vendaId, categoria: l.categoria, categoriaNova: categoria, cambio: cambio || undefined, justificativa: motivo, usuarioId: u.id, hoje: HOJE })), "Crédito conferido: já vale na agenda."); }}>
      <p className="text-xs text-amber-950">Confira no contrato o que foi vendido na compra {l.vendaId}.</p>
      <div className="flex flex-wrap items-end gap-3">
        {!saldo.categoria && <label className="block"><span className={rot}>Categoria</span><select className={`${inputCls} !w-44`} value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Selecione…</option>{CATEGORIAS_AULA.filter((c) => !emStandby(state, c)).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>}
        <label className="block"><span className={rot}>Câmbio contratado</span><select className={`${inputCls} !w-40`} value={cambio} onChange={(e) => setCambio(e.target.value as Cambio | "")}><option value="">Selecione…</option><option value="manual">Manual</option><option value="automatico">Automático</option></select></label>
        <label className="block min-w-0 flex-1"><span className={rot}>Como foi conferido *</span><input className={inputCls} maxLength={160} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
      </div>
      <button type="submit" className={btnCls} disabled={!categoria || !cambio || motivo.trim().length < 5}>Salvar conferência</button>
    </form>
  );
}
