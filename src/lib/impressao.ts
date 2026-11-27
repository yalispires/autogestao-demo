// Impressão simples: abre uma página limpa e chama a impressão do navegador (dá para salvar em PDF).
export const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function janelaImpressao(titulo: string, corpo: string) {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#111}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px 8px;font-size:13px;text-align:left}th{background:#eee}h1{font-size:18px}p{font-size:14px;line-height:1.6}.assin{margin-top:60px}</style></head><body>${corpo}<script>window.onload=function(){window.print()}<\/script></body></html>`);
  w.document.close();
}

/** Abre o documento numa nova guia e já chama a impressão (como no sistema antigo). Devolve false se o navegador bloqueou a guia. */
/** A linha do topo dos relatórios usa a cor da empresa que está na tela. */
const comCorDaEmpresa = (html: string) => { const c = getComputedStyle(document.documentElement).getPropertyValue("--marca-600").trim(); return c ? html.replaceAll("#ea580c", c) : html; };

export function abrirImpressao(html: string): boolean {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.write(comCorDaEmpresa(html).replace("</body>", `<script>window.onload=function(){setTimeout(function(){window.print()},250)}<\/script></body>`));
  w.document.close();
  return true;
}

export function imprimirTabela(titulo: string, cabecalho: string[], linhas: string[][], rodape = "") {
  janelaImpressao(titulo, `<h1>${esc(titulo)}</h1><table><thead><tr>${cabecalho.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>${rodape}`);
}

export const NOTA_MODELO = `<p style="font-size:11px;color:#666;margin-top:30px">Modelo simples gerado pelo sistema, sem validade jurídica até revisão do texto pela empresa.</p>`;
