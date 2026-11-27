"use client";
import { useState } from "react";
import { Card, Chips, PageHeader } from "@/components/ui";
import { definirTaxasCartao } from "@/domain/finance";
import { definirMeiosPagamento, meiosDe, MEIOS_CARTAO, NOME_MEIO_BAIXA, TIPOS_PARCELAMENTO, type MeioCartao } from "@/domain/meiosPagamento";
import { HOJE } from "@/domain/relogio";
import type { MeioBaixa, MeiosPagamento, RegraBaixa, RegraParcelamento, State } from "@/domain/types";
import { Aviso, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "./shared";

const pctDe = (bp?: number) => (bp ? (bp / 100).toString().replace(".", ",") : "");
const bpDe = (txt: string) => Math.round((Number(txt.replace(",", ".")) || 0) * 100);
const PARCELAS = Array.from({ length: 11 }, (_, i) => String(i + 2));
const lbl = "mb-1 block text-xs font-medium text-slate-600";
const so2 = (v: string) => Number(v.replace(/\D/g, "").slice(0, 2));

// boleto e promissória não aparecem: são a dívida; o pagamento é em dinheiro, Pix ou cartão
const BAIXA: MeioBaixa[] = ["pix", "debito", "credito_vista", "credito_parcelado"];

function taxasDe(s: State) {
  const t = s.config.taxasCartao;
  return { debito: pctDe(t?.debitoBp), vista: pctDe(t?.creditoVistaBp), parc: Object.fromEntries(PARCELAS.map((n) => [n, pctDe(t?.parceladoBp[n])])) as Record<string, string> };
}

/** Como cada meio de pagamento funciona: baixa, taxa do cartão e limites de parcelas. */
export function MeiosPagamentoView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const gestor = u.perfil === "gestor";
  const salvo = meiosDe(state);
  const [d, setD] = useState<MeiosPagamento>(salvo);
  const [taxas, setTaxas] = useState(() => taxasDe(state));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  if (!u.gerencia) return <div className="space-y-4"><PageHeader titulo="Meios de pagamento" /><p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Somente gestor ou gerente acessa esta tela.</p></div>;

  const mudouRegras = JSON.stringify(d) !== JSON.stringify(salvo);
  const mudouTaxas = JSON.stringify(taxas) !== JSON.stringify(taxasDe(state));
  const baixa = (m: MeioBaixa, p: Partial<RegraBaixa>) => setD({ ...d, baixa: { ...d.baixa, [m]: { ...d.baixa[m], ...p } } });
  const parc = (t: string, p: Partial<RegraParcelamento>) => setD({ ...d, parcelamento: { ...d.parcelamento, [t]: { ...d.parcelamento[t], ...p } } });
  const salvar = () => {
    if (mudouTaxas) {
      const r = run((s) => definirTaxasCartao(s, { debitoBp: bpDe(taxas.debito), creditoVistaBp: bpDe(taxas.vista), parceladoBp: Object.fromEntries(Object.entries(taxas.parc).map(([n, v]) => [n, bpDe(v)])), usuarioId: u.id, hoje: HOJE }));
      if (!r.ok) { setMsg({ t: r.erro, ok: false }); return; }
    }
    if (gestor && mudouRegras) {
      const r = run((s) => definirMeiosPagamento(s, d, { usuarioId: u.id, hoje: HOJE }));
      if (!r.ok) { setMsg({ t: r.erro, ok: false }); return; }
    }
    setMsg({ t: "Salvo. Vale para os próximos lançamentos; o que já está aguardando baixa continua como foi registrado.", ok: true });
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Meios de pagamento" />
      {!gestor && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Você altera as taxas do cartão. A baixa, quem paga a taxa e o parcelamento são definidos pelo gestor.</p>}

      <Card title="Baixa do recebimento">
        <p className="text-xs text-slate-500">Dinheiro entra na hora. Nos outros meios, escolha se a baixa sai sozinha ou se alguém precisa conferir antes. Até a baixa, a parcela aparece como “aguardando baixa” e o valor não conta no caixa nem libera créditos.</p>
        <div className="divide-y divide-slate-100">
          {BAIXA.map((m) => {
            const r = d.baixa[m];
            return (
              <div key={m} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="w-40 text-sm font-medium">{NOME_MEIO_BAIXA[m]}</p>
                  <fieldset disabled={!gestor} className="flex flex-wrap items-center gap-3">
                    <Chips small label={`Baixa: ${NOME_MEIO_BAIXA[m]}`} value={r.modo} onChange={(modo) => baixa(m, { modo, dias: modo === "automatica" && m === "pix" ? 0 : r.dias })} options={[{ id: "automatica", label: "Automática" }, { id: "autorizacao", label: "Depende de autorização" }]} />
                    {r.modo === "automatica" && (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600">depois de
                        <input className={`${inputCls} !w-16 !py-1.5`} inputMode="numeric" aria-label={`Dias até a baixa: ${NOME_MEIO_BAIXA[m]}`} value={r.dias} onChange={(e) => baixa(m, { dias: so2(e.target.value) })} />
                        {r.dias === 0 ? "dias (na hora)" : "dia(s)"}
                      </label>
                    )}
                  </fieldset>
              </div>
            );
          })}
        </div>
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600"><strong>Atenção:</strong> o sistema não consulta o banco. Na baixa automática ele considera que o dinheiro chegou. Se não chegar, o gerente precisa estornar o lançamento. Confira o extrato na conferência do dia.</p>
      </Card>

      <Card title="Cartão: taxa da maquininha e quem paga">
        <p className="text-xs text-slate-500">Quando o aluno paga a taxa, o sistema calcula o acréscimo para a empresa receber o valor cheio. Quando é a empresa, a taxa vira a despesa “taxas de cartão”.</p>
        <div className="divide-y divide-slate-100">
          {MEIOS_CARTAO.map((m: MeioCartao) => (
            <div key={m} className="space-y-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="w-40 text-sm font-medium">{NOME_MEIO_BAIXA[m]}</p>
                {m !== "credito_parcelado" && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">Taxa (%)<input className={`${inputCls} !w-24 !py-1.5`} inputMode="decimal" placeholder="0,00" aria-label={`Taxa: ${NOME_MEIO_BAIXA[m]}`} value={m === "debito" ? taxas.debito : taxas.vista} onChange={(e) => setTaxas({ ...taxas, [m === "debito" ? "debito" : "vista"]: e.target.value })} /></label>
                )}
                <fieldset disabled={!gestor} className="flex items-center gap-2"><span className="text-xs text-slate-600">Quem paga</span>
                  <Chips small label={`Quem paga a taxa: ${NOME_MEIO_BAIXA[m]}`} value={d.taxaDe[m]} onChange={(v) => setD({ ...d, taxaDe: { ...d.taxaDe, [m]: v } })} options={[{ id: "aluno", label: "Aluno" }, { id: "empresa", label: "Empresa" }]} />
                </fieldset>
              </div>
              {m === "credito_parcelado" && (
                <div><span className={lbl}>Taxa por número de parcelas (%)</span>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">{PARCELAS.map((n) => <label key={n} className="flex items-center gap-1.5 text-xs text-slate-600"><span className="w-7 shrink-0 font-medium">{n}x</span><input className={`${inputCls} !py-1.5`} inputMode="decimal" placeholder="—" aria-label={`Taxa em ${n}x`} value={taxas.parc[n]} onChange={(e) => setTaxas({ ...taxas, parc: { ...taxas.parc, [n]: e.target.value } })} /></label>)}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      <Card title="Boleto e promissória: limite de parcelas por tipo de compra">
        <p className="text-xs text-slate-500">Boleto e promissória só são aceitos com algum pagamento agora (dinheiro, Pix ou cartão). Na entrada mínima, 0 = qualquer valor; 30 = pelo menos 30% do total. A entrada não conta no limite de parcelas. Limite 0 = não aceita.</p>
        <div className="divide-y divide-slate-100">
          {TIPOS_PARCELAMENTO.map((t) => {
            const r = d.parcelamento[t];
            return (
              <fieldset key={t} disabled={!gestor} className="flex flex-wrap items-end justify-between gap-3 py-3">
                <legend className="sr-only">{t}</legend>
                <p className="w-48 text-sm font-medium">{t}</p>
                <label className="block"><span className={lbl}>Boleto (máx. de parcelas)</span><input className={`${inputCls} !w-24 !py-1.5`} inputMode="numeric" aria-label={`Boleto, máximo de parcelas: ${t}`} value={r.maxBoleto} onChange={(e) => parc(t, { maxBoleto: so2(e.target.value) })} /></label>
                <label className="block"><span className={lbl}>Promissória (máx.)</span><input className={`${inputCls} !w-24 !py-1.5`} inputMode="numeric" aria-label={`Promissória, máximo de parcelas: ${t}`} value={r.maxPromissoria} onChange={(e) => parc(t, { maxPromissoria: so2(e.target.value) })} /></label>
                <label className="block"><span className={lbl}>Entrada mínima (%)</span><input className={`${inputCls} !w-24 !py-1.5`} inputMode="numeric" aria-label={`Entrada mínima em porcentagem: ${t}`} value={r.entradaMinimaPct ?? 0} onChange={(e) => parc(t, { entradaMinimaPct: Math.min(100, Number(e.target.value.replace(/\D/g, "").slice(0, 3))) })} /></label>
              </fieldset>
            );
          })}
        </div>
      </Card>

      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <p className="text-sm text-slate-600">{mudouRegras || mudouTaxas ? "Há mudanças não salvas." : "Nenhuma mudança."}</p>
        <div className="flex gap-2">
          <button type="button" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50" disabled={!mudouRegras && !mudouTaxas} onClick={() => { setD(salvo); setTaxas(taxasDe(state)); setMsg({ t: "", ok: false }); }}>Desfazer</button>
          <button type="button" className={btnCls} disabled={!mudouRegras && !mudouTaxas} onClick={salvar}>Salvar</button>
        </div>
      </div>
    </div>
  );
}
