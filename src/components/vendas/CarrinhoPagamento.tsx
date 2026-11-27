"use client";
// Pagamento como um carrinho: toca na forma e ela entra com o que falta; ajusta o valor se for só uma parte.
// O resumo ao lado mostra o total sendo coberto. Nada de perguntar "tem entrada?": o que é pago agora já é a entrada.
import { useRef, useState } from "react";
import { Banknote, CreditCard, FileSignature, ReceiptText, Trash2, Zap } from "lucide-react";
import { Dinheiro } from "@/components/Dinheiro";
import { Aviso, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { contasDeRecebimento, data, useUsuarioAtual } from "@/components/fase3/shared";
import { cartaoDoRecebimento } from "@/domain/finance";
import { entradaMinima, meioDoCartao, meiosDe, regraDeParcelamento } from "@/domain/meiosPagamento";
import type { LinhaNegociacao } from "@/domain/negociacao";
import { HOJE } from "@/domain/relogio";
import type { FormaPagamento } from "@/domain/types";
import { NOME_DA_FORMA, errosDaCondicao, parcelasDoSaldo, type PagoAgora, type ParaDepois } from "@/domain/vendaCompleta";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";

const ICONE = { dinheiro: Banknote, pix: Zap, cartao: CreditCard, promissoria: FileSignature, boleto: ReceiptText } as const;
const AGORA: FormaPagamento[] = ["dinheiro", "pix", "cartao"];
const ehAgora = (f: FormaPagamento) => AGORA.includes(f);
interface Item { id: number; forma: FormaPagamento; valor: string; mexido: boolean; modo: "debito" | "credito" | "parcelado"; vezes: number; parcelas: number; venc: string; entregue: string }

const rot = "mb-1 block text-xs font-medium text-slate-600";
const mini = (on: boolean) => `min-h-10 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-orange-600 ${on ? "border-orange-500 bg-orange-50 text-orange-900" : "border-slate-300 bg-white text-slate-700 hover:border-orange-300"}`;
const limpa = (v: string) => v.replace(/[^\d,]/g, "").slice(0, 10);

export function CarrinhoPagamento({ total, tipoProcesso, bloqueio, onConfirmar }: {
  total: number; tipoProcesso?: string; /** o que impede confirmar antes mesmo do pagamento (ex.: desconto acima da alçada) */ bloqueio?: string;
  /** devolve a mensagem de erro, ou null quando deu certo */ onConfirmar: (linhas: LinhaNegociacao[]) => string | null;
}) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const { contaPara } = contasDeRecebimento(state, u.id);
  const [itens, setItens] = useState<Item[]>([]);
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const travado = useRef(false);
  const proximo = useRef(1);

  const regra = regraDeParcelamento(state, tipoProcesso);
  const formas = (["dinheiro", "pix", "cartao", "promissoria", "boleto"] as FormaPagamento[]).filter((f) => (f === "promissoria" ? regra.maxPromissoria > 0 : f === "boleto" ? regra.maxBoleto > 0 : true));
  const valorDe = (i: Item) => parseBrl(i.valor);
  const coberto = itens.reduce((a, i) => a + valorDe(i), 0);
  const falta = total - coberto;

  const mudar = (id: number, p: Partial<Item>) => { setMsg(""); setItens((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i))); };
  const adicionar = (forma: FormaPagamento) => {
    setMsg("");
    if (falta <= 0) {
      // uma forma só, com o total que a própria tela colocou: tocar em outra é trocar de forma
      if (itens.length === 1 && !itens[0].mexido) { mudar(itens[0].id, { forma }); return; }
      setMsg("O total já está coberto. Diminua o valor de uma forma (ou remova) para sobrar e escolher outra.");
      return;
    }
    const id = proximo.current++;
    setItens((l) => [...l, { id, forma, valor: toInput(falta), mexido: false, modo: "credito", vezes: 2, parcelas: 1, venc: addDays(HOJE, 30), entregue: "" }]);
  };

  const cartaoDe = (i: Item) => ({ modo: i.modo === "debito" ? ("debito" as const) : ("credito" as const), parcelas: i.modo === "parcelado" ? i.vezes : 1 });
  const agora: PagoAgora[] = itens.filter((i) => ehAgora(i.forma)).map((i) => ({ forma: i.forma, valorCents: valorDe(i), contaId: contaPara(i.forma), ...(i.forma === "cartao" ? { cartao: cartaoDe(i) } : {}) }));
  const depois: ParaDepois[] = itens.filter((i) => !ehAgora(i.forma)).map((i) => ({ forma: i.forma, valorCents: valorDe(i), parcelas: i.parcelas, primeiroVencimento: i.venc }));
  const erros = bloqueio ? [bloqueio] : total <= 0 ? ["Não há valor a pagar."] : itens.length === 0 ? ["Escolha como o aluno vai pagar."] : falta > 0 ? [`Falta cobrir ${brl(falta)}.`] : errosDaCondicao(state, total, agora, depois, { tipoProcesso, hoje: HOJE, usuarioId: u.id });
  const naHora = (p: PagoAgora) => {
    if (p.forma === "dinheiro") return true;
    const r = meiosDe(state).baixa[p.forma === "cartao" ? meioDoCartao(p.cartao!) : "pix"];
    return r.modo === "automatica" && r.dias === 0;
  };
  const entrada = agora.reduce((a, p) => a + p.valorCents, 0);

  const confirmar = () => {
    if (travado.current) return;
    if (erros.length) { setMsg(erros[0]); return; }
    travado.current = true; setEnviando(true); setMsg("");
    const e = onConfirmar([
      ...agora.map((p) => ({ forma: p.forma, valorCents: p.valorCents, vencimento: HOJE, baixar: true, contaId: p.contaId, ...(p.cartao ? { cartao: p.cartao } : {}) })),
      ...depois.map((p) => ({ forma: p.forma, valorCents: p.valorCents, vencimento: p.primeiroVencimento, parcelas: p.parcelas })),
    ]);
    if (e) { setMsg(e); travado.current = false; setEnviando(false); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Como o aluno vai pagar?</h3>
        <div role="group" aria-label="Adicionar forma de pagamento" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {formas.map((f) => { const I = ICONE[f]; return (
            <button key={f} type="button" onClick={() => adicionar(f)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-slate-300 bg-white px-2 py-2 text-sm font-semibold text-slate-800 hover:border-orange-400 hover:text-orange-800 focus-visible:outline-2 focus-visible:outline-orange-600">
              <I className="h-5 w-5 text-orange-700" aria-hidden /> {NOME_DA_FORMA[f]}
            </button>); })}
        </div>
        {itens.length === 0 && <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-600">Toque na forma de pagamento. Ela entra com o valor que falta: se for só uma parte (a entrada, por exemplo), é só mudar o valor e tocar na próxima.</p>}
        <ul className="space-y-2">
          {itens.map((i, k) => {
            const I = ICONE[i.forma], nome = NOME_DA_FORMA[i.forma], repetido = itens.slice(0, k).filter((x) => x.forma === i.forma).length;
            const rotulo = repetido ? `${nome} ${repetido + 1}` : nome;
            const previa = !ehAgora(i.forma) && valorDe(i) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(i.venc) ? parcelasDoSaldo([{ forma: i.forma, valorCents: valorDe(i), parcelas: i.parcelas, primeiroVencimento: i.venc }]) : [];
            const acrescimo = i.forma === "cartao" ? cartaoDoRecebimento(state, valorDe(i), cartaoDe(i)).acrescimoCents : 0;
            return (
              <li key={i.id} aria-label={rotulo} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <p className="flex min-w-32 items-center gap-2 pb-2.5 text-sm font-bold"><I className="h-5 w-5 text-orange-700" aria-hidden /> {rotulo}<span className="text-xs font-normal text-slate-500">{ehAgora(i.forma) ? "paga agora" : "a prazo"}</span></p>
                  <label className="block"><span className="sr-only">Valor em {rotulo}</span><Dinheiro className={`${inputCls} !w-40 !text-base !font-bold`} inputMode="decimal" placeholder="0,00" aria-label={`Valor em ${rotulo}`} value={i.valor} onChange={(e) => mudar(i.id, { valor: limpa(e.target.value), mexido: true })} /></label>
                  {falta !== 0 && valorDe(i) + falta > 0 && <button type="button" className="pb-3 text-xs font-semibold text-orange-800 underline" onClick={() => mudar(i.id, { valor: toInput(valorDe(i) + falta), mexido: true })}>{falta > 0 ? "Colocar o que falta aqui" : "Tirar o que passou daqui"}</button>}
                  <button type="button" className="ml-auto rounded-lg p-2.5 text-slate-500 hover:bg-red-50 hover:text-red-700" aria-label={`Remover ${rotulo}`} onClick={() => { setMsg(""); setItens((l) => l.filter((x) => x.id !== i.id)); }}><Trash2 className="h-4 w-4" aria-hidden /></button>
                </div>
                {i.forma === "dinheiro" && (
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="block"><span className={rot}>Cliente entregou (opcional)</span><Dinheiro className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" aria-label="Valor entregue pelo cliente" value={i.entregue} onChange={(e) => mudar(i.id, { entregue: limpa(e.target.value) })} /></label>
                    {parseBrl(i.entregue) > 0 && <p role="status" className="pb-2.5 text-sm font-semibold">{parseBrl(i.entregue) >= valorDe(i) ? <>Troco: <span className="tabular-nums">{brl(parseBrl(i.entregue) - valorDe(i))}</span></> : <span className="text-red-700">Faltam {brl(valorDe(i) - parseBrl(i.entregue))}</span>}</p>}
                  </div>
                )}
                {i.forma === "cartao" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {([["debito", "Débito"], ["credito", "Crédito à vista"], ["parcelado", "Crédito parcelado"]] as const).map(([id, n]) => <button key={id} type="button" className={mini(i.modo === id)} aria-pressed={i.modo === id} onClick={() => mudar(i.id, { modo: id })}>{n}</button>)}
                    {i.modo === "parcelado" && <select className={`${inputCls} !w-24 !py-2`} aria-label="Parcelas no cartão" value={i.vezes} onChange={(e) => mudar(i.id, { vezes: Number(e.target.value) })}>{Array.from({ length: 11 }, (_, n) => n + 2).map((n) => <option key={n} value={n}>{n}x</option>)}</select>}
                    {acrescimo > 0 && <p className="w-full text-xs text-slate-700">Passar na maquininha <strong>{brl(valorDe(i) + acrescimo)}</strong> (a taxa é do aluno).</p>}
                  </div>
                )}
                {(i.forma === "pix" || i.forma === "cartao") && <p className={`text-xs ${naHora({ forma: i.forma, valorCents: 1, contaId: "", cartao: cartaoDe(i) }) ? "text-emerald-800" : "text-amber-900"}`}>{naHora({ forma: i.forma, valorCents: 1, contaId: "", cartao: cartaoDe(i) }) ? "Baixa na hora. Confira o comprovante antes de confirmar." : "Fica aguardando baixa: não libera aulas até a conferência."}</p>}
                {!ehAgora(i.forma) && (<>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="block"><span className={rot}>Em quantas vezes</span><select className={`${inputCls} !w-52`} aria-label={`Parcelas em ${rotulo}`} value={i.parcelas} onChange={(e) => mudar(i.id, { parcelas: Number(e.target.value) })}>
                      {Array.from({ length: Math.max(1, Math.min(36, i.forma === "boleto" ? regra.maxBoleto : regra.maxPromissoria)) }, (_, n) => n + 1).map((n) => <option key={n} value={n}>{n}x{valorDe(i) > 0 ? ` de ${brl(Math.floor(valorDe(i) / n))}` : ""}</option>)}
                    </select></label>
                    <label className="block"><span className={rot}>1º vencimento</span><input type="date" className={`${inputCls} !w-44`} min={u.pode("retroativo") ? undefined : HOJE} value={i.venc} onChange={(e) => mudar(i.id, { venc: e.target.value })} /></label>
                  </div>
                  {previa.length > 1 && <details className="text-xs text-slate-700"><summary className="cursor-pointer font-semibold">Ver as {previa.length} parcelas</summary><ul className="mt-1 max-h-40 overflow-y-auto">{previa.map((x) => <li key={x.descricao} className="flex justify-between gap-3 py-0.5"><span>{x.descricao} vence {data(x.vencimento)}</span><span className="tabular-nums">{brl(x.valorCents)}</span></li>)}</ul></details>}
                </>)}
              </li>
            );
          })}
        </ul>
      </div>

      <section aria-label="Resumo do pagamento" className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:sticky lg:top-20">
        <h3 className="text-sm font-bold text-slate-900">Resumo do pagamento</h3>
        <p className="flex justify-between gap-3 text-sm"><span>Total da compra</span><strong className="tabular-nums">{brl(total)}</strong></p>
        {itens.length > 0 && <ul className="space-y-1 border-t border-slate-300 pt-2 text-sm">{itens.map((i) => <li key={i.id} className="flex justify-between gap-3"><span>{NOME_DA_FORMA[i.forma]}{!ehAgora(i.forma) ? ` ${i.parcelas}x` : i.forma === "cartao" && i.modo === "parcelado" ? ` ${i.vezes}x no cartão` : ""}</span><span className="tabular-nums">{brl(valorDe(i))}</span></li>)}</ul>}
        {entrada > 0 && entrada < total && <p className="flex justify-between gap-3 border-t border-slate-300 pt-2 text-xs text-slate-600"><span>Entrada (pago agora)</span><span className="tabular-nums">{brl(entrada)}</span></p>}
        {depois.length > 0 && <p className={`rounded-lg px-2 py-1.5 text-xs ${entrada >= entradaMinima(regra, total) ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950"}`}>{entrada >= entradaMinima(regra, total) ? "O pagamento de agora já permite promissória e boleto." : (regra.entradaMinimaPct ?? 0) > 0 ? <>Para promissória ou boleto, pagar agora pelo menos <strong>{brl(entradaMinima(regra, total))}</strong> ({regra.entradaMinimaPct}%).</> : "Promissória e boleto precisam de algum pagamento agora."}</p>}
        <div className="h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden><div className={`h-full ${falta < 0 ? "bg-red-600" : falta === 0 && total > 0 ? "bg-emerald-600" : "bg-orange-500"}`} style={{ width: `${total > 0 ? Math.min(100, (coberto / total) * 100) : 0}%` }} /></div>
        <p role="status" className={`flex items-baseline justify-between gap-3 text-sm font-bold ${falta < 0 ? "text-red-700" : falta === 0 ? "text-emerald-800" : "text-amber-900"}`}>
          <span>{falta < 0 ? "Passou do total" : falta === 0 ? "Total coberto" : "Falta"}</span>{falta !== 0 && <span className="text-xl tabular-nums">{brl(Math.abs(falta))}</span>}
        </p>
        <button type="button" className={`${btnCls} w-full !py-3 !text-base`} disabled={enviando || total <= 0} onClick={confirmar}>{enviando ? "Registrando…" : "Confirmar pagamento"}</button>
        {erros.length > 0 && <p className="text-xs text-slate-700">Para confirmar: {erros[0]}</p>}
        <Aviso msg={msg} />
      </section>
    </div>
  );
}
