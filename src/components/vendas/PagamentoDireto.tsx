"use client";
// Pagamento da venda numa tela só: o valor a receber agora já vem com o total; o que sobrar vira parcelas ali mesmo.
import { useRef, useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Aviso, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { contasDeRecebimento, data, useUsuarioAtual } from "@/components/fase3/shared";
import { cartaoDoRecebimento } from "@/domain/finance";
import { meioDoCartao, meiosDe, regraDeParcelamento } from "@/domain/meiosPagamento";
import { HOJE } from "@/domain/relogio";
import type { FormaPagamento } from "@/domain/types";
import { NOME_DA_FORMA, errosDaCondicao, parcelasDoSaldo, type PagoAgora, type ParaDepois } from "@/domain/vendaCompleta";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";

type FormaAgora = "dinheiro" | "pix" | "cartao";
interface Parte { id: number; forma?: FormaAgora; valor: string; conta?: string; modo: "debito" | "credito" | "parcelado"; vezes: number; entregue: string }
interface Depois { id: number; forma?: FormaPagamento; valor: string; parcelas: number; venc: string }
const novaParte = (id: number): Parte => ({ id, valor: "", modo: "credito", vezes: 2, entregue: "" });

const rot = "mb-1 block text-xs font-medium text-slate-600";
const opc = (on: boolean) => `min-h-11 rounded-xl border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-orange-600 ${on ? "border-transparent bg-orange-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-orange-300 hover:text-orange-800"}`;
const atalho = (on: boolean) => `min-h-10 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-orange-600 ${on ? "border-orange-500 bg-orange-50 text-orange-900" : "border-slate-300 bg-white text-slate-700 hover:border-orange-300"}`;
const limpa = (v: string) => v.replace(/[^\d,]/g, "").slice(0, 10);

export function PagamentoDireto({ total, tipoProcesso, bloqueio, rotuloConfirmar = "Confirmar venda", onConfirmar }: {
  total: number; tipoProcesso?: string;
  /** o que falta fora do pagamento (quem vendeu, composição...) */ bloqueio?: string;
  rotuloConfirmar?: string;
  /** devolve a mensagem de erro, ou null quando a venda foi registrada */
  onConfirmar: (agora: PagoAgora[], depois: ParaDepois[]) => string | null;
}) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const { contas, contaPara } = contasDeRecebimento(state, u.id);
  const [modo, setModo] = useState<"integral" | "sem" | "manual">("integral");
  const [partes, setPartes] = useState<Parte[]>([novaParte(1)]);
  const [depois, setDepois] = useState<Depois[]>([{ id: 1, valor: "", parcelas: 1, venc: addDays(HOJE, 30) }]);
  const [msg, setMsg] = useState("");
  const [enviando, setEnviando] = useState(false);
  const travado = useRef(false);

  // a primeira parte acompanha o total enquanto estiver em "valor integral"
  const outras = partes.slice(1).reduce((a, p) => a + parseBrl(p.valor), 0);
  const valorDa = (p: Parte, i: number) => (i > 0 ? parseBrl(p.valor) : modo === "integral" ? Math.max(0, total - outras) : modo === "sem" ? 0 : parseBrl(p.valor));
  const usadas = modo === "sem" ? [] : partes.map((p, i) => ({ p, valor: valorDa(p, i) })).filter((x) => x.valor > 0 || x.p.forma);
  const informado = usadas.reduce((a, x) => a + x.valor, 0);
  const saldo = Math.max(0, total - informado);

  const contaDe = (p: Parte) => p.conta ?? (p.forma ? contaPara(p.forma) : "");
  const cartaoDe = (p: Parte) => ({ modo: p.modo === "debito" ? ("debito" as const) : ("credito" as const), parcelas: p.modo === "parcelado" ? p.vezes : 1 });
  const agora: PagoAgora[] = usadas.map((x) => ({ forma: (x.p.forma ?? "") as FormaPagamento, valorCents: x.valor, contaId: contaDe(x.p), ...(x.p.forma === "cartao" ? { cartao: cartaoDe(x.p) } : {}) }));
  const restoDe = depois.slice(1).reduce((a, d) => a + parseBrl(d.valor), 0);
  const paraDepois: ParaDepois[] = saldo > 0 ? depois.map((d, i) => ({ forma: (d.forma ?? "") as FormaPagamento, valorCents: i === 0 ? Math.max(0, saldo - restoDe) : parseBrl(d.valor), parcelas: d.parcelas, primeiroVencimento: d.venc })) : [];
  const erros = total > 0 ? errosDaCondicao(state, total, agora, paraDepois, { tipoProcesso, hoje: HOJE, usuarioId: u.id }) : ["Monte a venda para ver o pagamento."];
  const impedimento = bloqueio ?? erros[0];

  const baixaNaHora = (p: PagoAgora) => {
    if (p.forma === "dinheiro") return true;
    if (p.forma !== "pix" && p.forma !== "cartao") return false;
    const r = meiosDe(state).baixa[p.forma === "cartao" ? meioDoCartao(p.cartao!) : "pix"];
    return r.modo === "automatica" && r.dias === 0;
  };
  const confirmados = agora.filter(baixaNaHora).reduce((a, p) => a + p.valorCents, 0);
  const aguardando = agora.filter((p) => p.forma && !baixaNaHora(p)).reduce((a, p) => a + p.valorCents, 0); // sem forma escolhida ainda não é nem confirmado nem pendente
  const regra = regraDeParcelamento(state, tipoProcesso);
  const previa = saldo > 0 ? parcelasDoSaldo(paraDepois.filter((p) => p.forma && p.valorCents > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.primeiroVencimento))) : [];

  const mudarParte = (id: number, patch: Partial<Parte>) => { setMsg(""); setPartes((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p))); };
  const mudarDepois = (id: number, patch: Partial<Depois>) => { setMsg(""); setDepois((l) => l.map((d) => (d.id === id ? { ...d, ...patch } : d))); };
  const confirmar = () => {
    if (travado.current) return;
    if (impedimento) { setMsg(impedimento); return; }
    travado.current = true; setEnviando(true); setMsg("");
    const e = onConfirmar(agora, paraDepois);
    if (e) { setMsg(e); travado.current = false; setEnviando(false); }
  };

  return (
    <section aria-labelledby="pg-titulo" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pg-titulo" className="text-lg font-bold text-slate-900">Pagamento</h2>
        <p className="text-sm text-slate-600">Total da venda: <strong className="text-lg text-slate-900 tabular-nums">{brl(total)}</strong></p>
      </div>

      {partes.map((p, i) => (
        <div key={p.id} className={i > 0 ? "space-y-3 border-t border-slate-200 pt-3" : "space-y-3"}>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block"><span className={rot}>{i === 0 ? "Valor a receber agora" : `Valor da forma ${i + 1}`}</span>
              <Dinheiro className={`${inputCls} !w-44 !text-lg !font-bold`} inputMode="decimal" aria-label={i === 0 ? "Valor a receber agora" : `Valor da forma ${i + 1}`} placeholder="0,00"
                value={i === 0 && modo !== "manual" ? toInput(valorDa(p, 0)) || "0,00" : p.valor}
                onChange={(e) => { if (i === 0) setModo("manual"); mudarParte(p.id, { valor: limpa(e.target.value) }); }} />
            </label>
            {i === 0 && (<>
              <button type="button" className={atalho(modo === "integral")} aria-pressed={modo === "integral"} onClick={() => { setModo("integral"); setMsg(""); }}>Valor integral</button>
              <button type="button" className={atalho(modo === "sem")} aria-pressed={modo === "sem"} onClick={() => { setModo("sem"); setPartes([novaParte(1)]); setMsg(""); }}>Sem entrada</button>
            </>)}
            {i > 0 && <button type="button" className="pb-3 text-xs font-medium text-red-700 underline" onClick={() => setPartes((l) => l.filter((x) => x.id !== p.id))}>Remover</button>}
          </div>
          {modo !== "sem" && (i > 0 || valorDa(p, i) > 0) && (<>
            <div role="group" aria-label={i === 0 ? "Forma de pagamento" : `Forma de pagamento ${i + 1}`} className="flex flex-wrap gap-2">
              {(["pix", "dinheiro", "cartao"] as const).map((f) => <button key={f} type="button" className={opc(p.forma === f)} aria-pressed={p.forma === f} onClick={() => mudarParte(p.id, { forma: f, conta: undefined })}>{NOME_DA_FORMA[f]}</button>)}
            </div>
            {p.forma === "dinheiro" && (
              <div className="flex flex-wrap items-end gap-3">
                <label className="block"><span className={rot}>Cliente entregou (opcional)</span><Dinheiro className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" aria-label="Valor entregue pelo cliente" value={p.entregue} onChange={(e) => mudarParte(p.id, { entregue: limpa(e.target.value) })} /></label>
                {parseBrl(p.entregue) > 0 && <p role="status" className="pb-2.5 text-sm font-semibold">{parseBrl(p.entregue) >= valorDa(p, i) ? <>Troco: <span className="tabular-nums">{brl(parseBrl(p.entregue) - valorDa(p, i))}</span></> : <span className="text-red-700">Faltam {brl(valorDa(p, i) - parseBrl(p.entregue))}</span>}</p>}
              </div>
            )}
            {p.forma === "cartao" && (
              <div className="flex flex-wrap items-center gap-2">
                {([["debito", "Débito"], ["credito", "Crédito à vista"], ["parcelado", "Crédito parcelado"]] as const).map(([id, n]) => <button key={id} type="button" className={atalho(p.modo === id)} aria-pressed={p.modo === id} onClick={() => mudarParte(p.id, { modo: id })}>{n}</button>)}
                {p.modo === "parcelado" && <select className={`${inputCls} !w-24 !py-2`} aria-label="Parcelas no cartão" value={p.vezes} onChange={(e) => mudarParte(p.id, { vezes: Number(e.target.value) })}>{Array.from({ length: 11 }, (_, k) => k + 2).map((n) => <option key={n} value={n}>{n}x</option>)}</select>}
                {cartaoDoRecebimento(state, valorDa(p, i), cartaoDe(p)).acrescimoCents > 0 && <p className="w-full text-xs text-slate-700">Passar na maquininha <strong>{brl(valorDa(p, i) + cartaoDoRecebimento(state, valorDa(p, i), cartaoDe(p)).acrescimoCents)}</strong> (a taxa é do aluno).</p>}
              </div>
            )}
            {p.forma && contas.length > 1 && p.forma !== "dinheiro" && (
              <label className="block max-w-xs"><span className={rot}>Entra em qual conta</span><select className={inputCls} value={contaDe(p)} onChange={(e) => mudarParte(p.id, { conta: e.target.value })}>{contas.filter((c) => c.tipo !== "caixa").map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
            )}
            {(p.forma === "pix" || p.forma === "cartao") && <p className={`text-xs ${baixaNaHora({ forma: p.forma, valorCents: 1, contaId: "", cartao: cartaoDe(p) }) ? "text-emerald-800" : "text-amber-900"}`}>{baixaNaHora({ forma: p.forma, valorCents: 1, contaId: "", cartao: cartaoDe(p) }) ? "Baixa na hora pela regra de Meios de pagamento. Confira o comprovante antes de confirmar." : "Fica aguardando baixa: não libera aulas até a conferência."}</p>}
          </>)}
        </div>
      ))}
      {modo !== "sem" && partes.length < 4 && total > 0 && (
        <button type="button" className="text-sm font-semibold text-orange-700 underline underline-offset-2" onClick={() => { if (modo === "integral") { setModo("manual"); setPartes((l) => [{ ...l[0], valor: toInput(valorDa(l[0], 0)) }, ...l.slice(1), novaParte(Math.max(...l.map((x) => x.id)) + 1)]); } else setPartes((l) => [...l, novaParte(Math.max(...l.map((x) => x.id)) + 1)]); }}>Adicionar outra forma de pagamento</button>
      )}

      {saldo > 0 && (
        <div className="space-y-3 rounded-2xl bg-amber-50 p-3.5">
          <p className="text-sm font-semibold text-amber-950">Saldo de <span className="tabular-nums">{brl(saldo)}</span>: como será pago?</p>
          {depois.map((d, i) => (
            <div key={d.id} className="flex flex-wrap items-end gap-3">
              <div role="group" aria-label={i === 0 ? "Forma das parcelas" : `Forma das parcelas ${i + 1}`} className="flex flex-wrap gap-2">
                {(["promissoria", "boleto"] as const).filter((f) => (f === "boleto" ? regra.maxBoleto : regra.maxPromissoria) > 0).map((f) => <button key={f} type="button" className={opc(d.forma === f)} aria-pressed={d.forma === f} onClick={() => mudarDepois(d.id, { forma: f })}>{NOME_DA_FORMA[f]}</button>)}
              </div>
              {i > 0 && <label className="block"><span className={rot}>Valor</span><Dinheiro className={`${inputCls} !w-32`} inputMode="decimal" placeholder="0,00" aria-label={`Valor das parcelas ${i + 1}`} value={d.valor} onChange={(e) => mudarDepois(d.id, { valor: limpa(e.target.value) })} /></label>}
              <label className="block"><span className={rot}>Parcelas</span><select className={`${inputCls} !w-24`} aria-label={i === 0 ? "Parcelas" : `Parcelas ${i + 1}`} value={d.parcelas} onChange={(e) => mudarDepois(d.id, { parcelas: Number(e.target.value) })}>{Array.from({ length: 36 }, (_, k) => k + 1).map((n) => <option key={n} value={n}>{n}x</option>)}</select></label>
              <label className="block"><span className={rot}>1º vencimento</span><input type="date" className={`${inputCls} !w-44`} min={u.pode("retroativo") ? undefined : HOJE} value={d.venc} onChange={(e) => mudarDepois(d.id, { venc: e.target.value })} /></label>
              {i > 0 && <button type="button" className="pb-3 text-xs font-medium text-red-700 underline" onClick={() => setDepois((l) => l.filter((x) => x.id !== d.id))}>Remover</button>}
            </div>
          ))}
          <button type="button" className="text-xs font-semibold text-orange-800 underline" onClick={() => setDepois((l) => [...l, { id: Math.max(...l.map((x) => x.id)) + 1, valor: "", parcelas: 1, venc: addDays(HOJE, 30) }])}>Dividir o saldo em mais de uma forma</button>
          {previa.length > 0 && (
            <ul className="max-h-40 overflow-y-auto rounded-xl bg-white px-3 py-1 text-xs">{previa.map((x) => <li key={x.descricao} className="flex justify-between gap-3 py-1"><span>{x.descricao} vence {data(x.vencimento)}</span><span className="tabular-nums">{brl(x.valorCents)}</span></li>)}</ul>
          )}
        </div>
      )}

      <dl aria-label="Resumo financeiro" className="grid grid-cols-2 gap-x-6 gap-y-1 border-t border-slate-200 pt-3 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-slate-600">Recebe agora</dt><dd className="font-semibold tabular-nums">{brl(informado)}</dd></div>
        <div><dt className="text-xs text-slate-600">Entra confirmado</dt><dd className="font-semibold tabular-nums">{brl(confirmados)}</dd></div>
        <div><dt className="text-xs text-slate-600">Aguarda baixa</dt><dd className="font-semibold tabular-nums">{brl(aguardando)}</dd></div>
        <div><dt className="text-xs text-slate-600">Saldo a receber</dt><dd className="font-semibold tabular-nums">{brl(saldo)}</dd></div>
      </dl>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {impedimento && <p className="max-w-md text-right text-xs text-slate-700">Para confirmar: {impedimento}</p>}
        <button type="button" className={`${btnCls} !px-6 !py-3 !text-base`} disabled={enviando || total <= 0} onClick={confirmar}>{enviando ? "Registrando…" : rotuloConfirmar}</button>
      </div>
      <Aviso msg={msg} />
    </section>
  );
}
