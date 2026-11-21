// Cadastro de pacotes de serviço, itens avulsos e taxas estaduais (só gestor/gerente). Funções puras sobre o State.
import { rotuloCambio, rotuloModalidade } from "../lib/categorias";
import type { GrupoCatalogo, ItemCatalogo, Resultado, ServicoCredito, State } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });
const PREFIXO: Record<GrupoCatalogo, string> = { pacote: "P", avulso: "A", taxa: "T" };
export const NOME_GRUPO: Record<GrupoCatalogo, string> = { pacote: "Pacotes de serviço", avulso: "Itens avulsos", taxa: "Taxas estaduais" };
export const NOME_SERVICO: Record<ServicoCredito, string> = { aula_pratica: "Aulas práticas", exame_teorico: "Exame teórico", exame_pratico: "Exame prático" };

export const itensAtivos = (s: State, grupo?: GrupoCatalogo) => s.catalogo.filter((c) => c.ativo !== false && (!grupo || c.grupo === grupo));

/** "20 aulas de Carro (B) · 1 exame teórico" — o que o item inclui. */
export function resumoInclui(it: ItemCatalogo): string {
  const partes = (it.creditos ?? []).map((c) =>
    c.servico === "aula_pratica" ? `${c.qtd} aula${c.qtd > 1 ? "s" : ""} de ${rotuloModalidade(c.categoria, c.cambio)}`
      : `${c.qtd} ${NOME_SERVICO[c.servico].toLowerCase()}${c.qtd > 1 ? "s" : ""}${c.cambio ? ` ${rotuloCambio(c.cambio)}` : ""}`);
  return partes.join(" · ");
}

export interface DadosItem {
  id?: string; grupo: GrupoCatalogo; nome: string; precoCents: number; categoria?: string;
  creditos?: { servico: ServicoCredito; qtd: number; categoria?: string; cambio?: "manual" | "automatico" }[];
  /** Só para taxas: aparece na matrícula completa (true) ou só em venda avulsa (false). */
  naMatricula?: boolean; material?: boolean; usuarioId: string;
}

export function salvarItem(s: State, d: DadosItem): Resultado {
  const u = s.funcionarios.find((f) => f.id === d.usuarioId);
  if (!u || u.ativo === false || (u.cargo !== "gerente" && u.cargo !== "gestor")) return erro("Cadastrar pacotes e itens exige gerente/gestor.");
  const nome = d.nome.trim();
  if (nome.length < 3) return erro("Informe o nome (mínimo 3 letras).");
  if (!Number.isFinite(d.precoCents) || d.precoCents < 0) return erro("Informe um valor válido.");
  if (d.precoCents === 0 && d.grupo !== "pacote") return erro("Informe o valor.");
  const creditos = d.grupo === "taxa" ? [] : (d.creditos ?? []).filter((c) => c.qtd > 0);
  for (const c of creditos) {
    if (!Number.isInteger(c.qtd) || c.qtd > 999) return erro("Quantidade inválida nos serviços incluídos.");
    if (c.servico === "aula_pratica" && !c.categoria) return erro("Escolha a categoria das aulas incluídas.");
    if (c.cambio && c.servico === "exame_teorico") return erro("O exame teórico não tem câmbio.");
    if (c.cambio && c.cambio !== "manual" && c.cambio !== "automatico") return erro("Câmbio inválido.");
  }
  if (d.grupo === "pacote" && creditos.length === 0) return erro("O pacote precisa incluir ao menos um serviço (aulas ou exames).");
  if (s.catalogo.some((c) => c.id !== d.id && c.grupo === d.grupo && c.nome.toLowerCase() === nome.toLowerCase() && c.ativo !== false)) return erro("Já existe um item com esse nome.");
  const antigo = d.id ? s.catalogo.find((c) => c.id === d.id) : undefined;
  if (d.id && !antigo) return erro("Item não encontrado.");
  const tipoVenda = d.grupo === "pacote" ? "matricula_completa" : d.grupo === "avulso" ? "venda_rapida" : d.naMatricula ? "matricula_completa" : "venda_rapida";
  const base: ItemCatalogo = { id: "", nome, grupo: d.grupo, precoCents: Math.round(d.precoCents), tipoVenda, ...(d.categoria ? { categoria: d.categoria } : {}), ...(d.grupo === "avulso" && d.material ? { material: true } : {}), ...(creditos.length ? { creditos } : {}), ...(antigo?.ativo === false ? { ativo: false } : {}) };
  if (antigo) return { ok: true, id: antigo.id, state: { ...s, catalogo: s.catalogo.map((c) => (c.id === antigo.id ? { ...base, id: antigo.id } : c)) } };
  const max = s.catalogo.filter((c) => c.grupo === d.grupo).reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, "")) || 0), 0);
  let n = max + 1; while (s.catalogo.some((c) => c.id === `${PREFIXO[d.grupo]}${n}`)) n++;
  const id = `${PREFIXO[d.grupo]}${n}`;
  return { ok: true, id, state: { ...s, catalogo: [...s.catalogo, { ...base, id }] } };
}

/** Desativar tira o item das telas de venda, mas mantém o histórico das vendas já feitas. */
export function ativarItem(s: State, id: string, ativo: boolean, usuarioId: string): Resultado {
  const u = s.funcionarios.find((f) => f.id === usuarioId);
  if (!u || (u.cargo !== "gerente" && u.cargo !== "gestor")) return erro("Exige gerente/gestor.");
  if (!s.catalogo.some((c) => c.id === id)) return erro("Item não encontrado.");
  return { ok: true, state: { ...s, catalogo: s.catalogo.map((c) => (c.id === id ? { ...c, ativo } : c)) } };
}
