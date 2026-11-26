"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Chips } from "@/components/ui";
import { abertoRecebivel, cartaoDoRecebimento, pendenteDe, quitarParcelas, renegociar } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { FormaPagamento } from "@/domain/types";
import { brl, parseBrl, addDays } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { AvisoBaixa, contasDeRecebimento, data, MEIOS, MEIOS_DE_RECEBER, useUsuarioAtual } from "@/components/fase3/shared";

const rot = "mb-1 block text-xs font-medium text-slate-600";

/** Caixa do aluno: acerta várias parcelas de uma vez — pagando tudo agora ou combinando um parcelamento novo. */
export function QuitarParcelas({ ids, onFechar, onVer }: { ids: string[]; onFechar: () => void; onVer: () => void }) {
  const { state, run, avisar } = useStore();
  const u = useUsuarioAtual();
  const [modo, setModo] = useState<"quitar" | "novo">("quitar");
  const [meio, setMeio] = useState<FormaPagamento | null>(null);
  const { contas, contaPara } = contasDeRecebimento(state, u.id);
  const [conta, setConta] = useState("");
  const [modoCartao, setModoCartao] = useState<"debito" | "vista" | "parcelado">("vista");
  const [parcelasCartao, setParcelasCartao] = useState("2");
  const [acordo, setAcordo] = useState<{ entrada: string; entradaMeio: FormaPagamento | null; parcelas: string; venc: string; meio: FormaPagamento | null; formalizado: boolean }>({ entrada: "", entradaMeio: null, parcelas: "2", venc: addDays(HOJE, 30), meio: null, formalizado: false });
  const [msg, setMsg] = useState("");
  const [feito, setFeito] = useState("");

  if (feito) {
    return (
      <div className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4" role="status">
        <p className="text-sm font-semibold text-emerald-900">{feito}</p>
        <button type="button" className={btnCls} onClick={onVer}>Ver no Financeiro do aluno</button>
      </div>
    );
  }

  const itens = ids.map((id) => state.fin.recebiveis.find((r) => r.id === id)).filter((r) => !!r).map((r) => ({ r: r!, valor: r!.substituidoPor || r!.cancelado ? 0 : abertoRecebivel(r!) - pendenteDe(state, r!.id) })).filter((x) => x.valor > 0);
  const total = itens.reduce((a, x) => a + x.valor, 0);
  const cartaoSel = { modo: modoCartao === "debito" ? "debito" as const : "credito" as const, parcelas: modoCartao === "parcelado" ? Number(parcelasCartao) : 1 };
  const acrescimo = meio === "cartao" ? itens.reduce((a, x) => a + cartaoDoRecebimento(state, x.valor, cartaoSel).acrescimoCents, 0) : 0;
  const entrada = parseBrl(acordo.entrada);

  const quitar = () => {
    if (!meio) return;
    const r = run((s) => quitarParcelas(s, { recebiveisIds: itens.map((x) => x.r.id), meio, contaId: conta, hoje: HOJE, usuarioId: u.id, ...(meio === "cartao" ? { cartao: cartaoSel } : {}) }));
    if (!r.ok) { setMsg(r.erro); return; }
    const texto = `${itens.length} parcela(s) recebida(s), somando ${brl(total)}.`;
    avisar(texto); setFeito(texto);
  };
  const combinar = () => {
    const { entradaMeio, meio: formaParcelas } = acordo;
    if (!entradaMeio || !formaParcelas) return;
    const r = run((s) => renegociar(s, { recebiveisIds: itens.map((x) => x.r.id), entradaCents: entrada, entradaMeio, parcelas: Number(acordo.parcelas) || 1, primeiroVencimento: acordo.venc, meio: formaParcelas, acordoFormalizado: acordo.formalizado, usuarioId: u.id, hoje: HOJE }));
    if (r.ok) setFeito(`Novo parcelamento criado. Receba agora a entrada de ${brl(entrada)} no Financeiro do aluno.`); else setMsg(r.erro);
  };

  if (itens.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm text-slate-700">As parcelas marcadas já não têm saldo a receber.</p>
        <button type="button" className={btn2Cls} onClick={onFechar}>Fechar</button>
      </div>
    );
  }

  return (
    <section aria-label="Acertar parcelas marcadas" className="space-y-4 rounded-2xl border border-orange-300 bg-white p-4 shadow-sm sm:p-5">
      <p className="rounded-lg bg-slate-200/70 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">Acertar {itens.length} parcela(s) em aberto</p>
      <ul className="divide-y divide-slate-100 rounded-2xl bg-slate-50 px-4 text-sm">
        {itens.map((x) => <li key={x.r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{x.r.descricao} · vence {data(x.r.vencimento)}{x.r.vencimento < HOJE && <strong className="ml-1 text-red-700">(atrasada)</strong>}</span><span className="font-medium tabular-nums">{brl(x.valor)}</span></li>)}
        <li className="flex justify-between gap-2 py-2 font-bold"><span>Total</span><span className="tabular-nums">{brl(total)}</span></li>
      </ul>
      <Chips label="O que o aluno vai fazer?" value={modo} onChange={(m) => { setModo(m); setMsg(""); }} options={[{ id: "quitar", label: "Quitar tudo agora" }, { id: "novo", label: "Novo parcelamento" }]} />

      {modo === "quitar" && (
        <div className="space-y-3">
          <p className={rot}>Como vai pagar?</p>
          <Chips small label="Forma" value={meio} onChange={(m) => { setMeio(m); setConta(contaPara(m)); }} options={MEIOS_DE_RECEBER} />
          {meio === "cartao" && (
            <div className="flex flex-wrap items-center gap-2">
              <Chips small label="Cartão" value={modoCartao} onChange={setModoCartao} options={[{ id: "debito", label: "Débito" }, { id: "vista", label: "Crédito à vista" }, { id: "parcelado", label: "Crédito parcelado" }]} />
              {modoCartao === "parcelado" && <select className={`${inputCls} !w-24 !py-1.5`} aria-label="Parcelas no cartão" value={parcelasCartao} onChange={(e) => setParcelasCartao(e.target.value)}>{Array.from({ length: 11 }, (_, i) => String(i + 2)).map((n) => <option key={n} value={n}>{n}x</option>)}</select>}
              {acrescimo > 0 && <p className="w-full text-xs text-slate-700">Cobrar na maquininha <strong>{brl(total + acrescimo)}</strong> (inclui {brl(acrescimo)} de taxa paga pelo aluno).</p>}
            </div>
          )}
          {meio && (<>
            <p className={rot}>Entrou em qual conta?</p>
            <Chips small label="Conta" value={conta} onChange={setConta} options={contas.map((c) => ({ id: c.id, label: c.nome.replace("Banco — ", "") }))} />
            <AvisoBaixa meio={meio} cartao={cartaoSel} />
          </>)}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnCls} disabled={!meio || !conta} onClick={quitar}>Receber {brl(total)}</button>
            <button type="button" className={btn2Cls} onClick={onFechar}>Cancelar</button>
            {!meio && <span className="text-xs text-slate-600">Escolha a forma de pagamento.</span>}
          </div>
        </div>
      )}

      {modo === "novo" && (u.gerencia ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-600">As parcelas marcadas deixam de ser cobradas e são trocadas por uma entrada (hoje) mais as novas parcelas, uma por mês. Vale para uma compra por vez.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block"><span className={rot}>Entrada (R$) *</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={acordo.entrada} onChange={(e) => setAcordo({ ...acordo, entrada: e.target.value })} /></label>
            <label className="block"><span className={rot}>Parcelas do restante</span><select className={inputCls} value={acordo.parcelas} onChange={(e) => setAcordo({ ...acordo, parcelas: e.target.value })}>{Array.from({ length: 24 }, (_, i) => String(i + 1)).map((n) => <option key={n} value={n}>{n}x</option>)}</select></label>
            <label className="block"><span className={rot}>1º vencimento</span><input type="date" className={inputCls} min={u.pode("retroativo") ? undefined : HOJE} value={acordo.venc} onChange={(e) => setAcordo({ ...acordo, venc: e.target.value })} /></label>
          </div>
          <p className={rot}>A entrada será paga em</p>
          <Chips small label="Forma da entrada" value={acordo.entradaMeio} onChange={(m) => setAcordo({ ...acordo, entradaMeio: m })} options={MEIOS_DE_RECEBER} />
          <p className={rot}>As parcelas serão em</p>
          <Chips small label="Forma das parcelas" value={acordo.meio} onChange={(m) => setAcordo({ ...acordo, meio: m })} options={MEIOS.filter((m) => m.id !== "dinheiro")} />
          {entrada > 0 && entrada < total && <p className="text-sm text-slate-700">Entrada {brl(entrada)} + {acordo.parcelas}x de cerca de {brl(Math.floor((total - entrada) / Number(acordo.parcelas)))}.</p>}
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-orange-600" checked={acordo.formalizado} onChange={(e) => setAcordo({ ...acordo, formalizado: e.target.checked })} /> O acordo foi assinado pelo aluno.</label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btnCls} disabled={entrada <= 0 || !acordo.formalizado || !acordo.entradaMeio || !acordo.meio} onClick={combinar}>Criar novo parcelamento</button>
            <button type="button" className={btn2Cls} onClick={onFechar}>Cancelar</button>
            {(entrada <= 0 || !acordo.formalizado || !acordo.entradaMeio || !acordo.meio) && <span className="text-xs text-slate-600">Informe a entrada, selecione as formas de pagamento e confirme a assinatura.</span>}
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Novo parcelamento muda a dívida do aluno: chame o gerente ou o gestor. Para quitar agora, escolha “Quitar tudo agora”.</p>
      ))}
      <Aviso msg={msg} />
    </section>
  );
}
