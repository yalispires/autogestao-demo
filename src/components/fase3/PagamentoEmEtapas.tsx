"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { Chips, Secao } from "@/components/ui";
import { errosDoPagamento, linhasDoPagamento, planoDoPagamento, type EstadoPagamento, type RegrasDoPagamento, type LinhaRascunho } from "@/domain/pagamentoEtapas";
import { FORMAS } from "@/domain/wizard";
import type { FormaPagamento } from "@/domain/types";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { btn2Cls, inputCls } from "@/components/fase2/store";

const FORMAS_ENTRADA = FORMAS.filter((f) => f.id === "dinheiro" || f.id === "pix" || f.id === "cartao");
const NOME = Object.fromEntries(FORMAS.map((f) => [f.id, f.nome])) as Record<FormaPagamento, string>;
const dm = (d: string) => d.split("-").reverse().join("/");
const opcoes = (l: { id: FormaPagamento; nome: string }[]) => l.map((f) => ({ id: f.id, label: f.nome }));

/**
 * Pagamento em etapas, com listas suspensas: pergunta da entrada → valor → como paga → o que falta (quantas partes forem precisas).
 * Nada vem preenchido. Quem usa só libera o "avançar/confirmar" quando `errosDoPagamento` volta vazio.
 */
export function PagamentoEmEtapas({ total, value, onChange, hoje, regras }: { total: number; value: EstadoPagamento; onChange: (patch: Partial<EstadoPagamento>) => void; hoje: string; regras?: RegrasDoPagamento }) {
  const pl = planoDoPagamento(total, value);
  const erros = errosDoPagamento(total, value, regras);
  const aviso = regras?.regra && erros.find((x) => x.startsWith(regras.regra!.nome) || x.startsWith("Vencimento em data"));
  const entradaOk = value.temEntrada === "nao" || (value.temEntrada === "sim" && pl.entrada > 0 && pl.entrada <= pl.total && !!value.entradaForma);
  const mostrarRestante = entradaOk && pl.restanteTotal > 0;
  const modo = value.entradaModo ?? "";
  const pct = (p: number) => Math.round((total * p) / 100);

  const novoId = () => Math.max(0, ...value.restante.map((l) => l.id)) + 1;
  const setLinha = (id: number, patch: Partial<LinhaRascunho>) => onChange({ restante: value.restante.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const adicionar = () => onChange({ restante: [...value.restante, { id: novoId(), forma: "", valor: pl.falta > 0 ? toInput(pl.falta) : "", parcelas: value.restante.length === 0 && value.parcelasOrcamento ? String(value.parcelasOrcamento) : "1", venc: addDays(hoje, 30) }] });
  const resumo = linhasDoPagamento(value, hoje);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
        <p className="text-sm">Total a pagar: <strong className="text-lg">{brl(total)}</strong></p>
        {entradaOk && <p className={`text-sm font-medium ${erros.length === 0 ? "text-emerald-700" : pl.falta < 0 ? "text-red-700" : "text-amber-700"}`}>{erros.length === 0 ? "Pagamento completo ✓" : pl.falta > 0 ? `Falta distribuir ${brl(pl.falta)}` : pl.falta < 0 ? `Passou do total em ${brl(-pl.falta)}` : "Valores fechados: falta completar os campos abaixo"}</p>}
      </div>

      <Secao n={1} titulo="Vai ter entrada?">
        <Chips label="Entrada" value={value.temEntrada || null} onChange={(v) => onChange(v === "nao" ? { temEntrada: "nao", entrada: "", entradaForma: "", entradaModo: "" } : { temEntrada: "sim" })}
          options={[{ id: "sim", label: "Sim, tem entrada" }, { id: "nao", label: "Não, sem entrada" }]} />
        {value.temEntrada === "sim" && (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <div className="flex flex-wrap items-end gap-3">
              <Chips label="Valor da entrada" value={modo || null} options={[{ id: "30", label: `30% (${brl(pct(30))})` }, { id: "50", label: `50% (${brl(pct(50))})` }, { id: "outro", label: "Outro valor" }]}
                onChange={(m) => onChange(m === "outro" ? { entradaModo: "outro" } : { entradaModo: m, entrada: toInput(pct(Number(m))) })} />
              {modo === "outro" && (
                <label className="block text-xs text-slate-500">Valor (R$)
                  <Dinheiro className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" value={value.entrada} onChange={(e) => onChange({ entrada: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} />
                </label>
              )}
            </div>
            {pl.entrada > pl.total && <p className="text-xs text-red-700">A entrada não pode ser maior que o total.</p>}
            {pl.entrada > 0 && pl.entrada <= pl.total && <Chips label="Como a entrada será paga?" value={value.entradaForma || null} onChange={(f) => onChange({ entradaForma: f })} options={opcoes(FORMAS_ENTRADA)} />}
          </div>
        )}
      </Secao>

      {mostrarRestante && (
        <Secao n={2} titulo={`Como pagar o restante (${brl(pl.restanteTotal)})?`}>
          {value.restante.map((l, i) => (
            <div key={l.id} className="space-y-3 rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">Pagamento {i + 1}</p>
                <button type="button" className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-700" onClick={() => onChange({ restante: value.restante.filter((x) => x.id !== l.id) })}>Remover</button>
              </div>
              <Chips label="Forma de pagamento" value={l.forma || null} onChange={(f) => setLinha(l.id, { forma: f, venc: (f === "dinheiro" || f === "pix" || f === "cartao") && Number(l.parcelas) <= 1 ? hoje : addDays(hoje, 30) })} options={opcoes(FORMAS)} />
              {l.forma && (
                <div className="flex flex-wrap items-end gap-3">
                  <label className="block text-xs text-slate-500">Valor (R$)
                    <Dinheiro className={`${inputCls} !w-36`} inputMode="decimal" placeholder="0,00" value={l.valor} onChange={(e) => setLinha(l.id, { valor: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} />
                  </label>
                  <label className="block text-xs text-slate-500">Parcelas
                    <select className={`${inputCls} !w-24`} value={l.parcelas} onChange={(e) => setLinha(l.id, { parcelas: e.target.value })}>
                      {Array.from({ length: 36 }, (_, k) => String(k + 1)).map((n) => <option key={n} value={n}>{n === "1" ? "À vista" : `${n}x`}</option>)}
                    </select>
                  </label>
                  <label className="block text-xs text-slate-500">{Number(l.parcelas) > 1 ? "Vencimento da 1ª parcela" : "Vencimento"}
                    <input type="date" min={regras?.minVenc} className={`${inputCls} !w-44`} value={l.venc} onChange={(e) => setLinha(l.id, { venc: e.target.value })} />
                  </label>
                  {pl.falta !== 0 && <button type="button" className={`${btn2Cls} !py-2`} onClick={() => setLinha(l.id, { valor: toInput(Math.max(0, parseBrl(l.valor) + pl.falta)) })}>Usar o que falta</button>}
                </div>
              )}
              {l.forma && Number(l.parcelas) > 1 && parseBrl(l.valor) > 0 && <p className="text-xs text-slate-500">{l.parcelas}x de cerca de {brl(Math.floor(parseBrl(l.valor) / Number(l.parcelas)))}, uma a cada 30 dias.</p>}
            </div>
          ))}
          {pl.falta > 0 && <button type="button" className={btn2Cls} onClick={adicionar}>{value.restante.length === 0 ? "+ Escolher a forma de pagamento" : `+ Adicionar mais (falta ${brl(pl.falta)})`}</button>}
        </Secao>
      )}

      {aviso && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{aviso}</p>}

      {erros.length === 0 && (
        <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p className="mb-1 font-semibold">Pagamento combinado</p>
          <ul className="space-y-0.5">
            {resumo.map((l, i) => <li key={i}>{l.entrada ? "Entrada" : l.parcelas > 1 ? `${l.parcelas}x` : "À vista"} — {NOME[l.forma]} · <strong>{brl(l.valorCents)}</strong>{!l.entrada && ` · vence ${dm(l.vencimento)}`}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
