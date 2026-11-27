// Uma linha de venda ou de proposta: item do catálogo ou bloco de aulas montado. Todo o sistema lê a linha por aqui,
// para o bloco montado aparecer como qualquer item (nome, preço, créditos) e a venda antiga manter o que foi combinado.
import { nomeModalidade } from "./modalidades";
import type { AulaContratada, ItemCatalogo, LinhaItem, ModalidadeComercial, State } from "./types";

export const NOME_COMERCIAL: Record<ModalidadeComercial, string> = {
  pacote_inicial: "Primeira habilitação", pacote_simultaneo: "Pacote simultâneo", adicao: "Adição de categoria", mudanca: "Mudança de categoria", avulsa: "Aulas avulsas",
};
export const COMERCIAIS = Object.keys(NOME_COMERCIAL) as ModalidadeComercial[];
/** Tudo o que não é aula avulsa é tratado como pacote (comissão do instrutor e matrícula). */
export const ehPacoteComercial = (c: ModalidadeComercial) => c !== "avulsa";

export const nomeDaAula = (a: AulaContratada) => `${a.quantidade} ${a.quantidade > 1 ? "aulas" : "aula"} de ${nomeModalidade(a.categoria, a.cambio)} (${NOME_COMERCIAL[a.comercial].toLowerCase()})`;
export const idDaAula = (a: Pick<AulaContratada, "categoria" | "cambio" | "comercial" | "quantidade">) => `AULA-${a.categoria}-${a.cambio ?? "x"}-${a.comercial}-${a.quantidade}`;

/** O item que a linha representa, com o nome e o preço como foram combinados. */
export function itemDaLinha(s: State, l: LinhaItem): ItemCatalogo | undefined {
  const a = l.aula;
  if (a) {
    const creditos: NonNullable<ItemCatalogo["creditos"]> = [{ servico: "aula_pratica", qtd: a.quantidade, categoria: a.categoria, ...(a.cambio ? { cambio: a.cambio } : {}) }];
    if (a.exames?.teorico) creditos.push({ servico: "exame_teorico", qtd: a.exames.teorico });
    if (a.exames?.pratico) creditos.push({ servico: "exame_pratico", qtd: a.exames.pratico, categoria: a.categoria, ...(a.cambio ? { cambio: a.cambio } : {}) });
    return {
      id: l.itemId, nome: l.nome ?? nomeDaAula(a), grupo: ehPacoteComercial(a.comercial) ? "pacote" : "avulso", precoCents: l.precoUnitCents ?? 0,
      tipoVenda: ehPacoteComercial(a.comercial) ? "matricula_completa" : "venda_rapida", categoria: a.categoria, creditos,
    };
  }
  const c = s.catalogo.find((x) => x.id === l.itemId);
  if (!c) return undefined;
  return l.nome === undefined && l.precoUnitCents === undefined ? c : { ...c, nome: l.nome ?? c.nome, precoCents: l.precoUnitCents ?? c.precoCents };
}

export const nomeDaLinha = (s: State, l: LinhaItem) => itemDaLinha(s, l)?.nome ?? l.itemId;
export const precoDaLinha = (s: State, l: LinhaItem) => (itemDaLinha(s, l)?.precoCents ?? 0) * l.qtd;

/** Guarda na linha o nome e o preço de agora: é o retrato do que foi vendido. */
export const fotografarLinha = (s: State, l: LinhaItem, preco?: number): LinhaItem => {
  const it = itemDaLinha(s, l);
  return it ? { ...l, nome: it.nome, precoUnitCents: preco ?? it.precoCents } : l;
};
