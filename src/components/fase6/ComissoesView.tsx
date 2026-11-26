"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Badge, Card, Chips, Mais, PageHeader } from "@/components/ui";
import { calcularComissoes, configComissao, definirComissao, pctDaMeta, totalComissoes } from "@/domain/comissoes";
import { HOJE } from "@/domain/relogio";
import type { ConfigComissao, EscopoMeta } from "@/domain/types";
import { brl, parseBrl, toInput } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { useFiltroPeriodo } from "./FiltroPeriodo";

const pctTxt = (n: number) => `${String(n).replace(".", ",")}%`;
const num = (t: string) => Number(t.replace(",", "."));
const ESCOPOS: { id: EscopoMeta; label: string }[] = [{ id: "vendedora", label: "Da própria vendedora" }, { id: "unidade", label: "Da unidade dela" }, { id: "empresa", label: "Da empresa toda" }];
const rotulo = "mb-1 block text-xs font-semibold text-slate-600";

function Politica({ cfg }: { cfg: ConfigComissao }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const podeEditar = state.funcionarios.find((f) => f.id === u.id)?.cargo === "gestor";
  const [base, setBase] = useState(String(cfg.atendentePct).replace(".", ","));
  const [faixas, setFaixas] = useState(cfg.faixas.map((x) => ({ meta: toInput(x.metaCents), pct: String(x.pct).replace(".", ",") })));
  const [escopo, setEscopo] = useState<EscopoMeta>(cfg.escopoMeta);
  const [pacote, setPacote] = useState(toInput(cfg.instrutorPorPacoteCents));
  const [aula, setAula] = useState(toInput(cfg.instrutorPorAulaCents));
  const [soVista, setSoVista] = useState(cfg.pacoteSoAVista);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  const salvar = () => {
    const novo: ConfigComissao = { atendentePct: num(base), faixas: faixas.filter((x) => x.meta.trim() || x.pct.trim()).map((x) => ({ metaCents: parseBrl(x.meta), pct: num(x.pct) })), escopoMeta: escopo, instrutorPorPacoteCents: parseBrl(pacote), instrutorPorAulaCents: parseBrl(aula), pacoteSoAVista: soVista };
    const r = run((s) => definirComissao(s, novo, { usuarioId: u.id, hoje: HOJE }));
    setMsg(r.ok ? { t: "Política de comissão salva.", ok: true } : { t: r.erro, ok: false });
  };

  return (
    <Mais resumo="Política de comissão">
      <div className="space-y-5">
        {!podeEditar && <p className="text-xs text-slate-500">Só o gestor altera a política. Você pode consultar os valores.</p>}
        <fieldset disabled={!podeEditar} className="space-y-5">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-800">Atendentes e vendedoras</p>
            <p className="text-xs text-slate-500">Percentual sobre o dinheiro já confirmado das vendas que a pessoa negociou. Vai acumulando conforme o pagamento entra.</p>
            <label className="block max-w-40"><span className={rotulo}>Percentual base (ao mês)</span><input className={inputCls} inputMode="decimal" value={base} onChange={(e) => setBase(e.target.value)} aria-label="Percentual base" /></label>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600">Faixas de bônus por meta</p>
              {faixas.length === 0 && <p className="text-xs text-slate-500">Sem faixas: vale só o percentual base.</p>}
              {faixas.map((x, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2">
                  <label className="block"><span className={rotulo}>Ao receber (meta, R$)</span><Dinheiro className={`${inputCls} !w-40`} inputMode="decimal" value={x.meta} onChange={(e) => setFaixas(faixas.map((y, j) => (j === i ? { ...y, meta: e.target.value } : y)))} /></label>
                  <label className="block"><span className={rotulo}>Paga (%)</span><input className={`${inputCls} !w-24`} inputMode="decimal" value={x.pct} onChange={(e) => setFaixas(faixas.map((y, j) => (j === i ? { ...y, pct: e.target.value } : y)))} /></label>
                  <button type="button" className={btn2Cls} onClick={() => setFaixas(faixas.filter((_, j) => j !== i))}>Remover</button>
                </div>
              ))}
              <button type="button" className={btn2Cls} onClick={() => setFaixas([...faixas, { meta: "", pct: "" }])}>+ Adicionar faixa</button>
            </div>
            <div><span className={rotulo}>A meta é medida sobre o que foi recebido…</span><Chips small label="Meta" value={escopo} onChange={setEscopo} options={ESCOPOS} /></div>
          </div>
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-800">Instrutores</p>
            <p className="text-xs text-slate-500">Valor fixo por pacote e por aula vendidos em negociações conduzidas pelo instrutor.</p>
            <div className="flex flex-wrap gap-3">
              <label className="block"><span className={rotulo}>Por pacote vendido (R$)</span><Dinheiro className={`${inputCls} !w-40`} inputMode="decimal" value={pacote} onChange={(e) => setPacote(e.target.value)} /></label>
              <label className="block"><span className={rotulo}>Por aula vendida (R$)</span><Dinheiro className={`${inputCls} !w-40`} inputMode="decimal" value={aula} onChange={(e) => setAula(e.target.value)} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={soVista} onChange={(e) => setSoVista(e.target.checked)} /> O valor por pacote só vale se o pacote foi pago à vista</label>
          </div>
          {podeEditar && <button type="button" className={btnCls} onClick={salvar}>Salvar política</button>}
        </fieldset>
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      </div>
    </Mais>
  );
}

export function ComissoesView() {
  const { state } = useStore();
  const { p, unidade, barra } = useFiltroPeriodo();
  const cfg = configComissao(state);
  const linhas = calcularComissoes(state, { de: p.de, ate: p.ate, unidade });
  const total = totalComissoes(linhas);
  const pendente = !state.config.comissao;

  return (
    <div className="space-y-4">
      <PageHeader titulo="Comissões" subtitulo="Calculadas sobre o dinheiro já confirmado, para quem conduziu a negociação." />
      {pendente && <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">A política ainda não foi definida: está valendo o padrão (atendente {pctTxt(cfg.atendentePct)} sobre o recebido, sem faixas de bônus, instrutor sem valor fixo). Ajuste em &quot;Política de comissão&quot;, abaixo.</p>}
      {barra}
      <p className="text-xs text-slate-600">“Recebido que conta” é o dinheiro confirmado sem as taxas do Detran. Reembolso só desconta a comissão quando é feito no mesmo mês do recebimento.</p>

      <Card title="Por pessoa" action={<span className="text-sm font-semibold tabular-nums">Total: {brl(total)}</span>}>
        {linhas.length === 0 ? <p className="text-sm text-slate-500">Nenhuma venda ou recebimento neste período.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-slate-500"><tr><th className="py-1.5 font-semibold">Pessoa</th><th className="font-semibold">Vendas</th><th className="font-semibold">Valor vendido</th><th className="font-semibold">Recebido que conta</th><th className="font-semibold">Regra aplicada</th><th className="text-right font-semibold">Comissão</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {linhas.map((l) => (
                  <tr key={l.funcionarioId}>
                    <td className="py-2">{nomeFunc(state, l.funcionarioId)}{!state.funcionarios.find((x) => x.id === l.funcionarioId)?.ativo && <Badge tom="baixa">inativo</Badge>}</td>
                    <td className="tabular-nums">{l.vendas}</td><td className="tabular-nums">{brl(l.comercialCents)}</td>
                    <td className="tabular-nums">{l.tipo === "percentual" ? brl(l.recebidoCents) : "—"}</td>
                    <td className="text-xs text-slate-600">
                      {l.tipo === "percentual" && <>{pctTxt(l.pctAplicado ?? 0)} sobre o recebido{l.proximaFaixa && <span className="block text-slate-500">faltam {brl(l.proximaFaixa.faltaCents)} para {pctTxt(l.proximaFaixa.pct)} ({pctDaMeta(l)?.toString().replace(".", ",")}% da meta)</span>}</>}
                      {l.tipo === "fixo" && <>{l.pacotes} pacote(s) · {l.aulas} aula(s){l.comissaoCents > 0 && l.liberadaCents !== undefined && <span className="block text-slate-500">liberada (venda quitada): {brl(l.liberadaCents)}</span>}</>}
                      {l.tipo === "sem_regra" && "Sem comissão definida para este cargo"}
                    </td>
                    <td className="text-right font-semibold tabular-nums">{l.tipo === "sem_regra" ? "—" : brl(l.comissaoCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-500">
          <li>Pix e cartão só entram depois de confirmados. Estorno desconta.</li>
          <li>Metas de bônus são mensais: para conferir, escolha o período &quot;Mês atual&quot; ou &quot;Mês anterior&quot;.</li>
          <li>O sistema ainda não tem cancelamento de venda; quando existir, a comissão será descontada no mês do cancelamento.</li>
          <li>Esta tela calcula o valor. Pagar a comissão ainda não está no sistema.</li>
        </ul>
      </Card>

      <Politica key={JSON.stringify(cfg)} cfg={cfg} />
    </div>
  );
}
