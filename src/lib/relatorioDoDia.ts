// Relatório do dia (fechamento de caixa da funcionária) em HTML para imprimir/PDF (A4).
// Segue o MODELO DE RELATÓRIOS do sistema (ver .claude/skills/relatorio-padrao): cabeçalho com logo/nome da empresa à esquerda e
// nome do sistema à direita, entradas em verde, saídas em vermelho e total verde (positivo) ou vermelho (negativo).
import type { LinhaRecebida, RelatorioDia } from "../domain/despesas";

const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dm = (d: string) => d.split("-").reverse().join("/");

export function htmlRelatorioDoDia(r: RelatorioDia, o: { empresa?: { nome?: string; logo?: string }; sistema?: string; geradoPor: string; geradoEm: string }): string {
  const logo = o.empresa?.logo && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.empresa.logo) ? `<img class="logo" src="${o.empresa.logo}" alt="Logo">` : o.empresa?.nome ? `<span class="empresa">${esc(o.empresa.nome)}</span>` : "<span></span>";
  const soma = (l: LinhaRecebida[]) => l.reduce((a, x) => a + x.valorCents, 0);
  const entradas = r.resumo.dinheiroCents + r.resumo.pixCents + r.resumo.cartaoCents + r.resumo.outrosCents;
  const resultado = entradas - r.resumo.saidasCents;
  const tabela = (titulo: string, total: number, cab: string[], linhas: string[][], vazio: string) => `<section><h3><span>${esc(titulo)}</span><span>${brl(total)}</span></h3>${linhas.length === 0 ? `<p class="vazio">${esc(vazio)}</p>` : `<table><thead><tr>${cab.map((c, i) => `<th class="${i === cab.length - 1 ? "d" : ""}">${esc(c)}</th>`).join("")}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((v, i) => `<td class="${i === l.length - 1 ? "d" : ""}">${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`}</section>`;
  const rec = (l: LinhaRecebida[], extra?: (x: LinhaRecebida) => string) => l.map((x) => [esc(x.alunoNome), `${esc(x.estorno ? "estorno" : x.descricao)}${extra ? esc(extra(x)) : ""}${!x.confirmado && !x.estorno ? " <em>(aguardando confirmação)</em>" : ""}`, esc(brl(x.valorCents))]);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Fechamento de caixa ${esc(dm(r.data))}</title><style>
@page{size:A4 portrait;margin:10mm}
*{box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;margin:0;font-size:10.5px;line-height:1.3}
.topo{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:8px;border-bottom:3px solid #ea580c;margin-bottom:10px}
.logo{max-height:17mm;max-width:70mm;object-fit:contain}
.empresa{font-size:15.5px;font-weight:bold}
.sist{display:flex;flex-direction:column;align-items:flex-end}
.sistema{font-size:18.5px;font-weight:bold;white-space:nowrap}
.gerado{font-size:9.5px;color:#777;margin-top:1px}
h1{font-size:16.5px;margin:0 0 2px}
.sub0{margin:0 0 10px;color:#555}
.cards{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.card{flex:1 1 90px;border:1px solid #d9d9d9;border-radius:6px;padding:6px 8px}
.card .n{display:block;font-size:13.5px;font-weight:bold}
.card .k{display:block;font-size:8.5px;color:#666;text-transform:uppercase;letter-spacing:.04em}
.grupo{border-radius:8px;padding:8px 10px;margin:0 0 10px;break-inside:avoid}
.grupo>h2{font-size:12px;margin:0 0 6px;display:flex;justify-content:space-between;text-transform:uppercase;letter-spacing:.05em}
.entrada{background:#ecfdf5;border:1px solid #6ee7b7}.entrada>h2{color:#047857}
.saida{background:#fef2f2;border:1px solid #fca5a5}.saida>h2{color:#b91c1c}
.neutro{background:#f8fafc;border:1px solid #cbd5e1}.neutro>h2{color:#334155}
section{margin:0 0 8px}
h3{font-size:10.5px;margin:0 0 3px;display:flex;justify-content:space-between;border-bottom:1px solid rgba(0,0,0,.15);padding-bottom:2px}
table{border-collapse:collapse;width:100%}
th{font-size:8.5px;text-transform:uppercase;letter-spacing:.05em;color:#555;text-align:left;padding:3px 5px}
td{padding:3px 5px;border-top:1px solid rgba(0,0,0,.08);vertical-align:top}
.d{text-align:right;white-space:nowrap}
.vazio{margin:2px 0;color:#777}
em{color:#a16207;font-style:normal;font-size:9px}
.total{border-radius:8px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;font-weight:bold;font-size:14px;margin-top:6px}
.pos{background:#d1fae5;color:#065f46;border:2px solid #10b981}.neg{background:#fee2e2;color:#991b1b;border:2px solid #ef4444}
.gaveta{margin-top:6px;display:flex;justify-content:space-between;font-size:11px;color:#444}
.rodape{margin-top:12px;color:#888;font-size:8.5px;display:flex;justify-content:space-between}
</style></head><body>
<div class="topo">${logo}<div class="sist"><span class="sistema">${esc(o.sistema ?? "Sistema AutoGestão")}</span><span class="gerado">Fechamento de caixa do dia</span></div></div>
<h1>Fechamento de caixa do dia</h1><p class="sub0">${esc(r.funcionarioNome)} · ${esc(r.caixaNome)} · ${esc(dm(r.data))}</p>
<div class="cards">${[["Dinheiro", r.resumo.dinheiroCents], ["Pix e transferência", r.resumo.pixCents], ["Cartão", r.resumo.cartaoCents], ["Total recebido", entradas]].map(([k, v]) => `<div class="card"><span class="n">${brl(v as number)}</span><span class="k">${esc(k as string)}</span></div>`).join("")}</div>
<div class="grupo entrada"><h2><span>Entradas</span><span>${brl(entradas)}</span></h2>
${tabela("Recebido em dinheiro", soma(r.dinheiro), ["Aluno", "Referente a", "Valor"], rec(r.dinheiro), "Nada hoje.")}
${tabela("Recebido por Pix e transferência", soma(r.pix), ["Aluno", "Referente a", "Valor"], rec(r.pix, (x) => (x.contaNome ? ` · ${x.contaNome}` : "")), "Nada hoje.")}
${tabela("Recebido no cartão (para conferir)", soma(r.cartao), ["Aluno", "Referente a", "Valor"], rec(r.cartao, (x) => [x.detalhe, x.contaNome].filter(Boolean).map((t) => ` · ${t}`).join("")), "Nada hoje.")}
${r.outros.length ? tabela("Boleto e outros", soma(r.outros), ["Aluno", "Referente a", "Valor"], rec(r.outros), "") : ""}
</div>
<div class="grupo saida"><h2><span>Saídas</span><span>${brl(r.resumo.saidasCents)}</span></h2>
${r.saidas.length === 0 ? '<p class="vazio">Nenhuma despesa hoje.</p>' : r.saidas.map((g) => tabela(g.grupo, g.totalCents, ["Descrição", "Tipo e recibo", "Valor"], g.itens.map((i) => [esc(i.descricao), esc(`${i.tipo} · ${i.comprovante ? "com recibo" : "sem recibo"}`), esc(brl(i.valorCents))]), "")).join("")}
</div>
<div class="total ${resultado >= 0 ? "pos" : "neg"}"><span>Resultado do dia (entradas − saídas)</span><span>${resultado < 0 ? "− " : ""}${brl(Math.abs(resultado))}</span></div>
<div class="gaveta"><span>Sangrias do dia: ${brl(r.resumo.sangriasCents)}</span><span>Dinheiro na gaveta agora: <strong>${brl(r.resumo.naGavetaCents)}</strong></span></div>
<div class="grupo neutro" style="margin-top:10px"><h2><span>Para receber depois e descontos</span></h2>
${tabela("Vendas de hoje para receber depois", r.aReceber.reduce((a, x) => a + x.valorCents, 0), ["Aluno", "Forma e vencimento", "Valor"], r.aReceber.map((x) => [esc(x.alunoNome), esc(`${x.forma} · vence ${dm(x.vencimento)} · ${x.descricao}`), esc(brl(x.valorCents))]), "Nenhuma venda a prazo hoje.")}
${r.descontos.length ? tabela("Descontos liberados", r.descontos.reduce((a, x) => a + x.valorCents, 0), ["Aluno", "Liberado por", "Valor"], r.descontos.map((x) => [esc(x.alunoNome), esc(x.liberadoPor), esc(brl(x.valorCents))]), "") : ""}
${r.sangrias.length ? tabela("Sangrias", r.resumo.sangriasCents, ["Envelope", "Valor"], r.sangrias.map((x) => [esc(x.status), esc(brl(x.valorCents))]), "") : ""}
</div>
<div class="rodape"><span>Gerado em ${esc(o.geradoEm)} por ${esc(o.geradoPor)}</span><span>Pix e cartão aguardando confirmação entram no total recebido.</span></div>
</body></html>`;
}
