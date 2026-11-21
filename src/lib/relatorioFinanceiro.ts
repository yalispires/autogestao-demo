// Relatório financeiro em HTML para impressão/PDF (A4). Cabeçalho como o de exames: logo (ou nome) da empresa à esquerda e o nome do sistema à direita.
import { textoCelula, type Relatorio } from "../domain/relatorios";

const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function htmlRelatorioFinanceiro(r: Relatorio, o: { empresa?: { nome?: string; logo?: string }; sistema?: string; geradoPor: string; geradoEm: string }): string {
  const larga = r.colunas.length > 7;
  const logo = o.empresa?.logo && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.empresa.logo) ? `<img class="logo" src="${o.empresa.logo}" alt="Logo">` : o.empresa?.nome ? `<span class="empresa">${esc(o.empresa.nome)}</span>` : "<span></span>";
  const alinha = (i: number) => (r.colunas[i].tipo === "brl" || r.colunas[i].tipo === "num" ? "d" : "");
  const fs = r.colunas.length > 9 ? 9 : 10.5;
  const cab = `<tr>${r.colunas.map((c, i) => `<th class="${alinha(i)}">${esc(c.rotulo)}</th>`).join("")}</tr>`;
  const linha = (l: (string | number | null)[], total = false) => `<tr${total ? ' class="tot"' : ""}>${l.map((v, i) => `<td class="${alinha(i)}">${esc(textoCelula(v, r.colunas[i].tipo))}</td>`).join("")}</tr>`;
  const cards = r.resumo.map((x) => `<div class="card"><span class="n">${esc(x.valor)}</span><span class="k">${esc(x.rotulo)}</span></div>`).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(r.titulo)}</title><style>
@page{size:A4 ${larga ? "landscape" : "portrait"};margin:10mm}
*{box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;margin:0;font-size:${fs}px;line-height:1.3}
.topo{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:8px;border-bottom:3px solid #ea580c;margin-bottom:10px}
.logo{max-height:17mm;max-width:70mm;object-fit:contain}
.empresa{font-size:${fs + 5}px;font-weight:bold}
.sist{display:flex;flex-direction:column;align-items:flex-end}
.sistema{font-size:${fs + 8}px;font-weight:bold;white-space:nowrap}
.gerado{font-size:${fs - 1}px;color:#777;margin-top:1px}
h1{font-size:${fs + 6}px;margin:0 0 2px}
.sub0{margin:0 0 10px;color:#555}
.cards{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.card{flex:1 1 90px;border:1px solid #d9d9d9;border-radius:6px;padding:6px 8px}
.card .n{display:block;font-size:${fs + 3}px;font-weight:bold}
.card .k{display:block;font-size:${fs - 2}px;color:#666;text-transform:uppercase;letter-spacing:.04em}
table{border-collapse:collapse;width:100%}
thead{display:table-header-group}
tr{page-break-inside:avoid}
th{font-size:${fs - 2}px;text-transform:uppercase;letter-spacing:.05em;color:#555;text-align:left;font-weight:bold;padding:5px 6px;border-bottom:2px solid #1a1a1a}
td{padding:4px 6px;border-bottom:1px solid #e3e3e3;vertical-align:top}
tbody tr:nth-child(even){background:#fafafa}
.d{text-align:right;white-space:nowrap}
.tot td{font-weight:bold;border-top:2px solid #1a1a1a;border-bottom:none;background:#f3f3f3}
.obs{margin-top:10px;color:#666;font-size:${fs - 1}px}
.vazio{padding:18px;text-align:center;color:#777}
.rodape{margin-top:12px;color:#888;font-size:${fs - 2}px;display:flex;justify-content:space-between}
</style></head><body>
<div class="topo">${logo}<div class="sist"><span class="sistema">${esc(o.sistema ?? "Sistema AutoGestão")}</span><span class="gerado">Relatório financeiro</span></div></div>
<h1>${esc(r.titulo)}</h1><p class="sub0">${esc(r.periodoTexto)} · ${esc(r.filtrosTexto)}</p>
<div class="cards">${cards}</div>
${r.linhas.length ? `<table><thead>${cab}</thead><tbody>${r.linhas.map((l) => linha(l)).join("")}${r.totais ? linha(r.totais, true) : ""}</tbody></table>` : '<p class="vazio">Nenhum registro neste filtro.</p>'}
${r.observacao ? `<p class="obs">${esc(r.observacao)}</p>` : ""}
<div class="rodape"><span>Gerado em ${esc(o.geradoEm)} por ${esc(o.geradoPor)}</span><span>Indicadores financeiros: não é lucro contábil.</span></div>
</body></html>`;
}
