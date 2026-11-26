"use client";
import { Fragment, useState } from "react";
import { Banknote, CreditCard, FileSignature, Zap } from "lucide-react";
import { Icone } from "@/components/Icone";
import { Badge } from "@/components/ui";
import { concluirProcesso, podeConcluir } from "@/domain/processo";
import { abertoRecebivel } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { Aluno, FormaPagamento, Recebivel } from "@/domain/types";
import { imprimirTabela, janelaImpressao, esc, NOTA_MODELO } from "@/lib/impressao";
import { brl } from "@/lib/money";
import { Aviso, btn2Cls, useIrPara, useStore } from "@/components/fase2/store";
import { ReceberPanel, data, useUsuarioAtual } from "@/components/fase3/shared";
import { Anotacoes } from "./Anotacoes";

const NOME_FORMA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };
const ICONE_FORMA = { dinheiro: Banknote, pix: Zap, cartao: CreditCard, boleto: FileSignature, promissoria: FileSignature } as const;
type Situacao = "quitado" | "atrasado" | "hoje" | "avencer" | "renegociada";
const COR: Record<Situacao, string> = {
  quitado: "bg-emerald-100/70", atrasado: "bg-red-100/80", hoje: "bg-amber-100/80",
  avencer: "bg-white", renegociada: "bg-slate-50 text-slate-400",
};
const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-300";

/** Lançamentos do aluno: todas as cobranças, com cores por situação, totais e atalhos (cobrança, renegociação, contrato, concluir processo). */
export function TabLancamentos({ aluno, onIr }: { aluno: Aluno; onIr: (aba: "contratado") => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const [receber, setReceber] = useState<string | null>(null);
  const [ver, setVer] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  const recs = state.fin.recebiveis.filter((r) => r.alunoId === aluno.id).sort((a, b) => a.vendaId.localeCompare(b.vendaId) || a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id));
  const totalPorVenda = (v: string) => recs.filter((r) => r.vendaId === v).length;
  const situacao = (r: Recebivel): Situacao => r.substituidoPor || r.cancelado ? "renegociada" : abertoRecebivel(r) === 0 ? "quitado" : r.vencimento < HOJE ? "atrasado" : r.vencimento === HOJE ? "hoje" : "avencer";
  const movsDe = (id: string) => state.fin.movimentos.filter((m) => m.recebivelId === id && m.confirmado).sort((a, b) => b.data.localeCompare(a.data));
  const abertas = recs.filter((r) => situacao(r) !== "renegociada").reduce((a, r) => a + abertoRecebivel(r), 0);
  const quitadas = recs.reduce((a, r) => a + r.pagoCents, 0);
  const vencidas = recs.filter((r) => situacao(r) === "atrasado");
  const venc$ = vencidas.reduce((a, r) => a + abertoRecebivel(r), 0);
  const matricula = state.matriculas.find((m) => m.alunoId === aluno.id && m.status === "ativa");
  const conclusao = podeConcluir(state, aluno.id);
  const fone = aluno.telefone.replace(/\D/g, "");

  const nomeVenda = (vendaId: string) => state.vendas.find((v) => v.id === vendaId)?.itens.map((l) => `${l.qtd}x ${state.catalogo.find((c) => c.id === l.itemId)?.nome ?? l.itemId}`).join(" · ") ?? "—";
  const promissorias = (vendaId?: string) => recs.filter((r) => r.meio === "promissoria" && !r.substituidoPor && !r.cancelado && (!vendaId || r.vendaId === vendaId));

  const imprimirPromissorias = (vendaId: string) => {
    const l = promissorias(vendaId);
    imprimirTabela(`Promissórias — ${aluno.nome}`, ["Nº", "Vencimento", "Valor"], l.map((r, i) => [`${i + 1}/${l.length}`, data(r.vencimento), brl(r.valorCents)]), `<p>Devedor: <strong>${esc(aluno.nome)}</strong> — CPF ${esc(aluno.cpf)}</p><p class="assin">______________________________<br>Assinatura do devedor</p>${NOTA_MODELO}`);
  };
  const confissao = () => janelaImpressao("Confissão de dívida", `<h1>Confissão de dívida</h1><p>Eu, <strong>${esc(aluno.nome)}</strong>, CPF ${esc(aluno.cpf)}, reconheço dever à autoescola o valor de <strong>${esc(brl(venc$))}</strong>, referente às parcelas vencidas abaixo:</p><ul>${vencidas.map((r) => `<li>${esc(r.descricao)} — venc. ${esc(data(r.vencimento))} — ${esc(brl(abertoRecebivel(r)))}</li>`).join("")}</ul><p class="assin">______________________________<br>Assinatura do devedor</p>${NOTA_MODELO}`);
  const cobranca = `Olá, ${aluno.nome.split(" ")[0]}. Identificamos ${vencidas.length} parcela(s) vencida(s), somando ${brl(venc$)}. Podemos ajudar a regularizar?`;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl bg-slate-800 shadow-lg ring-1 ring-slate-900/10">
        <p className="px-4 py-2.5 text-center text-sm font-semibold text-white">Lançamentos do aluno</p>
        <div className="overflow-x-auto bg-white">
          <table className="w-full min-w-[56rem] text-sm">
            <thead className="bg-slate-700"><tr>{["Pgto.", "Nº", "Parcela", "Em aberto", "Lançamento", "Tipo", "Vencimento", "Pagamento", "Referente", "Documento", "Ação"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>
              {recs.length === 0 && <tr><td colSpan={11} className="px-3 py-8 text-center text-slate-400">Nenhum lançamento. Compre um serviço na aba “Comprar serviços”.</td></tr>}
              {recs.map((r, idx) => {
                const sit = situacao(r);
                const Forma = ICONE_FORMA[r.meio];
                const pagoEm = movsDe(r.id)[0]?.data;
                const venda = state.vendas.find((v) => v.id === r.vendaId);
                const nUm = recs.slice(0, idx).filter((x) => x.vendaId === r.vendaId).length + 1;
                const livre = abertoRecebivel(r);
                return (
                  <Fragment key={r.id}>
                    <tr className={`border-b border-slate-100 ${COR[sit]}`}>
                      <td className="px-2 py-2"><Forma className="h-4 w-4 text-slate-500" aria-label={NOME_FORMA[r.meio]} /></td>
                      <td className="px-2 py-2 tabular-nums">{nUm}/{totalPorVenda(r.vendaId)}</td>
                      <td className="px-2 py-2 font-medium tabular-nums">{brl(r.valorCents)}</td>
                      <td className="px-2 py-2 font-bold tabular-nums">{sit === "renegociada" ? "—" : brl(livre)}</td>
                      <td className="whitespace-nowrap px-2 py-2">{venda ? data(venda.criadaEm) : "—"}</td>
                      <td className="px-2 py-2 text-xs">{NOME_FORMA[r.meio]}{r.descricao.startsWith("Entrada") ? " · entrada" : ""}</td>
                      <td className="whitespace-nowrap px-2 py-2 font-semibold">{data(r.vencimento)}{sit === "atrasado" && <span className="block text-[10px] font-bold uppercase text-red-600">atrasado</span>}{sit === "hoje" && <span className="block text-[10px] font-bold uppercase text-amber-700">vence hoje</span>}{sit === "renegociada" && <span className="block text-[10px] uppercase">renegociada</span>}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-xs">{pagoEm ? data(pagoEm) : r.pagoCents > 0 ? "parcial" : "—"}</td>
                      <td className="px-2 py-2"><button type="button" className="text-xs font-medium text-orange-700 underline" onClick={() => setVer(ver === r.id ? null : r.id)}>Visualizar</button></td>
                      <td className="px-2 py-2 text-xs">{r.meio === "promissoria" && sit !== "renegociada"
                        ? <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => imprimirPromissorias(r.vendaId)}>Imprimir promissórias</button>
                        : r.descricao}</td>
                      <td className="px-2 py-2">{sit !== "quitado" && sit !== "renegociada" && <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => setReceber(receber === r.id ? null : r.id)}>Receber</button>}{sit === "quitado" && <Badge tom="ok">quitado</Badge>}</td>
                    </tr>
                    {ver === r.id && <tr><td colSpan={11} className="bg-slate-50 px-4 py-2 text-xs text-slate-600">Compra {r.vendaId}: {nomeVenda(r.vendaId)} · {r.descricao}</td></tr>}
                    {receber === r.id && <tr><td colSpan={11} className="bg-white px-3 py-2"><ReceberPanel r={r} onDone={() => setReceber(null)} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid grid-cols-2 gap-px bg-slate-600 text-xs font-bold text-white">
          <p className="bg-slate-800 px-4 py-2.5">Total de parcelas ABERTAS: <span className="tabular-nums">{brl(abertas)}</span></p>
          <p className="bg-slate-800 px-4 py-2.5">Total de parcelas QUITADAS: <span className="tabular-nums">{brl(quitadas)}</span></p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600" aria-label="Legenda das cores">
        {([["avencer", "A vencer"], ["atrasado", "Atrasado"], ["hoje", "Vence hoje"], ["quitado", "Quitado"]] as const).map(([k, n]) => <span key={k} className="flex items-center gap-1.5"><span className={`h-3.5 w-3.5 rounded border border-slate-300 ${COR[k]}`} />{n}</span>)}
        <span className="text-slate-400">· O “Em aberto” é o valor da parcela menos o que já foi pago (sem juros: a política de juros ainda está pendente).</span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { n: "Confissão de dívida", ic: "pen", on: confissao, off: vencidas.length === 0, dica: "Imprime o documento com as parcelas vencidas." },
          { n: "Renegociar parcelas", ic: "receipt", on: () => irPara("financeiro", "financeiro:receber:vencida:"), off: !u.gerencia, dica: "Só gerente/gestor (tela Financeiro → A receber)." },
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
