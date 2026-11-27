"use client";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Card, Chips, PageHeader } from "@/components/ui";
import { unidadesLista } from "@/domain/cadastro";
import { registrarAuditoria } from "@/domain/auditoria";
import { PERIODOS, periodo, type PeriodoId } from "@/domain/indicadores";
import { RELATORIOS, gerarRelatorio, textoCelula, type RelatorioId } from "@/domain/relatorios";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { baixarCsv, csvDoRelatorio, nomeArquivoCsv } from "@/lib/csv";
import { abrirImpressao } from "@/lib/impressao";
import { addDays } from "@/lib/money";
import { htmlRelatorioFinanceiro } from "@/lib/relatorioFinanceiro";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useEscopoUnidade, useUsuarioAtual } from "@/components/fase3/shared";

const dataHora = (t: string) => `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)} ${t.slice(11)}`;

export function RelatoriosView() {
  const { state, run, intencao } = useStore();
  const u = useUsuarioAtual();
  const [id, setId] = useState<RelatorioId>(() => { const x = intencao?.startsWith("relatorios:") ? intencao.split(":")[1] : ""; return RELATORIOS.some((r) => r.id === x) ? (x as RelatorioId) : "vendas"; });
  const [per, setPer] = useState<PeriodoId>("mes");
  const [pers, setPers] = useState({ de: addDays(HOJE, -30), ate: HOJE });
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva;
  const [limite, setLimite] = useState(100);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  const cat = RELATORIOS.find((x) => x.id === id)!;
  const p = periodo(per, HOJE, pers);
  const un = unidadesLista(state).find((x) => x.id === unidade);
  const r = gerarRelatorio(state, id, { de: p.de, ate: p.ate, unidade: unidade || undefined, unidadeNome: un?.label });

  // Exportar dados é registrado na auditoria (quem, quando, o quê).
  const registrar = (formato: string) => run((s) => ({ ok: true, state: registrarAuditoria(s, { area: "dados", acao: `Relatório exportado (${formato})`, refId: id, resumo: `${r.titulo} · ${r.periodoTexto} · ${r.filtrosTexto} · ${r.linhas.length} linha(s)` }, { porId: u.id, em: agoraTexto() }) }));
  const csv = () => { baixarCsv(nomeArquivoCsv(r, p.de, p.ate), csvDoRelatorio(r)); registrar("CSV"); setMsg({ t: "Arquivo CSV gerado (abre no Excel).", ok: true }); };
  const pdf = () => {
    const ok = abrirImpressao(htmlRelatorioFinanceiro(r, { empresa: state.cadastro.empresa, geradoPor: state.funcionarios.find((f) => f.id === u.id)?.nome ?? "—", geradoEm: dataHora(agoraTexto()) }));
    if (!ok) { setMsg({ t: "O navegador bloqueou a nova guia. Permita pop-ups para este site e tente de novo.", ok: false }); return; }
    registrar("PDF"); setMsg({ t: "Na janela de impressão, escolha “Salvar como PDF”.", ok: true });
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Relatórios" subtitulo="Relatórios financeiros para conferir, baixar em planilha (CSV) ou salvar em PDF." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {RELATORIOS.map((x) => (
          <button key={x.id} type="button" onClick={() => { setId(x.id); setLimite(100); setMsg({ t: "", ok: false }); }} aria-pressed={x.id === id}
            className={`rounded-2xl border p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-md ${x.id === id ? "border-orange-400 bg-orange-50 ring-1 ring-orange-300" : "border-slate-200 bg-white"}`}>
            <span className="block text-sm font-bold text-slate-900">{x.nome}</span>
            <span className="mt-0.5 block text-xs text-slate-500">{x.descricao}</span>
          </button>
        ))}
      </div>

      <Card title={r.titulo}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <Chips small label="Período" value={per} onChange={setPer} options={PERIODOS} />
            {per === "personalizado" && <>
              <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">De</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.de} max={HOJE} onChange={(e) => setPers({ ...pers, de: e.target.value })} /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Até</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.ate} max={HOJE} onChange={(e) => setPers({ ...pers, ate: e.target.value })} /></label>
            </>}
          </div>
          <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />
          <p className="text-xs text-slate-500"><strong className="text-slate-700">{r.periodoTexto}</strong> · {r.filtrosTexto}.{cat.tipo === "posicao" ? " Este relatório é uma foto na data final do período." : ""}</p>

          {u.pode("exportar_relatorios") ? (
          <div className="flex flex-wrap gap-2">
            <button className={btnCls} onClick={csv} disabled={r.linhas.length === 0}><Icone nome="file-text" className="h-4 w-4 shrink-0" /> Baixar CSV (Excel)</button>
            <button className={btn2Cls} onClick={pdf}><Icone nome="receipt" className="h-4 w-4 shrink-0" /> Imprimir / salvar PDF</button>
          </div>
          ) : <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Você pode consultar este relatório, mas não exportar. Para baixar ou imprimir, peça a permissão ao gestor.</p>}
          {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {r.resumo.map((x) => (
              <div key={x.rotulo} className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{x.rotulo}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{x.valor}</p>
              </div>
            ))}
          </div>

          {r.linhas.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">Nenhum registro neste filtro.</p> : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>{r.colunas.map((c) => <th key={c.id} className={`px-3 py-2 ${c.tipo === "brl" || c.tipo === "num" ? "text-right" : ""}`}>{c.rotulo}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.linhas.slice(0, limite).map((l, i) => (
                    <tr key={i}>{l.map((v, j) => <td key={j} className={`px-3 py-2 ${r.colunas[j].tipo === "brl" || r.colunas[j].tipo === "num" ? "text-right tabular-nums" : ""}`}>{textoCelula(v, r.colunas[j].tipo)}</td>)}</tr>
                  ))}
                </tbody>
                {r.totais && <tfoot><tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">{r.totais.map((v, j) => <td key={j} className={`px-3 py-2 ${r.colunas[j].tipo === "brl" || r.colunas[j].tipo === "num" ? "text-right tabular-nums" : ""}`}>{textoCelula(v, r.colunas[j].tipo)}</td>)}</tr></tfoot>}
              </table>
            </div>
          )}
          {r.linhas.length > limite && <button className={btn2Cls} onClick={() => setLimite(limite + 100)}>Mostrar mais ({r.linhas.length - limite})</button>}
          <p className="text-xs text-slate-500">{r.linhas.length} linha(s). O CSV e o PDF trazem todas as linhas, não só as exibidas.{r.observacao ? ` ${r.observacao}` : ""}</p>
        </div>
      </Card>
    </div>
  );
}
