// A composição que o montador edita: blocos de aula (um por tipo) e serviços ou taxas do catálogo. As linhas e os preços
// são calculados dela a cada vez, então mudar unidade, modalidade ou quantidade atualiza tudo sozinho.
import { linhasDoModelo, modelosDisponiveis, montarBloco, temExamePratico, temExameTeorico } from "./precos";
import { cambiosDaFrota, categoriasDaModalidade, temCambio } from "./modalidades";
import type { Cambio, LinhaItem, ModalidadeComercial, State } from "./types";

export interface BlocoForm { id: number; categoria: string; cambio?: Cambio; quantidade: number; /** preço digitado, em centavos (gerente ou gestor) */ precoManualCents?: number; /** quem autorizou o preço digitado */ autorizadoPorId?: string }
/** "" = a pessoa ainda não escolheu como está contratando. */
export interface Composicao { comercial: ModalidadeComercial | ""; blocos: BlocoForm[]; /** marcação de exames junto com as aulas */ exames: boolean; extras: LinhaItem[]; modeloId?: string }

export const comExamesPorPadrao = (c: ModalidadeComercial | "") => c !== "" && c !== "avulsa";
const blocoVazio = (id: number, categoria: string): BlocoForm => ({ id, categoria, quantidade: 0 });
export const novoBloco = (c: Composicao, categoria = ""): BlocoForm => blocoVazio(Math.max(0, ...c.blocos.map((b) => b.id)) + 1, categoria);
/** Os blocos com que cada contratação abre: o simultâneo já é carro e moto; as outras perguntam a categoria. */
const blocosDeAbertura = (c: ModalidadeComercial | ""): string[] => (c === "" ? [] : c === "pacote_simultaneo" ? ["B", "A"] : [""]);

/** Composição em branco. Com "comAulas" falso (venda de serviço ou taxa) não abre bloco nenhum. */
export const composicaoVazia = (comercial: ModalidadeComercial | "", comAulas = true): Composicao =>
  ({ comercial, blocos: comAulas ? blocosDeAbertura(comercial).map((x, i) => blocoVazio(i + 1, x)) : [], exames: comExamesPorPadrao(comercial), extras: [] });

/** Trocar a contratação mantém o que já foi escolhido e continua valendo; o resto volta a ser perguntado. */
export function trocarComercial(c: Composicao, comercial: ModalidadeComercial | ""): Composicao {
  const ficam = comercial ? c.blocos.filter((b) => (b.cambio || b.quantidade > 0) && categoriasDaModalidade(comercial).includes(b.categoria)) : [];
  const abrir = blocosDeAbertura(comercial);
  const faltam = comercial === "pacote_simultaneo" ? abrir.filter((x) => !ficam.some((b) => b.categoria === x)) : ficam.length ? [] : abrir;
  return { ...c, comercial, blocos: [...ficam, ...faltam.map((x) => blocoVazio(0, x))].map((b, i) => ({ ...b, id: i + 1 })), exames: comExamesPorPadrao(comercial), modeloId: undefined };
}

/** Preenche a composição com um modelo; os blocos continuam editáveis. */
export function aplicarModelo(s: State, c: Composicao, modeloId: string, o: { unidade?: string; hoje: string }): Composicao {
  const m = modelosDisponiveis(s, o.unidade, o.hoje).find((x) => x.id === modeloId);
  if (!m) return c;
  return { ...c, comercial: m.comercial, blocos: m.blocos.map((b, i) => ({ id: i + 1, categoria: b.categoria, cambio: b.cambio, quantidade: b.quantidade })), exames: m.incluiExames, modeloId: m.id };
}

/** Com um câmbio só na frota para a categoria, não há o que perguntar: ele já vale. */
export const cambioEfetivo = (s: State, b: Pick<BlocoForm, "categoria" | "cambio">) => {
  const daFrota = cambiosDaFrota(s, b.categoria);
  return b.cambio ?? (daFrota.length === 1 ? daFrota[0] : undefined);
};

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
  const comercial = c.comercial;
  c.blocos.forEach((original, i) => {
    if (!comercial || !usados.includes(original)) return;
    const b = { ...original, cambio: cambioEfetivo(s, original) };
    if (doModelo) { porBloco.push({ blocoId: b.id, linha: doModelo[i] }); return; }
    const chave = `${b.categoria}|${temCambio(b.categoria) ? b.cambio : ""}`;
    if (vistos.has(chave)) { porBloco.push({ blocoId: b.id, erro: "Este tipo de aula já está em outro bloco: some a quantidade lá." }); return; }
    const exames = c.exames && temExamePratico(comercial) ? { ...(primeiro && temExameTeorico(comercial) ? { teorico: 1 } : {}), ...(comExame.has(b.categoria) || b.categoria === "SIMULADOR" ? {} : { pratico: 1 }) } : undefined;
    const r = montarBloco(s, { categoria: b.categoria, cambio: b.cambio, quantidade: b.quantidade, precoManualCents: b.precoManualCents }, { comercial, unidade: o.unidade, hoje: o.hoje, usuarioId: b.autorizadoPorId ?? o.usuarioId }, exames);
    if (!r.ok) { porBloco.push({ blocoId: b.id, erro: r.erro, semPreco: r.semPreco }); return; }
    vistos.add(chave); comExame.add(b.categoria); primeiro = false;
    porBloco.push({ blocoId: b.id, linha: r.linha });
  });
  for (const x of porBloco) if (x.erro) pendencias.push(x.erro);
  const itens = [...porBloco.flatMap((x) => (x.linha ? [x.linha] : [])), ...c.extras];
  if (c.comercial === "pacote_simultaneo" && porBloco.filter((x) => x.linha).length < 2) pendencias.push("Pacote simultâneo precisa dos blocos de carro e de moto preenchidos.");
  if (c.blocos.length > 0 && !c.comercial) pendencias.push("Selecione como está contratando.");
  if (itens.length === 0) pendencias.push(c.comercial === "" ? "Selecione como está contratando ou escolha um serviço." : "Escolha a categoria, o câmbio e a quantidade, ou um serviço.");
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
