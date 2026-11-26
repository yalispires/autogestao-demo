// Para onde cada coisa leva. Um lugar só: painéis, pendências e atalhos usam as mesmas regras.
import type { Pendencia } from "@/domain/pendencias";

export type Destino = { tipo: "ficha"; alunoId: string; aba?: string } | { tipo: "tela"; slug: string; intencao?: string };
const tela = (slug: string, intencao?: string): Destino => ({ tipo: "tela", slug, intencao });
const ficha = (alunoId: string, aba?: string): Destino => ({ tipo: "ficha", alunoId, aba });
/** O que vem depois do prefixo do id da pendência automática (ex.: "auto:contrato:C3" → "C3"). */
const ref = (p: Pendencia) => p.id.split(":").slice(2).join(":");

/** A tela (ou ficha) onde a pendência é resolvida, já no registro certo. */
export function destinoDaPendencia(p: Pendencia): Destino {
  switch (p.tipo) {
    case "lead": return tela("orcamentos", `orcamentos:ver:${p.leadId}`);
    case "orc": return p.leadId ? tela("orcamentos", `orcamentos:ver:${p.leadId}`) : tela("orcamentos");
    case "cobranca": return ficha(p.alunoId!, "lancamentos");
    case "confirma": return tela("caixa");
    case "contrato": return tela("contratos", `contrato:${ref(p)}`);
    case "resultado": return tela("exames", `exames:resultados:${p.unidade}`);
    case "novatentativa": return p.alunoId ? ficha(p.alunoId, "exames") : tela("exames");
    case "caixa": return tela("caixa", `caixa:conta:${ref(p)}`);
    case "conferencia": return tela("conferencia");
    case "tox": return p.alunoId ? ficha(p.alunoId, "cadastro") : tela("alunos");
  }
  return p.alunoId ? ficha(p.alunoId) : tela("pendencias");
}

/** Período e unidade escolhidos na tela de origem, para a tela de destino abrir com eles. */
/** Guarda o filtro no endereço desta página (sem criar passo no histórico): "voltar" e atualizar trazem o mesmo recorte. */
export function guardarFiltro(intencao: string) {
  try { window.history.replaceState(null, "", `${window.location.pathname}?ir=${encodeURIComponent(intencao)}`); } catch { /* sem histórico */ }
}
export const comFiltro = (per: string, unidade?: string, de = "", ate = "") => `filtro:${per}:${unidade ?? ""}:${de}:${ate}`;
export function lerFiltro(intencao: string | null) {
  if (!intencao?.startsWith("filtro:")) return null;
  const [, per, unidade, de, ate] = intencao.split(":");
  return { per, unidade, de, ate };
}
/** Parte N de uma intenção "tela:a:b:c" (ou "" quando não é daquela tela). */
export const parteDe = (intencao: string | null, prefixo: string, n: number) => (intencao?.startsWith(`${prefixo}:`) ? intencao.slice(prefixo.length + 1).split(":")[n] ?? "" : "");
