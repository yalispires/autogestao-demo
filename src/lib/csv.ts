// Exportação CSV pensada para o Excel em português: separador ";", vírgula decimal, datas dd/mm/aaaa e BOM UTF-8 (acentos corretos).
import { textoCelula, type Relatorio } from "../domain/relatorios";

/** Texto que o Excel poderia executar como fórmula (começa com = + - @) ganha uma aspa antes. */
const seguro = (t: string) => (/^[=+\-@\t\r]/.test(t) ? `'${t}` : t);
const campo = (t: string) => (/[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);

export function csvDoRelatorio(r: Relatorio): string {
  const celula = (v: unknown, tipo: string) => {
    if (v === null || v === undefined || v === "") return "";
    if (tipo === "brl") return (Number(v) / 100).toFixed(2).replace(".", ",");     // número puro: o Excel soma
    if (tipo === "num") return String(v);
    if (tipo === "data") return textoCelula(v as string, "data");
    return campo(seguro(String(v)));
  };
  const linha = (cs: (string | number | null)[]) => cs.map((v, i) => celula(v, r.colunas[i].tipo)).join(";");
  const cab = r.colunas.map((c) => campo(c.rotulo)).join(";");
  const linhas = [cab, ...r.linhas.map(linha), ...(r.totais ? [linha(r.totais)] : [])];
  return "﻿" + linhas.join("\r\n") + "\r\n";
}

export const nomeArquivoCsv = (r: Relatorio, de: string, ate: string) => `${r.id}-${de}_a_${ate}.csv`;

/** Baixa o arquivo pelo navegador (arquivo gerado na hora, nada é enviado para fora). */
export function baixarCsv(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
