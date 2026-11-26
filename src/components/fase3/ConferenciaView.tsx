"use client";
import { parteDe } from "@/lib/destinos";
import { useMemo, useState } from "react";
import { Icone } from "@/components/Icone";
import { Card, Chips, PageHeader } from "@/components/ui";
import { envelopesPendentes, esperadoDoEnvelope, quadroDoMes, type EnvelopePendente, type SituacaoEnvelope } from "@/domain/conferencia";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";
import { diaSemana } from "@/lib/tempo";
import { Aviso, useStore } from "@/components/fase2/store";
import { ConferenciaEnvelope } from "./ConferenciaEnvelope";
import { useEscopoUnidade, useUsuarioAtual } from "./shared";

const dm = (d: string) => d.split("-").reverse().join("/");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const PRIMEIROS = 3, PASSO = 5;

const diasAtras = (d: string) => Math.round((Date.parse(`${HOJE}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / 86400000);
const quando = (d: string) => { const n = diasAtras(d); return n === 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`; };
const iniciais = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

/** Prévia do que o gestor vai encontrar no envelope: dá para decidir por onde começar sem abrir um por um. */
function Previa({ contaId, data }: { contaId: string; data: string }) {
  const { state } = useStore();
  const e = esperadoDoEnvelope(state, contaId, data);
  const total = e.dinheiroCents + e.cartaoCents + e.pixCents;
  const partes = [e.dinheiroCents > 0 && `dinheiro ${brl(e.dinheiroCents)}`, e.cartaoCents > 0 && `cartão ${brl(e.cartaoCents)}`, e.pixCents > 0 && `Pix ${brl(e.pixCents)}`].filter(Boolean) as string[];
  return (
    <span className="block min-w-0">
      <span className="block text-sm font-semibold tabular-nums text-slate-900">{brl(total)}</span>
      <span className="block text-xs text-slate-500">{partes.length ? partes.join(" · ") : "só venda a prazo ou despesa"}{e.despesas.length > 0 && ` · ${e.despesas.length} despesa(s)`}</span>
    </span>
  );
}

function ItemDaFila({ p, ativo, podeConferir, onAbrir }: { p: EnvelopePendente; ativo: boolean; podeConferir: boolean; onAbrir: () => void }) {
  const atraso = diasAtras(p.data);
  const tom = p.emAndamento ? "bg-sky-50 text-sky-800 ring-sky-200" : atraso >= 3 ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-800 ring-amber-200";
  return (
    <li>
      <button type="button" disabled={!podeConferir} onClick={onAbrir} aria-current={ativo ? "true" : undefined} aria-label={`Conferir o envelope de ${p.donoNome}, dia ${dm(p.data)}`}
        className={`group grid w-full grid-cols-[2.5rem_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[2.5rem_1fr_auto] rounded-2xl border px-3.5 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-default ${ativo ? "border-orange-300 bg-orange-50/70 shadow-sm" : "border-slate-200 bg-white hover:border-orange-200 hover:bg-orange-50/30"}`}>
        <span aria-hidden className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ${ativo ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600"}`}>{iniciais(p.donoNome)}</span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold text-slate-900">{p.donoNome}</span>
            <span className="text-xs text-slate-500">{p.unidade.replace("Unidade ", "")}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="capitalize">{SEMANA[diaSemana(p.data)]}, {dm(p.data).slice(0, 5)}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tom}`}>{p.emAndamento ? "hoje, em andamento" : quando(p.data)}</span>
          </span>
        </span>
        <span className="col-span-2 flex items-center justify-between gap-3 border-t border-slate-100 pt-2 sm:col-span-1 sm:justify-end sm:border-0 sm:pt-0 sm:text-right">
          <Previa contaId={p.contaId} data={p.data} />
          {podeConferir && <Icone nome="send" className={`h-4 w-4 shrink-0 transition ${ativo ? "text-orange-600" : "text-slate-300 group-hover:translate-x-0.5 group-hover:text-orange-500"}`} />}
        </span>
      </button>
    </li>
  );
}

const CELULA: Record<SituacaoEnvelope, { rotulo: string; cls: string }> = {
  conferido: { rotulo: "ok", cls: "bg-emerald-100 text-emerald-800" },
  com_diferenca: { rotulo: "diferença", cls: "bg-amber-100 text-amber-900" },
  pendente: { rotulo: "conferir", cls: "bg-red-100 font-semibold text-red-700 ring-1 ring-inset ring-red-200" },
  sem_movimento: { rotulo: "·", cls: "text-slate-300" },
  futuro: { rotulo: "", cls: "" },
};

/** Todos os envelopes que o gestor ainda precisa conferir, de todas as unidades, e o quadro do mês (a planilha, automatizada). */
export function ConferenciaView() {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const { intencao: pedido } = useStore();
  const [unidadeSel, setUnidade] = useState(() => parteDe(pedido, "conferencia", 0));
  const esc = useEscopoUnidade(unidadeSel);
  const unidades = useMemo(() => (esc.efetiva ? [esc.efetiva] : undefined), [esc.efetiva]);
  const [mes, setMes] = useState(HOJE.slice(0, 7));
  const [alvo, setAlvo] = useState<{ contaId: string; data: string } | null>(null);
  const [mostrar, setMostrar] = useState(PRIMEIROS);
  const [diasQuadro, setDiasQuadro] = useState(10);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const pendentes = useMemo(() => envelopesPendentes(state, { hoje: HOJE, dias: 60, unidades }), [state, unidades]);
  const quadro = useMemo(() => quadroDoMes(state, { mes, hoje: HOJE, unidades }), [state, mes, unidades]);
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(+HOJE.slice(0, 4), +HOJE.slice(5, 7) - 1 - i, 1)); return { id: d.toISOString().slice(0, 7), label: `${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}` }; });
  const visiveis = pendentes.slice(0, mostrar);
  const restam = pendentes.length - visiveis.length;
  const maisAntigo = pendentes[0];
  const atrasados = pendentes.filter((p) => !p.emAndamento && diasAtras(p.data) >= 3).length;
  const quantasUnidades = new Set(pendentes.map((p) => p.unidade)).size;
  const mesDias = quadro.dias.filter((d) => d.data <= HOJE).reverse();
  const pendentesPor = (id: string) => quadro.dias.filter((d) => d.celulas[id] === "pendente").length;
  const nomeAlvo = alvo ? state.funcionarios.find((f) => f.id === state.fin.contas.find((c) => c.id === alvo.contaId)?.donoId)?.nome ?? "—" : "";

  const abrir = (contaId: string, data: string) => {
    setAlvo({ contaId, data }); setMsg({ t: "", ok: false });
    // Em tela estreita a conferência fica embaixo da fila: leva a pessoa até ela.
    if (window.matchMedia("(max-width: 1279px)").matches) requestAnimationFrame(() => document.getElementById("conferir-agora")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const aoTerminar = (t: string, ok: boolean) => {
    setMsg({ t, ok });
    if (!ok || !alvo) return;
    // Já puxa o próximo envelope da fila, para o gestor não precisar procurar.
    const proximo = pendentes.find((p) => !(p.contaId === alvo.contaId && p.data === alvo.data));
    setAlvo(proximo ? { contaId: proximo.contaId, data: proximo.data } : null);
  };

  return (
    <div className="space-y-5">
      <PageHeader titulo="Conferência de envelopes" subtitulo="Quem vendeu no dia gera um envelope para você conferir. Dia sem venda não aparece." acoes={<Chips small label="Unidade" value={esc.efetiva} onChange={setUnidade} options={esc.opcoes} />} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      <div className={alvo ? "grid items-start gap-5 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" : "space-y-5"}>
        <section aria-labelledby="fila-titulo" className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div>
              <h2 id="fila-titulo" className="text-lg font-semibold tracking-tight text-slate-900">{pendentes.length === 0 ? "Tudo conferido" : pendentes.length === 1 ? "1 envelope para conferir" : `${pendentes.length} envelopes para conferir`}</h2>
              {maisAntigo && <p className="text-sm text-slate-500">O mais antigo é de {quando(maisAntigo.data)}{quantasUnidades > 1 ? `, em ${quantasUnidades} unidades` : ""}{atrasados > 0 ? ` · ${atrasados} com 3 dias ou mais` : ""}.</p>}
            </div>
          </div>
          {pendentes.length === 0 ? (
            <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-4 text-sm font-medium text-emerald-800"><Icone nome="check-circle" className="h-5 w-5 shrink-0" /> Nenhum envelope pendente. Bom trabalho!</p>
          ) : (
            <>
              <ul className="space-y-2">
                {visiveis.map((p) => <ItemDaFila key={p.contaId + p.data} p={p} ativo={alvo?.contaId === p.contaId && alvo.data === p.data} podeConferir={u.pode("conferir_envelopes")} onAbrir={() => abrir(p.contaId, p.data)} />)}
              </ul>
              {(restam > 0 || mostrar > PRIMEIROS) && (
                <div className="mt-3 flex items-center justify-center gap-4 text-sm">
                  {restam > 0 && <button type="button" className="rounded-lg px-2 py-1 text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-500" aria-expanded={mostrar > PRIMEIROS} onClick={() => setMostrar(mostrar + PASSO)}>Ver mais {Math.min(PASSO, restam)}{restam > PASSO ? ` (faltam ${restam})` : ""}</button>}
                  {mostrar > PRIMEIROS && <button type="button" className="rounded-lg px-2 py-1 text-slate-400 underline-offset-4 hover:text-slate-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-500" onClick={() => setMostrar(PRIMEIROS)}>Mostrar menos</button>}
                </div>
              )}
            </>
          )}
        </section>

        {alvo && (
          <section id="conferir-agora" aria-label={`Conferência do envelope de ${nomeAlvo}`} className="anim-surgir scroll-mt-20 xl:sticky xl:top-20">
            <div className="mb-2 flex items-center justify-between gap-2 px-1 text-sm">
              <p className="text-slate-600">Conferindo <strong className="text-slate-900">{nomeAlvo}</strong>, {SEMANA[diaSemana(alvo.data)]} {dm(alvo.data).slice(0, 5)}</p>
              <button type="button" className="rounded-lg px-2 py-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-orange-500" onClick={() => setAlvo(null)}>Fechar</button>
            </div>
            <ConferenciaEnvelope key={alvo.contaId + alvo.data} caixaId={alvo.contaId} dataInicial={alvo.data} diaFixo onMsg={aoTerminar} />
          </section>
        )}
      </div>

      <Card title="Quadro do mês" action={<Chips small label="Mês" value={mes} onChange={(m) => { setMes(m); setDiasQuadro(10); }} options={meses} />}>
        {quadro.caixas.length === 0 ? <p className="text-sm text-slate-500">Nenhum caixa nesta unidade.</p> : (
          <>
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full min-w-[360px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th scope="col" className="sticky left-0 z-10 bg-white py-2 pr-3 font-medium">Dia</th>
                    {quadro.caixas.map((c) => (
                      <th key={c.id} scope="col" className="px-1.5 py-2 text-center font-medium">
                        <span className="block text-slate-700">{c.nome}</span>
                        <span className="block text-[11px] font-normal text-slate-400">{c.unidade.replace("Unidade ", "")}{pendentesPor(c.id) > 0 && <span className="ml-1 rounded-full bg-red-100 px-1.5 font-semibold text-red-700">{pendentesPor(c.id)}</span>}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mesDias.slice(0, diasQuadro).map((d) => {
                    const hoje = d.data === HOJE, fim = [0, 6].includes(diaSemana(d.data));
                    return (
                      <tr key={d.data} className={hoje ? "bg-orange-50/60" : ""}>
                        <th scope="row" className={`sticky left-0 z-10 border-t border-slate-100 py-1.5 pr-3 text-left font-normal tabular-nums ${hoje ? "bg-orange-50 text-orange-800" : fim ? "bg-white text-slate-400" : "bg-white text-slate-600"}`}>{dm(d.data).slice(0, 5)} <span className="text-xs text-slate-400">{SEMANA[diaSemana(d.data)]}</span></th>
                        {quadro.caixas.map((c) => {
                          const s = d.celulas[c.id], x = CELULA[s];
                          const clicavel = s === "pendente" && u.pode("conferir_envelopes");
                          return (
                            <td key={c.id} className="border-t border-slate-100 px-1.5 py-1 text-center">
                              {s === "futuro" ? null : clicavel
                                ? <button type="button" onClick={() => abrir(c.id, d.data)} className={`mx-auto w-full min-w-16 max-w-32 rounded-lg px-2 py-1 text-xs transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-orange-500 ${x.cls}`} aria-label={`Conferir ${c.nome}, dia ${dm(d.data)}`}>{x.rotulo}</button>
                                : <span className={`mx-auto block min-w-16 max-w-32 rounded-lg px-2 py-1 text-xs ${x.cls}`}>{x.rotulo}</span>}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {mesDias.length > diasQuadro && <div className="mt-3 text-center"><button type="button" className="rounded-lg px-2 py-1 text-sm text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-500" onClick={() => setDiasQuadro(diasQuadro + 10)}>Ver mais dias</button></div>}
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />conferido</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" />conferido com diferença</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-red-400" />falta conferir (clique)</span>
              <span>· sem movimento no dia</span>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
