"use client";
import { useMemo, useState } from "react";
import { Badge, Card, Chips, PageHeader } from "@/components/ui";
import { envelopesPendentes, quadroDoMes, type SituacaoEnvelope } from "@/domain/conferencia";
import { HOJE } from "@/domain/relogio";
import { addDays } from "@/lib/money";
import { Aviso, btnCls, useStore } from "@/components/fase2/store";
import { ConferenciaEnvelope } from "./ConferenciaEnvelope";
import { useEscopoUnidade, useUsuarioAtual } from "./shared";

const dm = (d: string) => d.split("-").reverse().join("/");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const CELULA: Record<SituacaoEnvelope, { texto: string; cls: string }> = {
  conferido: { texto: "conferido", cls: "bg-emerald-100 text-emerald-800" },
  com_diferenca: { texto: "com diferença", cls: "bg-amber-100 text-amber-900" },
  pendente: { texto: "conferir", cls: "bg-red-100 font-semibold text-red-800" },
  sem_movimento: { texto: "—", cls: "text-slate-300" },
  futuro: { texto: "", cls: "" },
};

/** Todos os envelopes que o gestor ainda precisa conferir, de todas as unidades — e o quadro do mês, como a planilha. */
export function ConferenciaView() {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const unidades = useMemo(() => (esc.efetiva ? [esc.efetiva] : undefined), [esc.efetiva]);
  const [mes, setMes] = useState(HOJE.slice(0, 7));
  const [alvo, setAlvo] = useState<{ contaId: string; data: string } | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const pendentes = useMemo(() => envelopesPendentes(state, { hoje: HOJE, dias: 60, unidades }), [state, unidades]);
  const quadro = useMemo(() => quadroDoMes(state, { mes, hoje: HOJE, unidades }), [state, mes, unidades]);
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(+HOJE.slice(0, 4), +HOJE.slice(5, 7) - 1 - i, 1)); const id = d.toISOString().slice(0, 7); return { id, label: `${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}` }; });
  const porUnidade = [...new Set(pendentes.map((p) => p.unidade))];
  const abrir = (contaId: string, data: string) => { setAlvo({ contaId, data }); setMsg({ t: "", ok: false }); requestAnimationFrame(() => document.getElementById("conferir-agora")?.scrollIntoView({ behavior: "smooth", block: "start" })); };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Conferência de envelopes" subtitulo="Quem vendeu no dia gera um envelope para você conferir. Dia sem venda não aparece." />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      <Chips small label="Unidade" value={esc.efetiva} onChange={setUnidade} options={esc.opcoes} />

      <Card title={`Para conferir (${pendentes.length})`}>
        {pendentes.length === 0 ? <p className="rounded-xl bg-emerald-50 px-4 py-4 text-center text-sm font-medium text-emerald-800">Tudo conferido. Nenhum envelope pendente.</p> : (
          <div className="space-y-5">
            {porUnidade.map((un) => (
              <section key={un} aria-label={un}>
                <h3 className="mb-1 text-sm font-semibold text-slate-800">{un}</h3>
                <ul className="divide-y divide-slate-100 text-sm">
                  {pendentes.filter((p) => p.unidade === un).map((p) => (
                    <li key={p.contaId + p.data} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span><strong>{p.donoNome}</strong> · dia {dm(p.data)} {p.emAndamento ? <Badge tom="info">hoje, em andamento</Badge> : p.data < HOJE && <Badge tom={p.data < addDays(HOJE, -2) ? "alta" : "media"}>aguardando</Badge>}</span>
                      {u.gerencia && <button type="button" className={btnCls} onClick={() => abrir(p.contaId, p.data)}>Conferir</button>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>

      {alvo && (
        <div id="conferir-agora" className="scroll-mt-20">
          <p className="mb-2 text-sm text-slate-600">Conferindo o envelope de <strong>{state.funcionarios.find((f) => f.id === state.fin.contas.find((c) => c.id === alvo.contaId)?.donoId)?.nome ?? "—"}</strong>, dia {dm(alvo.data)}.</p>
          <ConferenciaEnvelope key={alvo.contaId + alvo.data} caixaId={alvo.contaId} dataInicial={alvo.data} onMsg={(t, ok) => { setMsg({ t, ok }); if (ok) setAlvo(null); }} />
        </div>
      )}

      <Card title="Quadro do mês" action={<Chips small label="Mês" value={mes} onChange={setMes} options={meses} />}>
        {quadro.caixas.length === 0 ? <p className="text-sm text-slate-500">Nenhum caixa nesta unidade.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-separate border-spacing-y-0.5 text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-1 pr-3 font-medium">Dia</th>{quadro.caixas.map((c) => <th key={c.id} className="px-2 py-1 font-medium">{c.nome}<span className="block text-[10px] font-normal text-slate-400">{c.unidade.replace("Unidade ", "")}</span></th>)}</tr></thead>
              <tbody>
                {quadro.dias.filter((d) => d.data <= HOJE).map((d) => (
                  <tr key={d.data}>
                    <td className="py-0.5 pr-3 tabular-nums text-slate-600">{dm(d.data).slice(0, 5)}</td>
                    {quadro.caixas.map((c) => {
                      const s = d.celulas[c.id], x = CELULA[s];
                      return <td key={c.id} className={`px-2 py-0.5 text-center text-xs ${x.cls} ${s === "pendente" && u.gerencia ? "cursor-pointer hover:brightness-95" : ""}`} onClick={() => s === "pendente" && u.gerencia && abrir(c.id, d.data)}>{x.texto}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">Verde: conferido. Vermelho: falta conferir (clique para abrir). Traço: o caixa não teve movimento naquele dia.</p>
      </Card>
    </div>
  );
}
