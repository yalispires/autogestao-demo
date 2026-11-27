// A composição que o montador edita: blocos de aula (um por tipo) e serviços ou taxas do catálogo. As linhas e os preços
// são calculados dela a cada vez, então mudar unidade, modalidade ou quantidade atualiza tudo sozinho.
import { linhasDoModelo, modelosDisponiveis, montarBloco } from "./precos";
import { temCambio } from "./modalidades";
import type { Cambio, LinhaItem, ModalidadeComercial, State } from "./types";

export interface BlocoForm { id: number; categoria: string; cambio?: Cambio; quantidade: number; /** preço digitado, em centavos (gerente ou gestor) */ precoManualCents?: number; /** quem autorizou o preço digitado */ autorizadoPorId?: string }
export interface Composicao { comercial: ModalidadeComercial; blocos: BlocoForm[]; /** marcação de exames junto com as aulas */ exames: boolean; extras: LinhaItem[]; modeloId?: string }

const categoriasIniciais = (c: ModalidadeComercial): string[] => (c === "pacote_simultaneo" ? ["B", "A"] : ["B"]);
export const comExamesPorPadrao = (c: ModalidadeComercial) => c === "pacote_inicial" || c === "pacote_simultaneo";
const blocoVazio = (id: number, categoria: string): BlocoForm => ({ id, categoria, quantidade: 0 });
export const novoBloco = (c: Composicao, categoria = ""): BlocoForm => blocoVazio(Math.max(0, ...c.blocos.map((b) => b.id)) + 1, categoria);

/** Composição em branco. Com "comAulas" falso (venda de serviço ou taxa) não abre bloco nenhum. */
export const composicaoVazia = (comercial: ModalidadeComercial, comAulas = true): Composicao =>
  ({ comercial, blocos: comAulas ? categoriasIniciais(comercial).map((x, i) => blocoVazio(i + 1, x)) : [], exames: comExamesPorPadrao(comercial), extras: [] });

/** Trocar a modalidade mantém o que já foi escolhido; só ajusta o que a nova modalidade pede. */
export function trocarComercial(c: Composicao, comercial: ModalidadeComercial): Composicao {
  const tocados = c.blocos.filter((b) => b.cambio || b.quantidade > 0);
  const faltam = categoriasIniciais(comercial).filter((x) => !tocados.some((b) => b.categoria === x));
  const blocos = tocados.length && comercial !== "pacote_simultaneo" ? tocados : [...tocados, ...faltam.map((x, i) => blocoVazio(1000 + i, x))];
  return { ...c, comercial, blocos: blocos.map((b, i) => ({ ...b, id: i + 1 })), exames: comExamesPorPadrao(comercial), modeloId: undefined };
}

/** Preenche a composição com um modelo; os blocos continuam editáveis. */
export function aplicarModelo(s: State, c: Composicao, modeloId: string, o: { unidade?: string; hoje: string }): Composicao {
  const m = modelosDisponiveis(s, o.unidade, o.hoje).find((x) => x.id === modeloId);
  if (!m) return c;
  return { ...c, comercial: m.comercial, blocos: m.blocos.map((b, i) => ({ id: i + 1, categoria: b.categoria, cambio: b.cambio, quantidade: b.quantidade })), exames: m.incluiExames, modeloId: m.id };
}

export interface LinhaDoBloco { blocoId: number; linha?: LinhaItem; erro?: string; semPreco?: boolean }
export interface Resolvida { itens: LinhaItem[]; porBloco: LinhaDoBloco[]; /** o que impede de seguir */ pendencias: string[] }

export function resolverComposicao(s: State, c: Composicao, o: { unidade?: string; hoje: string; usuarioId: string }): Resolvida {
  const usados = c.blocos.filter((b) => b.cambio || b.quantidade > 0 || !temCambio(b.categoria));
  const porBloco: LinhaDoBloco[] = [];
  const pendencias: string[] = [];
  let doModelo: LinhaItem[] | null = null;
  const modelo = c.modeloId ? modelosDisponiveis(s, o.unidade, o.hoje).find((m) => m.id === c.modeloId) : undefined;
  if (modelo?.precoFechadoCents !== undefined) {
    const r = linhasDoModelo(s, modelo.id, o);
    if (r.ok) doModelo = r.linhas.map((l) => ({ ...l, aula: l.aula!, qtd: 1 }));
  }
  const vistos = new Set<string>();
  const comExame = new Set<string>();
  let primeiro = true;
  c.blocos.forEach((b, i) => {
    if (!usados.includes(b)) return;
    if (doModelo) { porBloco.push({ blocoId: b.id, linha: doModelo[i] }); return; }
    const chave = `${b.categoria}|${temCambio(b.categoria) ? b.cambio : ""}`;
    if (vistos.has(chave)) { porBloco.push({ blocoId: b.id, erro: "Este tipo de aula já está em outro bloco: some a quantidade lá." }); return; }
    const exames = c.exames ? { ...(primeiro ? { teorico: 1 } : {}), ...(comExame.has(b.categoria) || b.categoria === "SIMULADOR" ? {} : { pratico: 1 }) } : undefined;
    const r = montarBloco(s, { categoria: b.categoria, cambio: b.cambio, quantidade: b.quantidade, precoManualCents: b.precoManualCents }, { comercial: c.comercial, unidade: o.unidade, hoje: o.hoje, usuarioId: b.autorizadoPorId ?? o.usuarioId }, exames);
    if (!r.ok) { porBloco.push({ blocoId: b.id, erro: r.erro, semPreco: r.semPreco }); return; }
    vistos.add(chave); comExame.add(b.categoria); primeiro = false;
    porBloco.push({ blocoId: b.id, linha: r.linha });
  });
  for (const x of porBloco) if (x.erro) pendencias.push(x.erro);
  const itens = [...porBloco.flatMap((x) => (x.linha ? [x.linha] : [])), ...c.extras];
  if (c.comercial === "pacote_simultaneo" && porBloco.filter((x) => x.linha).length < 2) pendencias.push("Pacote simultâneo precisa dos blocos de carro e de moto preenchidos.");
  if (itens.length === 0) pendencias.push("Monte as aulas ou escolha um serviço.");
  return { itens, porBloco, pendencias: [...new Set(pendencias)] };
}

/** Reabre no montador uma venda ou proposta já montada. */
export function composicaoDeLinhas(linhas: LinhaItem[], comercialPadrao: ModalidadeComercial): Composicao {
  const aulas = linhas.filter((l) => l.aula);
  const comercial = aulas[0]?.aula!.comercial ?? comercialPadrao;
  return {
    comercial,
    blocos: aulas.map((l, i) => ({ id: i + 1, categoria: l.aula!.categoria, cambio: l.aula!.cambio, quantidade: l.aula!.quantidade, ...(l.aula!.origemPreco === "manual" ? { precoManualCents: l.precoUnitCents, autorizadoPorId: l.aula!.autorizadoPorId } : {}) })),
    exames: aulas.some((l) => l.aula!.exames),
    extras: linhas.filter((l) => !l.aula),
    modeloId: aulas.find((l) => l.aula!.origemPreco === "modelo")?.aula!.modeloId,
  };
}
