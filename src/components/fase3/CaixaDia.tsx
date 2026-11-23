"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Icone } from "@/components/Icone";
import { Badge, Card } from "@/components/ui";
import { recebidosDoDia, resumoDoCaixa, type LinhaRecebida } from "@/domain/despesas";
import { fecharCaixa, saldoConta } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import { brl, parseBrl, toInput } from "@/lib/money";
import { btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "./shared";

const FORMAS: { id: LinhaRecebida["meio"]; nome: string }[] = [{ id: "dinheiro", nome: "Dinheiro" }, { id: "pix", nome: "Pix" }, { id: "cartao", nome: "Cartão" }, { id: "outros", nome: "Boleto e outros" }];

/** O que foi recebido hoje: cada pagamento com o nome do aluno e o valor, agrupado por forma de pagamento. */
export function ExtratoDoDia({ caixaId }: { caixaId: string }) {
  const { state } = useStore();
  const linhas = recebidosDoDia(state, caixaId, HOJE);
  const r = resumoDoCaixa(state, caixaId, HOJE);
  const totais = { dinheiro: r.dinheiroCents, pix: r.pixCents, cartao: r.cartaoCents, outros: r.outrosCents };
  return (
    <Card title="Recebido hoje" action={<strong className="text-lg tabular-nums">{brl(r.totalCents)}</strong>}>
      {linhas.length === 0 ? <p className="text-sm text-slate-500">Nenhum recebimento hoje ainda.</p> : (
        <div className="space-y-5">
          {FORMAS.filter((f) => linhas.some((l) => l.meio === f.id)).map((f) => (
            <section key={f.id} aria-label={f.nome}>
              <h3 className="mb-1 flex items-baseline justify-between text-sm font-semibold text-slate-800"><span>{f.nome}</span><span className="tabular-nums">{brl(totais[f.id])}</span></h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {linhas.filter((l) => l.meio === f.id).map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
                    <span className="min-w-0"><span className="font-medium text-slate-800">{l.alunoNome}</span> <span className="text-xs text-slate-500">{l.estorno ? "estorno" : l.descricao}</span></span>
                    <span className="flex items-center gap-2 tabular-nums">{!l.confirmado && !l.estorno && <Badge tom="media">aguardando</Badge>}<span className={l.valorCents < 0 ? "text-red-600" : ""}>{brl(l.valorCents)}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}

type Passo = "dinheiro" | "pix" | "cartao" | "resumo";

/**
 * Fechar o dia em passos: conferir o dinheiro, depois o Pix, depois o cartão, e só então confirmar a sangria.
 * Passo sem valor no dia é pulado.
 */
export function FechamentoDoDia({ caixaId, aberto, fechado, onMsg }: { caixaId: string; aberto: boolean; fechado: boolean; onMsg: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const r = resumoDoCaixa(state, caixaId, HOJE);
  const saldo = saldoConta(state, caixaId);
  const linhas = recebidosDoDia(state, caixaId, HOJE);
  const [contado, setContado] = useState("");
  const [just, setJust] = useState("");
  const [feitos, setFeitos] = useState<Record<string, boolean>>({});
  const dif = parseBrl(contado) - saldo;

  const passos: { id: Passo; titulo: string; esperado: number; vazio: boolean }[] = [
    { id: "dinheiro", titulo: "Conferir o dinheiro", esperado: saldo, vazio: false },
    { id: "pix", titulo: "Conferir o Pix", esperado: r.pixCents, vazio: r.pixCents === 0 && !linhas.some((l) => l.meio === "pix") },
    { id: "cartao", titulo: "Conferir o cartão", esperado: r.cartaoCents, vazio: r.cartaoCents === 0 && !linhas.some((l) => l.meio === "cartao") },
  ];
  const concluido = (id: Passo) => id === "dinheiro" ? feitos.dinheiro && contado !== "" && (dif === 0 || just.trim().length > 0) : feitos[id] || passos.find((p) => p.id === id)?.vazio;
  const atual = passos.find((p) => !concluido(p.id))?.id ?? "resumo";
  const tudoPronto = atual === "resumo";

  if (fechado) return <Card title="Fechamento do dia"><p className="text-sm font-medium text-emerald-700">Sangria de hoje já foi feita. O envelope espera a conferência de outra pessoa.</p></Card>;
  if (!aberto) return <Card title="Fechamento do dia"><p className="text-sm text-slate-500">Abra o caixa para poder fechar o dia.</p></Card>;

  const confirmar = () => {
    const res = run((s) => fecharCaixa(s, { contaId: caixaId, data: HOJE, contadoCents: parseBrl(contado), justificativa: just, usuarioId: u.id }));
    onMsg(res.ok ? "Sangria feita. Envelope lacrado, falta outra pessoa conferir." : res.erro, res.ok);
    if (res.ok) { setContado(""); setJust(""); setFeitos({}); }
  };

  return (
    <Card title="Fechamento do dia">
      <ol className="space-y-3">
        {passos.map((p, i) => {
          const feito = !!concluido(p.id), emCurso = atual === p.id;
          return (
            <li key={p.id} className={`rounded-2xl border p-3 ${emCurso ? "border-orange-300 bg-orange-50/50" : "border-slate-200 bg-white"}`}>
              <div className="flex items-center gap-3">
                <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${feito ? "bg-emerald-500 text-white" : emCurso ? "bg-orange-500 text-white" : "bg-slate-200 text-slate-600"}`}>{feito ? <Icone nome="check-circle" className="h-4 w-4" /> : i + 1}</span>
                <p className="flex-1 text-sm font-semibold text-slate-800">{p.titulo}</p>
                {feito && <span className="text-sm tabular-nums text-slate-600">{p.vazio ? "nada hoje" : p.id === "dinheiro" ? brl(parseBrl(contado)) : brl(p.esperado)}</span>}
              </div>
              {emCurso && p.id === "dinheiro" && (
                <div className="mt-3 space-y-3 pl-9">
                  <p className="text-sm text-slate-600">Deveria ter <strong>{brl(saldo)}</strong> na gaveta. Conte e digite.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Dinheiro className={`${inputCls} !w-36`} aria-label="Dinheiro contado" value={contado} onChange={(e) => { setContado(e.target.value); setFeitos({ ...feitos, dinheiro: false }); }} />
                    <button type="button" className={btn2Cls} onClick={() => { setContado(toInput(saldo) || "0"); setFeitos({ ...feitos, dinheiro: false }); }}>Tem {brl(saldo)}</button>
                  </div>
                  {contado !== "" && dif !== 0 && (
                    <label className="block"><span className="mb-1 block text-xs font-semibold text-amber-800">Diferença de {brl(Math.abs(dif))} {dif < 0 ? "a menos" : "a mais"}. Explique:</span>
                      <input className={inputCls} placeholder="Justificativa" value={just} onChange={(e) => setJust(e.target.value)} /></label>
                  )}
                  <button type="button" className={btnCls} disabled={contado === "" || (dif !== 0 && !just.trim())} onClick={() => setFeitos({ ...feitos, dinheiro: true })}>Dinheiro conferido</button>
                </div>
              )}
              {emCurso && p.id !== "dinheiro" && (
                <div className="mt-3 space-y-3 pl-9">
                  <p className="text-sm text-slate-600">Os {p.id === "pix" ? "Pix" : "pagamentos no cartão"} de hoje somam <strong>{brl(p.esperado)}</strong>. Confira na lista acima, no extrato do banco ou na maquininha.</p>
                  {r.aguardandoCents > 0 && <p className="text-xs text-amber-700">Alguns ainda aguardam confirmação da gerência; isso não impede a sangria.</p>}
                  <button type="button" className={btnCls} onClick={() => setFeitos({ ...feitos, [p.id]: true })}>{p.id === "pix" ? "Pix conferido" : "Cartão conferido"}</button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
        <p className="text-sm text-slate-600">{tudoPronto ? <>Vai para o envelope: <strong className="text-slate-900">{brl(parseBrl(contado))}</strong> em dinheiro.</> : "Termine as conferências acima para liberar a sangria."}</p>
        <button type="button" className={btnCls} disabled={!tudoPronto} onClick={confirmar}><Icone nome="lock" className="h-4 w-4 shrink-0" /> Confirmar e fazer sangria</button>
      </div>
    </Card>
  );
}

