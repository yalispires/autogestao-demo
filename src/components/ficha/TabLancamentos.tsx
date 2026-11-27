"use client";
import { matriculaEmAberto } from "@/domain/types";
import { nomeDaLinha, precoDaLinha } from "@/domain/linhas";
import { itemDaLinha } from "@/domain/linhas";
import { Fragment, useState } from "react";
import { Banknote, CreditCard, FileSignature, Zap } from "lucide-react";
import { Icone } from "@/components/Icone";
import { Badge } from "@/components/ui";
import { concluirProcesso, podeConcluir } from "@/domain/processo";
import { abertoRecebivel, confirmarMovimento, pendenteDe, rejeitarMovimento } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { Aluno, FormaPagamento, Recebivel } from "@/domain/types";
import { janelaImpressao, esc, NOTA_MODELO } from "@/lib/impressao";
import { brl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, useIrPara, useStore } from "@/components/fase2/store";
import { ReceberPanel, data, useUsuarioAtual } from "@/components/fase3/shared";
import { Anotacoes } from "./Anotacoes";

const NOME_FORMA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };
const ICONE_FORMA = { dinheiro: Banknote, pix: Zap, cartao: CreditCard, boleto: FileSignature, promissoria: FileSignature } as const;
type Situacao = "quitado" | "aguardando" | "atrasado" | "hoje" | "avencer" | "renegociada";
const COR: Record<Situacao, string> = {
  quitado: "bg-emerald-100/70", aguardando: "bg-[#f1fbd8]", atrasado: "bg-red-100/80", hoje: "bg-amber-100/80",
  avencer: "bg-white", renegociada: "bg-slate-50 text-slate-400",
};
const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-300";

/** Lançamentos do aluno: todas as cobranças, com cores por situação, totais e atalhos (cobrança, renegociação, contrato, concluir processo). */
export function TabLancamentos({ aluno, destaque, onIr, onQuitar }: { aluno: Aluno; /** venda recém-registrada */ destaque?: string; onIr: (aba: "contratado" | "pratica") => void; onQuitar: (recebiveisIds: string[]) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const [sel, setSel] = useState<string[] | null>(null); // null = fora do modo de seleção
  const [receber, setReceber] = useState<string | null>(null);
  const [ver, setVer] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  const recs = state.fin.recebiveis.filter((r) => r.alunoId === aluno.id).sort((a, b) => a.vendaId.localeCompare(b.vendaId) || a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id));
  const totalPorVenda = (v: string) => recs.filter((r) => r.vendaId === v).length;
  /** Quanto da parcela ainda pode ser recebido (sem o que já aguarda baixa). */
  const aReceber = (r: Recebivel) => (r.substituidoPor || r.cancelado ? 0 : Math.max(0, abertoRecebivel(r) - pendenteDe(state, r.id)));
  const pendentesDe = (id: string) => state.fin.movimentos.filter((m) => m.recebivelId === id && !m.confirmado && !m.rejeitado);
  const situacao = (r: Recebivel): Situacao => r.substituidoPor || r.cancelado ? "renegociada" : abertoRecebivel(r) === 0 ? "quitado" : aReceber(r) === 0 ? "aguardando" : r.vencimento < HOJE ? "atrasado" : r.vencimento === HOJE ? "hoje" : "avencer";
  const movsDe = (id: string) => state.fin.movimentos.filter((m) => m.recebivelId === id && m.confirmado).sort((a, b) => b.data.localeCompare(a.data));
  const abertas = recs.reduce((a, r) => a + aReceber(r), 0);
  const aguardando = recs.filter((r) => situacao(r) !== "renegociada").reduce((a, r) => a + Math.min(abertoRecebivel(r), pendenteDe(state, r.id)), 0);
  const quitadas = recs.reduce((a, r) => a + r.pagoCents, 0);
  const vencidas = recs.filter((r) => situacao(r) === "atrasado");
  const venc$ = vencidas.reduce((a, r) => a + aReceber(r), 0);
  const selecionaveis = recs.filter((r) => aReceber(r) > 0);
  const marcadas = selecionaveis.filter((r) => sel?.includes(r.id));
  const marcadas$ = marcadas.reduce((a, r) => a + aReceber(r), 0);
  const podeBaixar = (contaId?: string) => u.pode("confirmar_recebimentos") || state.fin.contas.find((c) => c.id === contaId)?.donoId === u.id;
  const resolver = (id: string, caiu: boolean) => { const r = run((s) => (caiu ? confirmarMovimento(s, id, u.id) : rejeitarMovimento(s, id, u.id))); setMsg({ t: r.ok ? (caiu ? "Baixa feita." : "Marcado como não caiu: a parcela voltou a ficar em aberto.") : r.erro, ok: r.ok }); };
  const matricula = state.matriculas.find((m) => m.alunoId === aluno.id && matriculaEmAberto(m));
  const conclusao = podeConcluir(state, aluno.id);
  const fone = aluno.telefone.replace(/\D/g, "");

  const nomeVenda = (vendaId: string) => state.vendas.find((v) => v.id === vendaId)?.itens.map((l) => `${l.qtd}x ${itemDaLinha(state, l)?.nome ?? l.itemId}`).join(" · ") ?? "—";
  // promissória só do que ainda se deve: nunca de parcela paga ou renegociada
  const promissorias = recs.filter((r) => r.meio === "promissoria" && !r.substituidoPor && !r.cancelado && abertoRecebivel(r) > 0);
  const imprimirPromissorias = (lista: Recebivel[]) => {
    const endereco = aluno.endereco ? `${aluno.endereco.rua}, ${aluno.endereco.numero} — ${aluno.endereco.bairro}, ${aluno.endereco.cidade}/${aluno.endereco.uf}` : "";
    const folhas = lista.map((r) => {
      const daCompra = recs.filter((x) => x.vendaId === r.vendaId && x.meio === "promissoria" && !x.substituidoPor && !x.cancelado);
      return `<section style="border:1px solid #555;border-radius:6px;padding:14px 18px;margin-bottom:16px;page-break-inside:avoid"><h1>Nota promissória ${daCompra.indexOf(r) + 1}/${daCompra.length}</h1><p>Vencimento: <strong>${esc(data(r.vencimento))}</strong> · Valor: <strong>${esc(brl(abertoRecebivel(r)))}</strong></p><p>Pagarei por esta única via de nota promissória à autoescola, ou à sua ordem, o valor acima, na data de vencimento.</p><p>Devedor: <strong>${esc(aluno.nome)}</strong> — CPF ${esc(aluno.cpf)}${endereco ? `<br>Endereço: ${esc(endereco)}` : ""}<br>Referente à compra ${esc(r.vendaId)}: ${esc(nomeVenda(r.vendaId))}</p><p style="margin-top:36px">______________________________<br>Assinatura do devedor</p></section>`;
    }).join("");
    janelaImpressao(`Promissórias — ${aluno.nome}`, folhas + NOTA_MODELO);
  };
  const cobranca = `Olá, ${aluno.nome.split(" ")[0]}. Identificamos ${vencidas.length} parcela(s) vencida(s), somando ${brl(venc$)}. Podemos ajudar a regularizar?`;

  const nova = destaque ? state.vendas.find((v) => v.id === destaque && v.alunoId === aluno.id) : undefined;
  const daNova = nova ? recs.filter((r) => r.vendaId === nova.id && situacao(r) !== "renegociada") : [];
  const pagoNova = daNova.reduce((a, r) => a + r.pagoCents, 0);
  const aguardaNova = daNova.reduce((a, r) => a + Math.min(abertoRecebivel(r), pendenteDe(state, r.id)), 0);
  const saldoNova = daNova.reduce((a, r) => a + aReceber(r), 0);

  return (
    <div className="space-y-4">
      {nova && (
        <section aria-label="Venda recém-registrada" className="space-y-3 rounded-2xl border-2 border-orange-500 bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900">Venda {nova.id} registrada em {data(nova.criadaEm)}</h3>
            <p className="text-sm text-slate-600">Contratado: <strong className="text-slate-900 tabular-nums">{brl(nova.comercialCents + nova.taxasCents)}</strong></p>
          </div>
          <ul className="space-y-0.5 text-sm">{nova.itens.map((l) => <li key={l.itemId} className="flex flex-wrap justify-between gap-2"><span>{l.qtd > 1 ? `${l.qtd}x ` : ""}{nomeDaLinha(state, l)}</span><span className="tabular-nums">{brl(precoDaLinha(state, l))}</span></li>)}</ul>
          <dl className="grid grid-cols-3 gap-3 border-t border-slate-200 pt-2 text-sm">
            <div><dt className="text-xs text-slate-600">Pago e confirmado</dt><dd className="font-bold tabular-nums text-emerald-800">{brl(pagoNova)}</dd></div>
            <div><dt className="text-xs text-slate-600">Aguardando baixa</dt><dd className="font-bold tabular-nums">{brl(aguardaNova)}</dd></div>
            <div><dt className="text-xs text-slate-600">Saldo a receber</dt><dd className="font-bold tabular-nums">{brl(saldoNova)}</dd></div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn2Cls} onClick={() => onIr("contratado")}>Ver aulas contratadas</button>
            <button type="button" className={btn2Cls} onClick={() => onIr("pratica")}>Agendar aula</button>
            {state.fin.contratos.some((c) => c.matriculaId === nova.matriculaId && nova.matriculaId) && <button type="button" className={btn2Cls} onClick={() => irPara("contratos", `contrato:${state.fin.contratos.find((c) => c.matriculaId === nova.matriculaId)!.id}`)}>Abrir o contrato</button>}
            {daNova.some((r) => r.meio === "promissoria" && abertoRecebivel(r) > 0) && <button type="button" className={btn2Cls} onClick={() => imprimirPromissorias(daNova.filter((r) => r.meio === "promissoria" && abertoRecebivel(r) > 0))}>Imprimir promissórias desta venda</button>}
            {pagoNova > 0 && <button type="button" className={btn2Cls} onClick={() => setMsg({ t: "O modelo do recibo ainda será configurado.", ok: true })}>Recibo</button>}
          </div>
          <p className="text-xs text-slate-600">As parcelas desta venda estão contornadas na lista abaixo.</p>
        </section>
      )}
      <div className="overflow-hidden rounded-2xl bg-slate-800 shadow-lg ring-1 ring-slate-900/10">
        <p className="px-4 py-2.5 text-center text-sm font-semibold text-white">Lançamentos do aluno</p>
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-slate-700"><tr>{sel && <th className={th}><span className="sr-only">Selecionar</span></th>}{["Pgto.", "Nº", "Parcela", "Em aberto", "Lançamento", "Tipo", "Vencimento", "Pagamento", "Referente", "Documento", "Ação"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {recs.length === 0 && <tr><td colSpan={sel ? 12 : 11} className="px-3 py-8 text-center text-slate-400">Nenhum lançamento. Compre um serviço na aba “Comprar serviços”.</td></tr>}
              {recs.map((r, idx) => {
                const sit = situacao(r);
                const Forma = ICONE_FORMA[r.meio];
                const pagoEm = movsDe(r.id)[0]?.data;
                const venda = state.vendas.find((v) => v.id === r.vendaId);
                const nUm = recs.slice(0, idx).filter((x) => x.vendaId === r.vendaId).length + 1;
                const livre = abertoRecebivel(r);
                return (
                  <Fragment key={r.id}>
                    <tr data-venda={r.vendaId} className={`border-b border-slate-100 ${COR[sit]} ${r.vendaId === destaque ? "outline-2 -outline-offset-2 outline-orange-500" : ""}`}>
                      {sel && <td className="px-2 py-2">{aReceber(r) > 0 && <input type="checkbox" className="h-4 w-4 accent-orange-600" aria-label={`Selecionar ${r.descricao}, vencimento ${data(r.vencimento)}`} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} />}</td>}
                      <td className="px-2 py-2"><Forma className="h-4 w-4 text-slate-500" aria-label={NOME_FORMA[r.meio]} /></td>
                      <td className="px-2 py-2 tabular-nums">{nUm}/{totalPorVenda(r.vendaId)}</td>
                      <td className="px-2 py-2 font-medium tabular-nums">{brl(r.valorCents)}</td>
                      <td className="px-2 py-2 font-bold tabular-nums">{sit === "renegociada" ? "—" : brl(livre)}</td>
                      <td className="whitespace-nowrap px-2 py-2">{venda ? data(venda.criadaEm) : "—"}</td>
                      <td className="px-2 py-2 text-xs">{NOME_FORMA[r.meio]}{r.descricao.startsWith("Entrada") ? " · entrada" : ""}</td>
                      <td className="whitespace-nowrap px-2 py-2 font-semibold">{data(r.vencimento)}{sit === "atrasado" && <span className="block text-[10px] font-bold uppercase text-red-600">atrasado</span>}{sit === "hoje" && <span className="block text-[10px] font-bold uppercase text-amber-700">vence hoje</span>}{sit === "renegociada" && <span className="block text-[10px] uppercase">renegociada</span>}{sit === "aguardando" && <span className="block text-[10px] font-bold uppercase text-lime-800">aguardando baixa</span>}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs">{pagoEm ? data(pagoEm) : r.pagoCents > 0 ? "parcial" : "—"}</td>
                      <td className="px-2 py-2"><button type="button" className="text-xs font-medium text-orange-700 underline" onClick={() => setVer(ver === r.id ? null : r.id)}>Visualizar</button></td>
                      <td className="px-2 py-2 text-xs">{sit === "quitado"
                        ? <button type="button" className={`${btn2Cls} !px-2 !py-1 !text-xs`} aria-label={`Recibo: ${r.descricao}`} onClick={() => setMsg({ t: "O modelo do recibo ainda será configurado.", ok: true })}>Recibo</button>
                        : r.meio === "promissoria" && sit !== "renegociada"
                          ? <button type="button" className={`${btn2Cls} !px-2 !py-1 !text-xs`} aria-label={`Imprimir esta promissória: ${r.descricao}`} onClick={() => imprimirPromissorias([r])}>Imprimir esta</button>
                          : r.descricao}</td>
                      <td className="px-2 py-2">
                        {pendentesDe(r.id).map((m) => (
                          <div key={m.id} className="mb-1 min-w-[10rem] text-xs text-lime-900">
                            <span className="block font-semibold">{brl(m.valorCents)} aguardando baixa</span>
                            <span className="block text-[11px] text-slate-600">{m.baixaPrevista ? `Baixa automática em ${data(m.baixaPrevista)}` : "Depende de conferência"}</span>
                            {podeBaixar(m.contaDestinoId) && <span className="mt-1 flex flex-wrap gap-1"><button type="button" className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => resolver(m.id, true)}>Dar baixa</button>{u.pode("confirmar_recebimentos") && <button type="button" className="px-1 text-xs text-red-700 underline" onClick={() => resolver(m.id, false)}>Não caiu</button>}</span>}
                          </div>
                        ))}
                        {aReceber(r) > 0 && <button type="button" className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => setReceber(receber === r.id ? null : r.id)}>Receber</button>}
                        {sit === "quitado" && <Badge tom="ok">quitado</Badge>}
                      </td>
                    </tr>
                    {ver === r.id && <tr><td colSpan={sel ? 12 : 11} className="bg-slate-50 px-4 py-2 text-xs text-slate-600">Compra {r.vendaId}: {nomeVenda(r.vendaId)} · {r.descricao}</td></tr>}
                    {receber === r.id && <tr><td colSpan={sel ? 12 : 11} className="bg-white px-3 py-2"><ReceberPanel r={r} onDone={() => setReceber(null)} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid grid-cols-1 gap-px bg-slate-600 text-xs font-bold text-white sm:grid-cols-3">
          <p className="bg-slate-800 px-4 py-2.5">Total de parcelas ABERTAS: <span className="tabular-nums">{brl(abertas)}</span></p>
          <p className="bg-slate-800 px-4 py-2.5">AGUARDANDO BAIXA: <span className="tabular-nums">{brl(aguardando)}</span></p>
          <p className="bg-slate-800 px-4 py-2.5">Total de parcelas QUITADAS: <span className="tabular-nums">{brl(quitadas)}</span></p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600" aria-label="Legenda das cores">
        {([["avencer", "A vencer"], ["atrasado", "Atrasado"], ["hoje", "Vence hoje"], ["aguardando", "Aguardando baixa"], ["quitado", "Quitado"]] as const).map(([k, n]) => <span key={k} className="flex items-center gap-1.5"><span className={`h-3.5 w-3.5 rounded border border-slate-300 ${COR[k]}`} />{n}</span>)}
        <span className="text-slate-400">· O “Em aberto” é o valor da parcela menos o que já foi pago (sem juros: a política de juros ainda está pendente).</span>
      </div>

      {sel && (
        <div className="sticky bottom-24 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-300 bg-orange-50 px-4 py-3 shadow-md">
          <p className="text-sm text-slate-800" role="status">{marcadas.length === 0 ? "Marque na tabela as parcelas que o aluno vai acertar." : <><strong>{marcadas.length}</strong> parcela(s) marcada(s): <strong className="tabular-nums">{brl(marcadas$)}</strong></>}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn2Cls} onClick={() => setSel(selecionaveis.map((r) => r.id))}>Marcar todas</button>
            <button type="button" className={btn2Cls} onClick={() => setSel(null)}>Cancelar</button>
            <button type="button" className={btnCls} disabled={marcadas.length === 0} onClick={() => onQuitar(marcadas.map((r) => r.id))}>Ir para o Caixa do aluno</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { n: "Imprimir todas as promissórias", ic: "pen", on: () => imprimirPromissorias(promissorias), off: promissorias.length === 0, dica: promissorias.length ? `Imprime de uma vez as ${promissorias.length} promissória(s) em aberto.` : "Não há promissória em aberto." },
          { n: "Quitar ou renegociar parcelas", ic: "receipt", on: () => setSel(vencidas.filter((r) => aReceber(r) > 0).map((r) => r.id)), off: selecionaveis.length === 0, dica: "Marque as parcelas em aberto e siga para o Caixa do aluno." },
          { n: "Enviar cobrança", ic: "message", on: () => window.open(`https://wa.me/55${fone}?text=${encodeURIComponent(cobranca)}`, "_blank", "noreferrer"), off: vencidas.length === 0, dica: "Abre o WhatsApp com a mensagem pronta (SMS ainda não existe)." },
          { n: "Contrato do aluno", ic: "file-signature", on: () => onIr("contratado"), off: false, dica: "Abre o contrato em Itens contratados." },
          { n: "Concluir processo", ic: "clipboard-check", on: () => { if (!matricula) return; const r = run((s) => concluirProcesso(s, matricula.id, HOJE)); setMsg({ t: r.ok ? "Processo concluído." : r.erro, ok: r.ok }); }, off: !matricula, dica: conclusao.ok ? "Tudo cumprido: pode concluir." : `Ainda falta: ${conclusao.faltam.join("; ")}` },
        ].map((b) => (
          <button key={b.n} type="button" disabled={b.off} title={b.dica} onClick={b.on} className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-4 text-center text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-300 hover:text-orange-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-100 text-orange-700"><Icone nome={b.ic} className="h-5 w-5" /></span>
            {b.n}
          </button>
        ))}
      </div>
      <Aviso msg={msg.t} ok={msg.ok} />

      <Anotacoes aluno={aluno} titulo="Histórico com o aluno" />
    </div>
  );
}
