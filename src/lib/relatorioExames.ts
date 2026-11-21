// Relatório de exames em HTML para A4. Serve de prévia (iframe) e de impressão. Visual limpo (sem grade de planilha) e, ao imprimir,
// o conteúdo é reduzido automaticamente para caber em uma folha A4.
import type { ResumoExames } from "../domain/agenda";

const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
export interface LinhaRelatorio { matricula: string; nome: string; rg: string; cpf: string; telefone: string; processo: string; resultado: string; avisado: boolean; hora: string; data: string; diaSemana: string; tipo: string; local: string; cidade: string; veiculo: string; placa: string; instrutor: string }

/** Tamanho base da letra (px) conforme a quantidade de linhas; a impressão ainda ajusta o que faltar para caber. */
export const tamanhoFonteA4 = (n: number) => (n <= 14 ? 12 : n <= 20 ? 11 : n <= 26 ? 10 : n <= 32 ? 9 : n <= 40 ? 8 : 7);

export function htmlRelatorioExames(o: { titulo: string; periodo: string; filtros: string; linhas: LinhaRelatorio[]; resumo: ResumoExames; telefone: boolean; empresa?: { nome?: string; logo?: string }; sistema?: string }): string {
  const fs = tamanhoFonteA4(o.linhas.length);
  const pad = fs >= 11 ? 6 : fs >= 9 ? 4 : 3;
  const temCarro = o.linhas.some((l) => l.veiculo || l.placa);
  const temInstrutor = o.linhas.some((l) => l.instrutor);
  const logo = o.empresa?.logo && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.empresa.logo) ? `<img class="logo" src="${o.empresa.logo}" alt="Logo">` : o.empresa?.nome ? `<span class="empresa">${esc(o.empresa.nome)}</span>` : "<span></span>";
  const topo = `<div class="topo">${logo}<div class="sist"><span class="sistema">${esc(o.sistema ?? "Sistema AutoGestão")}</span><span class="gerado">Relatório de exames</span></div></div>`;
  const cab = `<tr><th class="hora">Horário</th><th>Aluno</th><th class="c">Processo</th>${o.telefone ? "<th>Telefone</th>" : ""}<th>Local</th>${temCarro ? "<th>Veículo</th>" : ""}${temInstrutor ? "<th>Instrutor</th>" : ""}<th class="c">Resultado</th><th class="c">Avisado</th></tr>`;
  const classe = (r: string) => (r === "Apto" ? "ok" : r === "Inapto" ? "no" : r === "Ausente" ? "au" : "ag");
  const corpo = o.linhas.map((l) => `<tr><td class="hora"><b>${esc(l.hora)}</b><span class="sub">${esc(l.diaSemana)} ${esc(l.data)}</span></td><td><b>${esc(l.nome)}</b><span class="sub">${esc([l.matricula, l.cpf, l.rg && "RG " + l.rg].filter(Boolean).join(" · "))}</span></td><td class="c">${esc(l.processo)}</td>${o.telefone ? `<td>${esc(l.telefone)}</td>` : ""}<td>${esc(l.local)}<span class="sub">${esc(l.cidade)}</span></td>${temCarro ? `<td>${l.veiculo ? `<b>${esc(l.veiculo)}</b><span class="sub">${esc(l.placa)}</span>` : "—"}</td>` : ""}${temInstrutor ? `<td>${esc(l.instrutor) || "—"}</td>` : ""}<td class="c"><span class="pill ${classe(l.resultado)}">${esc(l.resultado)}</span></td><td class="c ${l.avisado ? "sim" : "nao"}">${l.avisado ? "✓" : "—"}</td></tr>`).join("");
  const r = o.resumo;
  const cards = [["Exames", r.total], ["Agendados", r.agendados], ["Aptos", r.aptos], ["Inaptos", r.inaptos], ["Ausentes", r.ausentes], ["Aproveitamento", r.aproveitamento === null ? "—" : r.aproveitamento.toString().replace(".", ",") + "%"]]
    .map(([k, v]) => `<div class="card"><span class="n">${v}</span><span class="k">${k}</span></div>`).join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(o.titulo)}</title><style>
@page{size:A4 portrait;margin:8mm}
*{box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;margin:0;font-size:${fs}px;line-height:1.25}
.pag{width:194mm;margin:0 auto;padding:5mm 0}
.topo{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-bottom:8px;border-bottom:3px solid #ea580c;margin-bottom:10px}
.logo{max-height:17mm;max-width:70mm;object-fit:contain}
.empresa{font-size:${fs + 5}px;font-weight:bold}
.sist{display:flex;flex-direction:column;align-items:flex-end}
.sistema{font-size:${fs + 8}px;font-weight:bold;white-space:nowrap}
.gerado{font-size:${fs - 1}px;color:#777;margin-top:1px}
h1{font-size:${fs + 5}px;margin:0 0 2px}
.sub0{margin:0 0 8px;color:#555}
table{border-collapse:collapse;width:100%}
th{font-size:${Math.max(fs - 2, 6)}px;text-transform:uppercase;letter-spacing:.05em;color:#555;text-align:left;font-weight:bold;padding:${pad}px 6px;border-bottom:2px solid #1a1a1a}
td{padding:${pad}px 6px;border-bottom:1px solid #e3e3e3;vertical-align:middle}
tbody tr:nth-child(even){background:#fafafa}
.hora{white-space:nowrap}
.c{text-align:center}
b{font-weight:bold}
.sub{display:block;color:#777;font-size:${Math.max(fs - 2, 6)}px;margin-top:1px}
.pill{display:inline-block;border-radius:999px;padding:1px 8px;font-weight:bold;font-size:${Math.max(fs - 1, 6)}px}
.ag{background:#eceff3;color:#444}.ok{background:#dcf5e3;color:#14692e}.no{background:#fde0e0;color:#a31515}.au{background:#fdf0d1;color:#8a5a00}
.sim{color:#14692e;font-weight:bold}.nao{color:#aaa}
.cards{display:flex;gap:6px;margin-top:12px}
.card{flex:1;border:1px solid #d9d9d9;border-radius:6px;padding:${pad + 1}px 6px;text-align:center}
.card .n{display:block;font-size:${fs + 5}px;font-weight:bold}
.card .k{display:block;font-size:${Math.max(fs - 2, 6)}px;color:#666;text-transform:uppercase;letter-spacing:.04em}
.vazio{padding:18px;text-align:center;color:#777}
@media print{.pag{padding:0}}
</style></head><body><div class="pag" id="pag">
${topo}
<h1>${esc(o.titulo)}</h1><p class="sub0">${esc(o.periodo)}${o.filtros ? " · " + esc(o.filtros) : ""}</p>
${o.linhas.length ? `<table><thead>${cab}</thead><tbody>${corpo}</tbody></table>` : '<p class="vazio">Nenhum exame neste filtro.</p>'}
<div class="cards">${cards}</div>
</div><script>
// ao imprimir, reduz o conteúdo para caber em uma folha A4 (altura útil ≈ 281 mm)
(function(){var el=document.getElementById("pag");function ajustar(){document.body.style.zoom="";var h=el.getBoundingClientRect().height,max=281*3.7795;if(h>max)document.body.style.zoom=Math.max(0.5,max/h*0.98);}
window.onbeforeprint=ajustar;window.onafterprint=function(){document.body.style.zoom="";};})();
<\/script></body></html>`;
}
