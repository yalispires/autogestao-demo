// Tabela de preços das aulas e modelos de pacote. Ordem de precedência de um bloco (a primeira que existir vale):
//   1. preço fechado do modelo (só se os blocos continuarem exatamente os do modelo);
//   2. promoção vigente para a quantidade exata;
//   3. preço de tabela para a quantidade exata;
//   4. quantidade sem preço próprio: a política escolhida (aula avulsa × quantidade, por aula da maior faixa menor, ou só com autorização);
//   5. preço digitado por gerente ou gestor.
// Dentro de 2 e 3: preço da unidade vale mais que o geral, e o da modalidade comercial mais que o "todas".
// O desconto da venda é aplicado uma única vez, depois, sobre o total comercial. Taxas nunca recebem desconto.
import { NOME_COMERCIAL, idDaAula, nomeDaAula } from "./linhas";
import { CATEGORIAS_AULA, categoriasDaModalidade, emStandby, nomeModalidade, temCambio, temVeiculo } from "./modalidades";
import type { AulaContratada, Cambio, ConfigPrecos, LinhaItem, ModalidadeComercial, ModeloPacote, OrigemPreco, PrecoAula, Resultado, State } from "./types";

const erro = (e: string): { ok: false; erro: string } => ({ ok: false, erro: e });
export const QUANTIDADES_RAPIDAS = [2, 5, 10, 20];
export const NOME_ORIGEM: Record<OrigemPreco, string> = {
  modelo: "preço fechado do modelo", promocao: "promoção", tabela: "tabela", faixa: "por aula da faixa menor", avulsa: "aula avulsa × quantidade", manual: "preço autorizado",
};
export const NOME_SEM_PRECO: Record<ConfigPrecos["semPreco"], string> = {
  avulsa: "Usar o preço da aula avulsa × quantidade", faixa_inferior: "Usar o preço por aula da maior faixa menor", autorizacao: "Exigir preço autorizado por gerente ou gestor",
};

export const configPrecos = (s: State): ConfigPrecos => s.config.precos ?? { versao: 0, itens: [], semPreco: "autorizacao" };
export const modelosDe = (s: State): ModeloPacote[] => s.config.modelos ?? [];
const vigente = (x: { de?: string; ate?: string }, hoje: string) => (!x.de || x.de <= hoje) && (!x.ate || x.ate >= hoje);

export interface PedidoPreco { categoria: string; cambio?: Cambio; comercial: ModalidadeComercial; quantidade: number; unidade?: string; hoje: string }
export interface PrecoAchado { precoCents: number; origem: OrigemPreco; precoId?: string }

/** O preço de tabela de um bloco, ou null quando só com preço autorizado. */
export function precificar(s: State, p: PedidoPreco): PrecoAchado | null {
  const cfg = configPrecos(s);
  const servem = cfg.itens.filter((x) => x.ativo && x.categoria === p.categoria && (!temCambio(p.categoria) || x.cambio === p.cambio)
    && (x.comercial === "todas" || x.comercial === p.comercial) && (!x.unidade || x.unidade === p.unidade) && vigente(x, p.hoje));
  const peso = (x: PrecoAula) => (x.promocao ? 4 : 0) + (x.unidade ? 2 : 0) + (x.comercial !== "todas" ? 1 : 0);
  const melhor = (qtd: number) => servem.filter((x) => x.quantidade === qtd).sort((a, b) => peso(b) - peso(a) || a.precoCents - b.precoCents)[0];
  const exato = melhor(p.quantidade);
  if (exato) return { precoCents: exato.precoCents, origem: exato.promocao ? "promocao" : "tabela", precoId: exato.id };
  if (cfg.semPreco === "avulsa") {
    const um = melhor(1);
    return um ? { precoCents: um.precoCents * p.quantidade, origem: "avulsa", precoId: um.id } : null;
  }
  if (cfg.semPreco === "faixa_inferior") {
    const faixa = [...new Set(servem.map((x) => x.quantidade))].filter((q) => q < p.quantidade).sort((a, b) => b - a)[0];
    if (!faixa) return null;
    const base = melhor(faixa)!;
    return { precoCents: Math.round((base.precoCents * p.quantidade) / faixa), origem: "faixa", precoId: base.id };
  }
  return null;
}

export interface BlocoPedido { categoria: string; cambio?: Cambio; quantidade: number; /** só quando não há preço de tabela ou o preço é negociado */ precoManualCents?: number }

export function erroDoBloco(b: BlocoPedido): string | null {
  if (!(CATEGORIAS_AULA as readonly string[]).includes(b.categoria)) return "Escolha a categoria.";
  if (temCambio(b.categoria) && b.cambio !== "manual" && b.cambio !== "automatico") return "Selecione manual ou automático.";
  if (!Number.isInteger(b.quantidade) || b.quantidade < 1 || b.quantidade > 200) return "A quantidade de aulas vai de 1 a 200.";
  return null;
}

export const temExameTeorico = (c: ModalidadeComercial) => c === "pacote_inicial" || c === "pacote_simultaneo";
/** Adição e mudança de categoria só fazem a prova prática; aula avulsa não inclui exame. */
export const temExamePratico = (c: ModalidadeComercial) => c !== "avulsa";

function erroDaCategoria(s: State, categoria: string, comercial: ModalidadeComercial, cambio?: Cambio): string | null {
  if (!emStandby(s, categoria) && categoriasDaModalidade(comercial).includes(categoria) && !temVeiculo(s, categoria, cambio)) return `Não há veículo ativo de ${nomeModalidade(categoria, cambio).replace(" (câmbio a conferir)", "")} na frota.`;
  if (emStandby(s, categoria)) return `${nomeModalidade(categoria, "manual").replace(/ manual$/, "")} está em standby: o gestor libera em Configurações e permissões.`;
  return categoriasDaModalidade(comercial).includes(categoria) ? null : `A categoria ${categoria} não vale para ${NOME_COMERCIAL[comercial].toLowerCase()}.`;
}

/** Monta a linha de venda de um bloco já precificado. */
export function linhaDeAula(s: State, a: AulaContratada, precoCents: number): LinhaItem {
  return { itemId: idDaAula(a), qtd: 1, nome: nomeDaAula(a), precoUnitCents: precoCents, aula: a };
}

export interface Contexto { comercial: ModalidadeComercial; unidade?: string; hoje: string; usuarioId: string }
const gerencia = (s: State, id: string) => { const f = s.funcionarios.find((x) => x.id === id && x.ativo); return !!f && (f.cargo === "gestor" || f.cargo === "gerente"); };

/** Bloco → linha com o preço aplicável. Preço digitado exige gerente/gestor. */
export function montarBloco(s: State, b: BlocoPedido, c: Contexto, exames?: AulaContratada["exames"]): { ok: true; linha: LinhaItem } | { ok: false; erro: string; semPreco?: boolean } {
  const e = erroDoBloco(b) ?? erroDaCategoria(s, b.categoria, c.comercial, b.cambio);
  if (e) return erro(e);
  const base = { categoria: b.categoria, ...(temCambio(b.categoria) ? { cambio: b.cambio } : {}), quantidade: b.quantidade, comercial: c.comercial, versaoTabela: configPrecos(s).versao, ...(exames && (exames.teorico || exames.pratico) ? { exames } : {}) };
  if (b.precoManualCents !== undefined) {
    if (!gerencia(s, c.usuarioId)) return erro("Preço fora da tabela precisa de gerente ou gestor.");
    if (!Number.isInteger(b.precoManualCents) || b.precoManualCents <= 0) return erro("Informe o preço autorizado.");
    return { ok: true, linha: linhaDeAula(s, { ...base, origemPreco: "manual", autorizadoPorId: c.usuarioId }, b.precoManualCents) };
  }
  const p = precificar(s, { ...b, comercial: c.comercial, unidade: c.unidade, hoje: c.hoje });
  if (!p) return { ok: false, erro: `Não há preço cadastrado para ${b.quantidade} aula(s) de ${nomeModalidade(b.categoria, b.cambio)}.`, semPreco: true };
  return { ok: true, linha: linhaDeAula(s, { ...base, origemPreco: p.origem, precoId: p.precoId }, p.precoCents) };
}

// ---------------- Modelos ----------------
export const modelosDisponiveis = (s: State, unidade: string | undefined, hoje: string) =>
  modelosDe(s).filter((m) => m.ativo && vigente(m, hoje) && (!m.unidades?.length || (!!unidade && m.unidades.includes(unidade))))
    .sort((a, b) => Number(b.favorito) - Number(a.favorito) || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));

/** Reparte o preço fechado entre os blocos na proporção do preço de tabela (sem tabela, por quantidade de aulas). Os centavos fecham no 1º. */
export function repartirPrecoFechado(s: State, m: ModeloPacote, unidade: string | undefined, hoje: string): number[] {
  const tabela = m.blocos.map((b) => precificar(s, { ...b, comercial: m.comercial, unidade, hoje })?.precoCents ?? 0);
  const pesos = tabela.every((x) => x > 0) ? tabela : m.blocos.map((b) => b.quantidade);
  const soma = pesos.reduce((a, x) => a + x, 0), total = m.precoFechadoCents ?? 0;
  const partes = pesos.map((p) => Math.floor((total * p) / soma));
  partes[0] += total - partes.reduce((a, x) => a + x, 0);
  return partes;
}

const examesDoModelo = (m: Pick<ModeloPacote, "incluiExames" | "comercial">, i: number) => (m.incluiExames && temExamePratico(m.comercial) ? { ...(i === 0 && temExameTeorico(m.comercial) ? { teorico: 1 } : {}), pratico: 1 } : undefined);

/** As linhas que o modelo preenche. Blocos sem preço voltam em "semPreco" para a tela pedir autorização. */
export function linhasDoModelo(s: State, modeloId: string, c: Omit<Contexto, "comercial">): { ok: true; linhas: LinhaItem[]; semPreco: BlocoPedido[]; comercial: ModalidadeComercial } | { ok: false; erro: string } {
  const m = modelosDisponiveis(s, c.unidade, c.hoje).find((x) => x.id === modeloId);
  if (!m) return erro("Este modelo não está disponível nesta unidade ou saiu da vigência.");
  const linhas: LinhaItem[] = [], semPreco: BlocoPedido[] = [];
  const fechado = m.precoFechadoCents !== undefined ? repartirPrecoFechado(s, m, c.unidade, c.hoje) : null;
  m.blocos.forEach((b, i) => {
    const exames = examesDoModelo(m, i);
    if (fechado) {
      linhas.push(linhaDeAula(s, { ...b, comercial: m.comercial, origemPreco: "modelo", modeloId: m.id, versaoTabela: configPrecos(s).versao, ...(exames ? { exames } : {}) }, fechado[i]));
      return;
    }
    const r = montarBloco(s, b, { ...c, comercial: m.comercial }, exames);
    if (r.ok) linhas.push({ ...r.linha, aula: { ...r.linha.aula!, modeloId: m.id } }); else semPreco.push(b);
  });
  return { ok: true, linhas, semPreco, comercial: m.comercial };
}

/**
 * Confere os blocos de uma venda ou proposta nova (a regra vale aqui, não só na tela): preço igual ao da tabela ou do modelo,
 * ou preço autorizado por gerente/gestor. Linha de catálogo com aula sem câmbio não pode ser vendida.
 */
export function errosDasLinhas(s: State, itens: LinhaItem[], o: { unidade?: string; hoje: string }): string | null {
  const modelos = new Map<string, LinhaItem[]>();
  for (const l of itens) {
    if (!l.aula) {
      const it = s.catalogo.find((x) => x.id === l.itemId);
      if (it?.creditos?.some((c) => c.servico === "aula_pratica" && (!c.categoria || (temCambio(c.categoria) && !c.cambio)))) return `“${it.nome}” não diz se as aulas são manuais ou automáticas. Monte as aulas no montador ou ajuste o cadastro do item.`;
      continue;
    }
    const a = l.aula;
    const e = erroDoBloco(a) ?? erroDaCategoria(s, a.categoria, a.comercial, a.cambio);
    if (e) return e;
    if (a.exames?.teorico && !temExameTeorico(a.comercial)) return "A prova teórica só vem na primeira habilitação.";
    if (a.exames?.pratico && !temExamePratico(a.comercial)) return "Aula avulsa não inclui exame.";
    if (l.qtd !== 1 || l.precoUnitCents === undefined) return "Bloco de aulas inválido: monte de novo.";
    if (a.origemPreco === "manual") {
      if (!a.autorizadoPorId || !gerencia(s, a.autorizadoPorId)) return "Preço fora da tabela precisa de gerente ou gestor.";
      if (!Number.isInteger(l.precoUnitCents) || l.precoUnitCents <= 0) return "Informe o preço autorizado.";
    } else if (a.origemPreco === "modelo") {
      modelos.set(a.modeloId ?? "", [...(modelos.get(a.modeloId ?? "") ?? []), l]);
    } else if (precificar(s, { ...a, unidade: o.unidade, hoje: o.hoje })?.precoCents !== l.precoUnitCents) {
      return `O preço de ${nomeDaAula(a)} mudou na tabela. Monte o bloco de novo para usar o preço atual.`;
    }
  }
  for (const [id, linhas] of modelos) {
    const m = modelosDisponiveis(s, o.unidade, o.hoje).find((x) => x.id === id);
    const partes = m?.precoFechadoCents !== undefined ? repartirPrecoFechado(s, m, o.unidade, o.hoje) : null;
    const igual = m && partes && linhas.length === m.blocos.length && m.blocos.every((b, i) => linhas.some((l) => l.aula!.categoria === b.categoria && l.aula!.cambio === b.cambio && l.aula!.quantidade === b.quantidade && l.aula!.comercial === m.comercial && l.precoUnitCents === partes[i]));
    if (!igual) return "O preço fechado do modelo só vale com os blocos do modelo. Monte de novo.";
  }
  return null;
}

// ---------------- Cadastro (gestor) ----------------
const soGestor = (s: State, id: string) => (s.funcionarios.find((f) => f.id === id && f.ativo)?.cargo === "gestor" ? null : "Só o gestor altera preços e modelos.");
const registrar = (s: State, texto: string, usuarioId: string, hoje: string, config: Partial<State["config"]>): Resultado =>
  ({ ok: true, state: { ...s, config: { ...s.config, ...config, alteracoes: [...s.config.alteracoes, { em: hoje, porId: usuarioId, texto }] } } });

/** Cria, altera ou (preço vazio) remove um preço. Cada mudança aumenta a versão da tabela; vendas antigas não mudam. */
export function salvarPreco(s: State, d: Omit<PrecoAula, "id" | "ativo"> & { id?: string; remover?: boolean; usuarioId: string; hoje: string }): Resultado {
  const p = soGestor(s, d.usuarioId); if (p) return erro(p);
  const cfg = configPrecos(s);
  const { usuarioId, hoje, remover, id, ...dados } = d;
  const antigo = cfg.itens.find((x) => x.id === id) ?? cfg.itens.find((x) => !id && x.categoria === dados.categoria && x.cambio === dados.cambio && x.comercial === dados.comercial && x.quantidade === dados.quantidade && x.unidade === dados.unidade && !!x.promocao === !!dados.promocao);
  const texto = `${nomeModalidade(dados.categoria, dados.cambio)}, ${dados.quantidade} aula(s)${dados.promocao ? " (promoção)" : ""}`;
  if (remover) {
    if (!antigo) return erro("Preço não encontrado.");
    return registrar(s, `Preço retirado: ${texto}`, usuarioId, hoje, { precos: { ...cfg, versao: cfg.versao + 1, itens: cfg.itens.filter((x) => x.id !== antigo.id) } });
  }
  const e = erroDoBloco(dados); if (e) return erro(e);
  if (!Number.isInteger(dados.precoCents) || dados.precoCents <= 0) return erro("Informe um preço maior que zero.");
  if (dados.de && dados.ate && dados.ate < dados.de) return erro("O fim da vigência não pode ser antes do começo.");
  if (dados.promocao && !dados.ate) return erro("Promoção precisa de data final.");
  const novo: PrecoAula = { ...dados, id: antigo?.id ?? `PR${cfg.versao + 1}-${cfg.itens.length + 1}`, ativo: true };
  const itens = antigo ? cfg.itens.map((x) => (x.id === antigo.id ? novo : x)) : [...cfg.itens, novo];
  return registrar(s, `Preço ${antigo ? "alterado" : "cadastrado"}: ${texto} = ${(dados.precoCents / 100).toFixed(2).replace(".", ",")}`, usuarioId, hoje, { precos: { ...cfg, versao: cfg.versao + 1, itens } });
}

export function definirPoliticaSemPreco(s: State, semPreco: ConfigPrecos["semPreco"], o: { usuarioId: string; hoje: string }): Resultado {
  const p = soGestor(s, o.usuarioId); if (p) return erro(p);
  const cfg = configPrecos(s);
  return registrar(s, `Quantidade sem preço: ${NOME_SEM_PRECO[semPreco]}`, o.usuarioId, o.hoje, { precos: { ...cfg, versao: cfg.versao + 1, semPreco } });
}

export function salvarModelo(s: State, d: Omit<ModeloPacote, "id"> & { id?: string; usuarioId: string; hoje: string }): Resultado {
  const p = soGestor(s, d.usuarioId); if (p) return erro(p);
  const { usuarioId, hoje, id, ...dados } = d;
  if (dados.nome.trim().length < 3) return erro("Dê um nome ao modelo.");
  if (dados.blocos.length === 0) return erro("Inclua ao menos um bloco de aulas.");
  for (const b of dados.blocos) { const e = erroDoBloco(b); if (e) return erro(e); }
  if (dados.precoFechadoCents !== undefined && (!Number.isInteger(dados.precoFechadoCents) || dados.precoFechadoCents <= 0)) return erro("O preço fechado precisa ser maior que zero (ou deixe vazio).");
  if (dados.de && dados.ate && dados.ate < dados.de) return erro("O fim da vigência não pode ser antes do começo.");
  const lista = modelosDe(s);
  if (lista.some((m) => m.id !== id && m.ativo && m.nome.toLowerCase() === dados.nome.trim().toLowerCase())) return erro("Já existe um modelo ativo com esse nome.");
  const novoId = id ?? `MOD${s.seq + 1}`;
  const modelo: ModeloPacote = { ...dados, nome: dados.nome.trim(), id: novoId };
  const r = registrar({ ...s, seq: id ? s.seq : s.seq + 1 }, `Modelo ${id ? "alterado" : "criado"}: ${modelo.nome}`, usuarioId, hoje, { modelos: id ? lista.map((m) => (m.id === id ? modelo : m)) : [...lista, modelo] });
  return r.ok ? { ...r, id: novoId } : r;
}
