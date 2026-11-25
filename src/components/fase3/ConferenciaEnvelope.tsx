"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips } from "@/components/ui";
import { esperadoDoEnvelope, notaDoDia, registrarConferencia, ultimaConferencia } from "@/domain/conferencia";
import { nomeDaCategoria, recebidosDoDia } from "@/domain/despesas";
import { HOJE } from "@/domain/relogio";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "./shared";

const dm = (d: string) => d.split("-").reverse().join("/");
type Passo = "dinheiro" | "cartao" | "pix" | "recibos" | "fim";

/**
 * Conferência do envelope do dia, para o gerente/gestor: abre o relatório e o envelope e confere, nesta ordem,
 * dinheiro, cartão (com os comprovantes), Pix e os recibos das despesas.
 */
export function ConferenciaEnvelope({ caixaId, dataInicial, diaFixo, onMsg }: { caixaId: string; dataInicial?: string; /** Esconde a escolha do dia (quando o dia já veio da fila). */ diaFixo?: boolean; onMsg: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [data, setData] = useState(dataInicial ?? HOJE);
  const [linhas, setLinhas] = useState<Record<string, { texto: string; dataPagamento: string }>>({});
  const [contado, setContado] = useState({ dinheiro: "", cartao: "", pix: "" });
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const [recibos, setRecibos] = useState<string[]>([]);
  const [obs, setObs] = useState("");
  const esp = esperadoDoEnvelope(state, caixaId, data);
  const feita = ultimaConferencia(state, caixaId, data);
  const dono = state.fin.contas.find((c) => c.id === caixaId)?.donoId;
  const dias = Array.from({ length: 7 }, (_, i) => addDays(HOJE, -i));

  const reiniciar = (d: string) => { setData(d); setContado({ dinheiro: "", cartao: "", pix: "" }); setOk({}); setRecibos([]); setObs(""); setLinhas({}); };
  const pixLinhas = recebidosDoDia(state, caixaId, data).filter((l) => l.meio === "pix");
  const nota = notaDoDia(state, caixaId, data);
  const comRecibo = esp.despesas.filter((m) => m.comprovante);
  const etapas: { id: Exclude<Passo, "recibos" | "fim">; titulo: string; esperado: number; dica: string }[] = [
    { id: "dinheiro", titulo: "Dinheiro", esperado: esp.dinheiroCents, dica: esp.despesasCents > 0 ? `${brl(esp.dinheiroRecebidoCents)} recebidos − ${brl(esp.despesasCents)} de despesas pagas da gaveta` : "tudo o que entrou em dinheiro" },
    { id: "cartao", titulo: "Cartão", esperado: esp.cartaoCents, dica: `${esp.qtdCartao} comprovante(s) da maquininha` },
    { id: "pix", titulo: "Pix", esperado: esp.pixCents, dica: `${esp.qtdPix} comprovante(s) de Pix` },
  ];
  const passo: Passo = etapas.find((e) => !ok[e.id])?.id ?? (comRecibo.length > 0 && !ok.recibos ? "recibos" : "fim");
  const cont = (id: "dinheiro" | "cartao" | "pix") => parseBrl(contado[id]);
  const difs = etapas.map((e) => cont(e.id) - e.esperado);
  const algumaDif = etapas.some((e) => ok[e.id] && cont(e.id) !== e.esperado);
  const faltando = comRecibo.filter((m) => !recibos.includes(m.id));
  const precisaObs = algumaDif || faltando.length > 0;

  const concluir = () => {
    const r = run((s) => registrarConferencia(s, { contaId: caixaId, data, hoje: HOJE, usuarioId: u.id, dinheiroCents: cont("dinheiro"), cartaoCents: cont("cartao"), pixCents: cont("pix"), recibosConferidos: recibos, observacao: obs, linhas: Object.entries(linhas).map(([movimentoId, l]) => ({ movimentoId, texto: l.texto, dataPagamento: l.dataPagamento || undefined })) }));
    onMsg(r.ok ? "Envelope conferido e registrado." : r.erro, r.ok);
    if (r.ok) reiniciar(data);
  };

  if (!u.pode("conferir_envelopes")) return null;
  return (
    <Card title="Conferir o envelope" action={diaFixo ? undefined : <Chips small label="Dia" value={data} onChange={reiniciar} options={dias.map((d) => ({ id: d, label: d === HOJE ? `Hoje (${dm(d)})` : dm(d) }))} />}>
      <div className="space-y-4">
        {dono === u.id && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Este é o seu próprio caixa. A conferência precisa ser feita por outra pessoa.</p>}
        {nota && nota.texto && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900"><strong>Recado de {nomeFunc(state, nota.porId)}:</strong> {nota.texto}</p>}
        {feita && (
          <p className={`rounded-lg px-3 py-2 text-sm ${feita.diferencaCents === 0 && feita.recibosFaltando.length === 0 ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            Já conferido por {nomeFunc(state, feita.porId)} em {dm(feita.em)}: {feita.diferencaCents === 0 && feita.recibosFaltando.length === 0 ? "tudo bateu." : `diferença de ${brl(Math.abs(feita.diferencaCents))}${feita.recibosFaltando.length ? `, ${feita.recibosFaltando.length} recibo(s) faltando` : ""}.`}{feita.observacao ? ` “${feita.observacao}”` : ""} Você pode conferir de novo abaixo.
          </p>
        )}
        <ol className="space-y-3">
          {etapas.map((e, i) => {
            const feito = !!ok[e.id], emCurso = passo === e.id;
            const dif = difs[i];
            return (
              <li key={e.id} className={`rounded-2xl border p-3 ${emCurso ? "border-orange-300 bg-orange-50/50" : "border-slate-200 bg-white"}`}>
                <div className="flex items-center gap-3">
                  <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${feito ? (dif === 0 ? "bg-emerald-500 text-white" : "bg-amber-500 text-white") : emCurso ? "bg-orange-500 text-white" : "bg-slate-200 text-slate-600"}`}>{feito ? <Icone nome="check-circle" className="h-4 w-4" /> : i + 1}</span>
                  <p className="flex-1 text-sm font-semibold text-slate-800">Conferir {e.titulo.toLowerCase()} <span className="font-normal text-slate-500">· deve ter {brl(e.esperado)}</span></p>
                  {feito && <span className={`text-sm tabular-nums ${dif === 0 ? "text-emerald-700" : "text-amber-700"}`}>{dif === 0 ? "bateu" : `${dif > 0 ? "+" : "−"} ${brl(Math.abs(dif))}`}</span>}
                </div>
                {emCurso && (
                  <div className="mt-3 space-y-3 pl-9">
                    <p className="text-xs text-slate-500">{e.dica}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Dinheiro className={`${inputCls} !w-36`} aria-label={`${e.titulo} no envelope`} value={contado[e.id]} onChange={(ev) => setContado({ ...contado, [e.id]: ev.target.value })} />
                      <button type="button" className={btn2Cls} onClick={() => setContado({ ...contado, [e.id]: toInput(e.esperado) || "0" })}>Tem {brl(e.esperado)}</button>
                    </div>
                    {e.id === "pix" && pixLinhas.length > 0 && (
                      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-xs font-semibold text-slate-600">Algum Pix foi pago em outro dia? Marque a data real e anote.</p>
                        <ul className="space-y-2">
                          {pixLinhas.map((l) => (
                            <li key={l.id} className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="min-w-40 flex-1"><strong>{l.alunoNome}</strong> <span className="tabular-nums">{brl(l.valorCents)}</span></span>
                              <input type="date" aria-label={`Pix de ${l.alunoNome} foi pago em`} max={data} className={`${inputCls} !w-40 !py-1.5`} value={linhas[l.id]?.dataPagamento ?? ""} onChange={(ev) => setLinhas({ ...linhas, [l.id]: { texto: linhas[l.id]?.texto ?? "", dataPagamento: ev.target.value } })} />
                              <input aria-label={`Observação do Pix de ${l.alunoNome}`} className={`${inputCls} !w-52 !py-1.5`} placeholder="Observação" value={linhas[l.id]?.texto ?? ""} onChange={(ev) => setLinhas({ ...linhas, [l.id]: { dataPagamento: linhas[l.id]?.dataPagamento ?? "", texto: ev.target.value } })} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <button type="button" className={btnCls} disabled={contado[e.id] === ""} onClick={() => setOk({ ...ok, [e.id]: true })}>{e.titulo} conferido</button>
                  </div>
                )}
              </li>
            );
          })}
          {comRecibo.length > 0 && (
            <li className={`rounded-2xl border p-3 ${passo === "recibos" ? "border-orange-300 bg-orange-50/50" : "border-slate-200 bg-white"}`}>
              <div className="flex items-center gap-3">
                <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${ok.recibos ? (faltando.length === 0 ? "bg-emerald-500 text-white" : "bg-amber-500 text-white") : passo === "recibos" ? "bg-orange-500 text-white" : "bg-slate-200 text-slate-600"}`}>{ok.recibos ? <Icone nome="check-circle" className="h-4 w-4" /> : 4}</span>
                <p className="flex-1 text-sm font-semibold text-slate-800">Conferir os recibos das despesas</p>
                {ok.recibos && <span className={`text-sm ${faltando.length === 0 ? "text-emerald-700" : "text-amber-700"}`}>{faltando.length === 0 ? "todos no envelope" : `${faltando.length} faltando`}</span>}
              </div>
              {passo === "recibos" && (
                <div className="mt-3 space-y-3 pl-9">
                  <p className="text-xs text-slate-500">Marque os recibos que você achou no envelope.</p>
                  <ul className="space-y-1.5 text-sm">
                    {comRecibo.map((m) => (
                      <li key={m.id}><label className="flex items-center gap-2"><input type="checkbox" checked={recibos.includes(m.id)} onChange={(ev) => setRecibos(ev.target.checked ? [...recibos, m.id] : recibos.filter((x) => x !== m.id))} /> {m.descricao} <span className="text-xs text-slate-500">· {nomeDaCategoria(state, m.categoria)}</span> <strong className="ml-auto tabular-nums">{brl(m.valorCents)}</strong></label></li>
                    ))}
                  </ul>
                  <button type="button" className={btnCls} onClick={() => setOk({ ...ok, recibos: true })}>Recibos conferidos</button>
                </div>
              )}
            </li>
          )}
        </ol>
        {esp.despesas.some((m) => !m.comprovante) && <p className="text-xs text-slate-500">{esp.despesas.filter((m) => !m.comprovante).length} despesa(s) foram lançadas sem recibo e não entram na conferência dos recibos.</p>}

        {passo === "fim" && (
          <div className="space-y-3 rounded-2xl bg-slate-50 p-4">
            <p className={`text-sm font-semibold ${precisaObs ? "text-amber-800" : "text-emerald-700"}`}>{precisaObs ? "Há diferença ou recibo faltando. Explique para registrar." : "Tudo bateu."}</p>
            {precisaObs && <input className={inputCls} placeholder="O que aconteceu? (obrigatório)" value={obs} onChange={(e) => setObs(e.target.value)} aria-label="Explicação da diferença" />}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={btnCls} disabled={dono === u.id || (precisaObs && !obs.trim())} onClick={concluir}>Concluir conferência</button>
              <button type="button" className={btn2Cls} onClick={() => reiniciar(data)}>Recomeçar</button>
              <Badge tom={precisaObs ? "media" : "ok"}>{precisaObs ? "com diferença" : "sem diferença"}</Badge>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
