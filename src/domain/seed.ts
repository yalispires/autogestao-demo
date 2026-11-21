// DADOS 100% FICTÍCIOS. CPFs abaixo são inventados (não correspondem a pessoas reais).
import { adicionarPreLista, agendarAula, marcarExame, registrarPresenca, registrarResultado } from "./agenda";
import { criarViagem } from "./frota";
import { criarPendencia } from "./pendencias";
import { confirmarMovimento, criarContaPagar, enviarParaAssinatura, gerarContrato, gerarFinanceiro, registrarAssinatura, registrarRecebimento } from "./finance";
import { catalogoPadrao, regrasPadrao } from "./padroes";
import type { Resultado, State } from "./types";

/** Data fixa dos dados de demonstração (não depende do relógio do computador, para a demonstração e os testes serem sempre iguais). */
export const HOJE = "2026-11-15";

const base: State = {
  seq: 100,
  funcionarios: [
    { id: "F1", nome: "Marcos Lima", cargo: "gestor", unidade: "Unidade Centro", ativo: true },
    { id: "F2", nome: "Paula Souza", cargo: "gerente", unidade: "Unidade Norte", ativo: true },
    { id: "F3", nome: "Carla Dias", cargo: "atendente", unidade: "Unidade Centro", ativo: true },
    { id: "F4", nome: "Rafael Torres", cargo: "instrutor", unidade: "Unidade Centro", ativo: true, cidades: ["Centro", "Norte"] },
    { id: "F5", nome: "Diego Rocha", cargo: "atendente", unidade: "Unidade Serra", ativo: true },
    { id: "F6", nome: "Fernanda Alves", cargo: "atendente", unidade: "Unidade Vale", ativo: false },
    { id: "F8", nome: "Bruno Teixeira", cargo: "instrutor", unidade: "Unidade Serra", ativo: true, cidades: ["Serra", "Vale"] },
    { id: "F9", nome: "Marcelo Reis", cargo: "instrutor", unidade: "Unidade Vale", ativo: true, cidades: ["Vale"] },
    { id: "F7", nome: "Luciana Prado", cargo: "instrutor", unidade: "Unidade Norte", ativo: true, cidades: ["Norte"] },
  ],
  catalogo: catalogoPadrao,

  leads: [
    { id: "L1", nome: "Bruno Mendes", whatsapp: "(11) 90000-0001", categoria: "B", unidade: "Unidade Centro", origem: "Indicação", indicadoPor: "Joana Alves (aluna)", responsavelId: "F3", etapa: "orcamento", proximoContato: "2026-11-16", obs: "Quer começar em dezembro.", historico: [{ em: "2026-11-10", texto: "Interessado cadastrado" }] },
    { id: "L2", nome: "Larissa Prado", whatsapp: "(11) 90000-0002", categoria: "A", unidade: "Unidade Norte", origem: "Instagram", responsavelId: "F2", etapa: "negociacao", proximoContato: "2026-11-17", obs: "", historico: [] },
    { id: "L3", nome: "Tiago Nunes", whatsapp: "(11) 90000-0003", categoria: "AB", unidade: "Unidade Centro", origem: "Fachada", responsavelId: "F3", etapa: "novo", obs: "", historico: [] },
    { id: "L4", nome: "Eduarda Reis", whatsapp: "(11) 90000-0004", categoria: "B", unidade: "Unidade Serra", origem: "Instrutor", indicadoPor: "Rafael Torres (instrutor)", responsavelId: "F4", etapa: "em_atendimento", obs: "Proposta registrada pelo instrutor.", historico: [] },
    { id: "L5", nome: "Pedro Gomes", whatsapp: "(11) 90000-0005", categoria: "B", unidade: "Unidade Vale", origem: "Google", responsavelId: "F6", etapa: "aguardando", obs: "", historico: [] },
    { id: "L6", nome: "Helena Costa", whatsapp: "(11) 90000-0006", categoria: "B", unidade: "Unidade Centro", origem: "Indicação", responsavelId: "F3", etapa: "perdido", obs: "Foi para outra autoescola.", historico: [] },
  ],
  orcamentos: [
    { id: "O1", leadId: "L1", responsavelId: "F3", status: "enviado", versoes: [{ n: 1, itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], descontoCents: 10000, entradaCents: 60000, parcelas: 6, validade: "2026-12-15", criadoEm: "2026-11-12", criadoPorId: "F3" }] },
  ],
  alunos: [
    { id: "A10", codigo: "AL-000001", nome: "Joana Alves", cpf: "11144477735", telefone: "(11) 90000-0010", unidade: "Unidade Centro" },
    { id: "A11", codigo: "AL-000002", nome: "Caio Ribeiro", cpf: "52998224725", telefone: "(11) 90000-0011", unidade: "Unidade Norte", email: "caio.exemplo@email.test", nascimento: "1998-03-14", sexo: "Masculino", nomeMae: "Márcia Ribeiro", nomePai: "Paulo Ribeiro", nacionalidade: "Brasileira", naturalidade: { estado: "SP", cidade: "Cidade Norte" }, documento: { tipo: "Carteira de identidade", numero: "00.000.001-0", orgao: "SSP", uf: "SP", expedicao: "2015-06-10" }, endereco: { cep: "01001000", rua: "Rua das Flores", numero: "120", complemento: "Casa 2", bairro: "Centro", cidade: "Cidade Norte", uf: "SP" } },
    { id: "A12", codigo: "AL-000003", nome: "Marta Freitas", cpf: "39053344705", telefone: "(11) 90000-0012", unidade: "Unidade Vale" },
  ],
  matriculas: [
    { id: "M1", alunoId: "A10", categoria: "B", tipoProcesso: "Primeira habilitação", status: "ativa", vendaId: "V1" },
    { id: "M2", alunoId: "A11", categoria: "AB", tipoProcesso: "Primeira habilitação", status: "ativa", vendaId: "V2" },
  ],
  vendas: [
    // Matrícula realizada pela atendente, negociada por ela, recebida no caixa dela.
    { id: "V1", alunoId: "A10", tipo: "matricula_completa", itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], comercialCents: 280000, taxasCents: 30000, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", matriculaId: "M1", criadaEm: "2026-11-12", unidade: "Unidade Centro", pagamento: { entradaCents: 100000, entradaForma: "pix", parcelas: 5, restanteForma: "promissoria" }, autoria: [] },
    // Gestor negociou por telefone; gerente participou; atendente concluiu e recebeu.
    { id: "V2", alunoId: "A11", tipo: "matricula_completa", itens: [{ itemId: "P2", qtd: 1 }, { itemId: "T1", qtd: 1 }], comercialCents: 360000, taxasCents: 30000, descontoCents: 0, negociadorId: "F1", participantesIds: ["F2"], operadorId: "F3", caixaId: "F3", matriculaId: "M2", criadaEm: "2026-11-05", unidade: "Unidade Norte", pagamento: { entradaCents: 390000, entradaForma: "cartao", parcelas: 1, restanteForma: "cartao" }, autoria: [] },
    // Instrutor vendeu R$ 1.000 (aulas + curso); atendente recebeu: venda é do instrutor.
    { id: "V3", alunoId: "A12", tipo: "venda_rapida", itens: [{ itemId: "A3", qtd: 1 }, { itemId: "A2", qtd: 5 }], comercialCents: 100000, taxasCents: 0, descontoCents: 0, negociadorId: "F4", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: "2026-11-08", unidade: "Unidade Centro", pagamento: { entradaCents: 40000, entradaForma: "dinheiro", parcelas: 2, restanteForma: "promissoria" }, autoria: [] },
    // Funcionária hoje inativa: histórico preservado.
    { id: "V4", alunoId: "A12", tipo: "venda_rapida", itens: [{ itemId: "A1", qtd: 1 }, { itemId: "T2", qtd: 1 }], comercialCents: 45000, taxasCents: 22000, descontoCents: 0, negociadorId: "F6", participantesIds: [], operadorId: "F6", caixaId: "F6", criadaEm: "2026-10-20", unidade: "Unidade Vale", pagamento: { entradaCents: 20000, entradaForma: "pix", parcelas: 2, restanteForma: "boleto" }, autoria: [] },
  ],
  agenda: { aulas: [], exames: [], bloqueios: [] },
  preferencias: { veiculosExibidos: {} },
  prelista: [],
  pendencias: [],
  // Regras iniciais ILUSTRATIVAS (configuráveis na tela "Regras de agenda"; políticas reais estão pendentes).
  config: regrasPadrao,
  cadastro: {
    cidades: ["Centro", "Norte", "Serra", "Vale"].map((nome) => ({ nome, unidade: true })),
    distancias: { "Centro|Norte": 90, "Centro|Serra": 120, "Centro|Vale": 60, "Norte|Serra": 150, "Norte|Vale": 100, "Serra|Vale": 110 },
    locais: [], velocidadeMediaKmH: 60,
  },
  frota: {
    veiculos: [
      { id: "VE1", tipo: "carro", categoria: "B", marca: "HYUNDAI", modelo: "HB20", placa: "ABC-1A23", automatico: true, cidadeBase: "Centro", kmAtual: 48210, ativo: true },
      { id: "VE2", tipo: "carro", categoria: "B", marca: "FIAT", modelo: "MOBI", placa: "ABD-2B34", automatico: false, cidadeBase: "Norte", kmAtual: 61050, ativo: true },
      { id: "VE3", tipo: "carro", categoria: "B", marca: "FIAT", modelo: "MOBI", placa: "ABE-3C45", automatico: false, cidadeBase: "Serra", kmAtual: 55780, ativo: true },
      { id: "VE4", tipo: "moto", categoria: "A", marca: "YAMAHA", modelo: "FACTOR", placa: "ABF-4D56", automatico: false, cidadeBase: "Centro", kmAtual: 22400, ativo: true },
      { id: "VE5", tipo: "moto", categoria: "A", marca: "HONDA", modelo: "BIZ", placa: "ABG-5E67", automatico: false, cidadeBase: "Vale", kmAtual: 18900, ativo: true },
      { id: "VE6", tipo: "carreta", categoria: "E", marca: "FORD", modelo: "CARGO", placa: "ABH-6F78", automatico: false, cidadeBase: "Norte", kmAtual: 120300, ativo: true },
      { id: "VE7", tipo: "onibus", categoria: "D", marca: "VOLKSWAGEN", modelo: "NEOBUS", placa: "ABI-7G89", automatico: false, cidadeBase: "Vale", kmAtual: 98500, ativo: true },
      { id: "VE8", tipo: "simulador", categoria: "SIMULADOR", marca: "—", modelo: "SIMULADOR 01", placa: "SIM-0001", automatico: false, cidadeBase: "Centro", kmAtual: 0, ativo: true },
    ],
    grades: ["VE1", "VE2", "VE3", "VE4", "VE5", "VE6", "VE7", "VE8"].map((veiculoId) => ({ veiculoId, horaInicio: "07:00", horaFim: "18:00", duracaoMin: 50, intervaloMin: 10 })),
    vinculos: [{ veiculoId: "VE1", instrutorId: "F4" }, { veiculoId: "VE2", instrutorId: "F7" }, { veiculoId: "VE3", instrutorId: "F8" }, { veiculoId: "VE4", instrutorId: "F4" }, { veiculoId: "VE5", instrutorId: "F9" }, { veiculoId: "VE6", instrutorId: "F7" }, { veiculoId: "VE7", instrutorId: "F9" }, { veiculoId: "VE8", instrutorId: "F8" }],
    viagens: [], kms: [],
  },
  fin: {
    contas: [
      { id: "CX1", nome: "Caixa — Carla (Centro)", tipo: "caixa", donoId: "F3", unidade: "Unidade Centro", saldoInicialCents: 0 },
      { id: "CX2", nome: "Caixa — Diego (Serra)", tipo: "caixa", donoId: "F5", unidade: "Unidade Serra", saldoInicialCents: 0 },
      { id: "CX3", nome: "Caixa — Fernanda (Vale, inativa)", tipo: "caixa", donoId: "F6", unidade: "Unidade Vale", saldoInicialCents: 0 },
      { id: "COFRE", nome: "Cofre", tipo: "cofre", saldoInicialCents: 0 },
      { id: "BCO1", nome: "Banco — conta principal", tipo: "banco", saldoInicialCents: 3000000 },
      { id: "BCO2", nome: "Banco — conta de taxas", tipo: "banco", saldoInicialCents: 500000 },
    ],
    recebiveis: [], movimentos: [], repasses: [], contasPagar: [], fechamentos: [], contratos: [], creditos: [],
  },
};

function certo(r: Resultado): State {
  if (!r.ok) throw new Error(`Seed inválido: ${r.erro}`);
  return r.state;
}

/** Gera o financeiro dos dados de exemplo usando as MESMAS regras do sistema (coerência entre telas). */
function montar(b: State): State {
  let s = b;
  const dias: Record<string, number> = { V4: 15 }; // 1ª parcela da V4 vence cedo para demonstrar atraso/bloqueio
  for (const v of b.vendas) s = gerarFinanceiro(s, v, { primeiroVencDias: dias[v.id] });
  for (const m of b.matriculas) s = gerarContrato(s, m.id, b.vendas.find((v) => v.id === m.vendaId)!.criadaEm);
  const ct = (m: string) => s.fin.contratos.find((c) => c.matriculaId === m)!.id;
  s = certo(registrarAssinatura(certo(enviarParaAssinatura(s, ct("M1"))), ct("M1"))); // M1: assinado
  s = certo(enviarParaAssinatura(s, ct("M2")));                                       // M2: enviado, aguardando assinatura
  const entrada = (vendaId: string) => s.fin.recebiveis.find((r) => r.vendaId === vendaId && r.descricao === "Entrada")!;
  // V1: Pix informado, mas AINDA NÃO confirmado (não entra no caixa nem libera créditos)
  s = certo(registrarRecebimento(s, { recebivelId: entrada("V1").id, valorCents: 100000, meio: "pix", contaId: "BCO1", hoje: "2026-11-12", usuarioId: "F3" }));
  // V2: cartão, confirmado pelo gestor
  s = certo(registrarRecebimento(s, { recebivelId: entrada("V2").id, valorCents: 390000, meio: "cartao", contaId: "BCO1", hoje: "2026-11-05", usuarioId: "F3" }));
  s = certo(confirmarMovimento(s, s.fin.movimentos.at(-1)!.id, "F1"));
  // V3: dinheiro na mão da atendente (confirmado: fica no caixa físico CX1)
  s = certo(registrarRecebimento(s, { recebivelId: entrada("V3").id, valorCents: 40000, meio: "dinheiro", contaId: "CX1", hoje: "2026-11-08", usuarioId: "F3" }));
  // V4: Pix confirmado; parcelas vencidas depois disso
  s = certo(registrarRecebimento(s, { recebivelId: entrada("V4").id, valorCents: 20000, meio: "pix", contaId: "BCO1", hoje: "2026-10-20", usuarioId: "F1" }));
  s = certo(confirmarMovimento(s, s.fin.movimentos.at(-1)!.id, "F1"));
  // Contas a pagar (exemplos A–D do documento)
  const cp = (d: Parameters<typeof criarContaPagar>[1]) => { s = certo(criarContaPagar(s, d)); };
  cp({ fornecedor: "Companhia de Energia", categoria: "energia", unidade: "Unidade Centro", descricao: "Conta de energia", vencimento: "2026-11-20", valorCents: 42000, recorrente: true, responsavelId: "F1" });
  cp({ fornecedor: "Imobiliária Central", categoria: "aluguel", unidade: "Unidade Centro", descricao: "Aluguel", vencimento: "2026-11-10", valorCents: 250000, recorrente: true, responsavelId: "F1" });
  cp({ fornecedor: "Provedor Net", categoria: "internet", unidade: "Unidade Norte", descricao: "Internet", vencimento: "2026-11-25", valorCents: 18000, recorrente: true, responsavelId: "F2" });
  // Caio (A11, V2 quitada): médico e psicológico aprovados, teórico aprovado, 2 aulas feitas e 1 agendada
  const exame = (tipo: "medico" | "psicologico" | "teorico", data: string, hora: string, local: string, protocolo: string, hoje: string) => {
    s = certo(marcarExame(s, { alunoId: "A11", tipo, data, hora, cidade: "Norte", local, protocolo, hoje, usuarioId: "F3" }));
    s = certo(registrarResultado(s, s.agenda.exames.at(-1)!.id, "aprovado"));
  };
  exame("medico", "2026-11-02", "08:00", "Clínica Saúde", "C-000041", "2026-11-02");
  exame("psicologico", "2026-11-03", "09:00", "Clínica Saúde", "C-000042", "2026-11-03");
  exame("teorico", "2026-11-10", "09:00", "Banca Municipal", "P-000123", "2026-11-06");
  for (const [data, hora] of [["2026-11-11", "07:00"], ["2026-11-12", "08:00"]]) {
    s = certo(agendarAula(s, { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", data, hora, hoje: data, usuarioId: "F3" }));
    s = certo(registrarPresenca(s, s.agenda.aulas.at(-1)!.id, "realizada"));
  }
  s = certo(agendarAula(s, { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", data: "2026-11-17", hora: "08:00", hoje: HOJE, usuarioId: "F3" }));
  // Viagens planejadas (a Serra recebe o HB20 para treino; a Vale recebe o MOBI da Serra)
  s = certo(criarViagem(s, { veiculoId: "VE1", destino: "Norte", saida: "2026-11-18 07:00", motoristaIdaId: "F4", motoristaVoltaId: "F7", meioRetorno: "carona", motivo: "treinamento", usuarioId: "F3" }));
  s = certo(criarViagem(s, { veiculoId: "VE3", destino: "Vale", saida: "2026-11-19 14:00", motoristaIdaId: "F8", meioRetorno: "rodoviario", motivo: "prova", usuarioId: "F3" }));
  // Pré-lista: Caio já pode ir ao prático; Joana ainda tem pendências para o teórico
  s = certo(adicionarPreLista(s, { alunoId: "A11", tipo: "pratico", dataPrevista: "2026-11-27", hoje: HOJE, usuarioId: "F3" }));
  s = certo(adicionarPreLista(s, { alunoId: "A10", tipo: "teorico", hoje: HOJE, usuarioId: "F3" }));
  s = certo(criarPendencia(s, { titulo: "Conferir comprovante de endereço da Marta", alunoId: "A12", unidade: "Unidade Vale", responsavelId: "F3", prazo: "2026-11-17", prioridade: "media", hoje: HOJE, usuarioId: "F2" }));
  return s;
}

export const seed: State = montar(base);
