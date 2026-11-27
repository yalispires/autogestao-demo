// Modelos da Fase 2. Valores SEMPRE em centavos inteiros. Dados em memória (simulado).
export type Cargo = "gestor" | "gerente" | "atendente" | "instrutor";
export type TipoVenda = "matricula_completa" | "venda_rapida";
export type GrupoCatalogo = "pacote" | "avulso" | "taxa";

export interface Funcionario {
  id: string; nome: string; cargo: Cargo; unidade: string;
  ativo: boolean; // inativos permanecem em históricos e relatórios
  /** Cidades onde o instrutor pode dar aula. Sem isso, vale só a cidade da unidade. */
  cidades?: Cidade[];
}

export interface ItemCatalogo {
  id: string; nome: string; grupo: GrupoCatalogo; precoCents: number;
  tipoVenda: TipoVenda; // taxas são repasse e nunca contam como venda comercial
  creditos?: { servico: ServicoCredito; qtd: number; categoria?: string; cambio?: Cambio }[]; // créditos que o item gera (valores ILUSTRATIVOS)
  categoria?: string;  // categoria de habilitação do item (vazio = serve para todas)
  material?: boolean;  // material didático: controla o protocolo de entrega
  ativo?: boolean;     // false = fora das telas de venda (histórico preservado)
}

export type EtapaFunil =
  | "novo" | "em_atendimento" | "orcamento" | "negociacao" | "aguardando" | "convertido" | "perdido";

/** Linha do histórico da negociação (a única: tela, pendências e relatórios leem daqui). Campos extras ausentes em dados antigos. */
export interface Interacao {
  em: string; texto: string; porId?: string; hora?: string;
  tipo?: "cadastro" | "contato" | "retorno" | "status" | "versao" | "responsavel" | "apoio" | "encerramento" | "reabertura" | "venda";
  canal?: string; resultado?: string; orcId?: string; de?: string; para?: string;
}
export interface Desfecho { tipo: "perdida" | "sem_resposta" | "arquivada"; motivo?: string; obs?: string; em: string; porId: string }
export interface RegrasComercial {
  validadeDias: number; /** Prazos sugeridos de retorno, em dias úteis (1º, 2º, 3º...). */ retornoDias: number[];
  alertaVencimentoDias: number; paradoDias: number; motivosPerda: string[];
  /** O que a atendente enxerga: as negociações da unidade dela (além das próprias) ou só as próprias. */ atendenteVe: "unidade" | "proprias";
}
export interface Lead {
  id: string; nome: string; whatsapp: string; categoria: string; unidade: string; origem: string;
  indicadoPor?: string; // preenchido quando a origem é "Indicação"
  cpf?: string; email?: string; telefone?: string; // vindos do orçamento
  responsavelId: string; etapa: EtapaFunil; proximoContato?: string; obs: string; historico: Interacao[];
  /** Quem faz o retorno, quando não é o responsável comercial (férias, redistribuição). Não muda o crédito da venda. */
  acompanhaPorId?: string; proximaAcao?: string; /** O cliente pediu para não receber retornos. */ semAcompanhamento?: boolean;
  desfecho?: Desfecho; /** Quem apoiou a negociação. */ participantesIds?: string[]; /** Venda feita direto do interessado, sem proposta. */ vendaId?: string;
}

/** Como o serviço foi comprado (diferente do tipo de aula, que é o direito de uso). */
export type ModalidadeComercial = "pacote_inicial" | "pacote_simultaneo" | "adicao" | "mudanca" | "avulsa";
/** De onde veio o preço de um bloco de aulas montado. */
export type OrigemPreco = "modelo" | "promocao" | "tabela" | "faixa" | "avulsa" | "manual";
/** Um bloco de aulas montado na venda: a quantidade fica aqui e a linha tem qtd 1; o preço é o do bloco inteiro. */
export interface AulaContratada {
  categoria: string; cambio?: Cambio; quantidade: number; comercial: ModalidadeComercial;
  origemPreco: OrigemPreco; versaoTabela: number; precoId?: string; modeloId?: string;
  /** Preço definido à mão: quem autorizou. */ autorizadoPorId?: string;
  /** Marcações de exame que vão junto com o bloco (sem preço à parte). */ exames?: { teorico?: number; pratico?: number };
}
export interface LinhaItem {
  itemId: string; qtd: number;
  /** Nome e preço como foram vendidos (mudar o catálogo não altera venda antiga). */ nome?: string; precoUnitCents?: number;
  aula?: AulaContratada;
}

export interface PrecoAula {
  id: string; categoria: string; cambio?: Cambio; comercial: ModalidadeComercial | "todas";
  /** Quantidade de aulas deste preço (1 = aula avulsa). */ quantidade: number;
  /** Preço do conjunto inteiro. */ precoCents: number;
  unidade?: string; de?: string; ate?: string; promocao?: boolean; ativo: boolean;
}
export interface ConfigPrecos {
  versao: number; itens: PrecoAula[];
  /** Quantidade sem preço próprio: usar o da aula avulsa, o por aula da maior faixa menor, ou exigir preço autorizado. */
  semPreco: "avulsa" | "faixa_inferior" | "autorizacao";
}
export interface ModeloPacote {
  id: string; nome: string; comercial: ModalidadeComercial;
  blocos: { categoria: string; cambio?: Cambio; quantidade: number }[];
  incluiExames: boolean; precoFechadoCents?: number; favorito: boolean; ativo: boolean; de?: string; ate?: string; unidades?: string[];
}
/** Crédito de aula convertido de um câmbio para outro. */
export interface ConversaoCredito {
  id: string; em: string; porId: string; alunoId: string; vendaId: string; categoria: string; de?: Cambio; para?: Cambio; quantidade: number;
  valorOrigemCents: number; valorDestinoCents: number; diferencaCents: number; cobrancaId?: string; justificativa: string;
}
export interface Aprovacao { porId: string; em: string; justificativa: string }
export interface OrcVersao {
  n: number; itens: LinhaItem[]; descontoCents: number; entradaCents: number; parcelas: number;
  validade: string; criadoEm: string; criadoPorId: string; aprovacaoDesconto?: Aprovacao;
  /** Preço de cada item quando a versão foi feita (mudar o catálogo não muda proposta já apresentada). Ausente em dados antigos. */
  precos?: Record<string, number>; /** Por que esta versão substituiu a anterior. */ motivo?: string;
}
export type StatusOrc = "rascunho" | "enviado" | "negociacao" | "aprovado" | "convertido" | "recusado" | "cancelado" | "indefinido";
export interface Orcamento {
  id: string; leadId: string; responsavelId: string; status: StatusOrc;
  versoes: OrcVersao[]; vendaId?: string;
  apresentadoEm?: string; atualizadoEm?: string; encerramento?: { motivo: string; obs?: string; em: string; porId: string };
}

export interface Endereco { cep: string; rua: string; numero: string; complemento?: string; bairro: string; cidade: string; uf: string }
export interface Documento { tipo: string; numero: string; orgao: string; uf: string; expedicao?: string }
export interface Aluno {
  /** ID permanente: gerado pelo sistema, único, NUNCA editável nem reaproveitável por outra pessoa. */
  codigo: string;
  id: string; nome: string; cpf: string; telefone: string; unidade: string;
  nascimento?: string; email?: string; endereco?: Endereco;
  toxicologicoColeta?: string; toxicologicoVenc?: string;
  documentos?: { id: string; nome: string; tipo: string; categoria: string; tamanho: number; em: string; porId: string; obs?: string }[]; // arquivos enviados (o conteúdo fica no armazenamento de arquivos)
  anotacoes?: { em: string; texto: string; porId: string }[]; // observações internas sobre o aluno
  foto?: string; // foto 3x4 (JPEG em texto base64), opcional
  nomeSocial?: string; nomeMae?: string; nomePai?: string; sexo?: string; nacionalidade?: string;
  documento?: Documento; naturalidade?: { estado: string; cidade: string };
}
/** Dados para cadastrar um aluno: id e código são gerados pelo sistema. */
export type NovoAluno = Omit<Aluno, "id" | "codigo">;
export type FormaPagamento = "dinheiro" | "pix" | "cartao" | "boleto" | "promissoria";
/** Condição de pagamento ACORDADA. A confirmação do recebimento é tratada na Fase 3. */
/** Uma parte do pagamento combinado: entrada (paga na hora) ou um bloco de parcelas, cada um com a sua forma. */
export interface LinhaPagamento {
  forma: FormaPagamento; valorCents: number; parcelas: number;
  /** Vencimento da 1ª parcela (AAAA-MM-DD); as demais vencem de 30 em 30 dias. */
  vencimento: string; entrada?: boolean;
}
export interface Pagamento {
  entradaCents: number; entradaForma: FormaPagamento; parcelas: number; restanteForma: FormaPagamento;
  /** Pagamento em várias partes (entrada + blocos). Os campos acima ficam preenchidos como resumo, para telas e dados antigos. */
  linhas?: LinhaPagamento[];
}
/** "aguardando_pagamento": a venda foi registrada e o pagamento (a entrada) ainda não foi concluído no Caixa do aluno. */
export type StatusMatricula = "aguardando_pagamento" | "ativa" | "concluida" | "cancelada";
/** Processo aberto, pago ou não: vale para categoria, exigências e para não matricular duas vezes. */
export const matriculaEmAberto = (m: { status: StatusMatricula }) => m.status === "ativa" || m.status === "aguardando_pagamento";
export interface Matricula {
  id: string; alunoId: string; categoria: string; tipoProcesso: string;
  status: StatusMatricula; vendaId: string;
  /** Data em que o processo foi concluído (dados antigos não têm). */
  concluidaEm?: string;
}

export interface AlteracaoAutoria { em: string; deId: string; paraId: string; justificativa: string; aprovadorId: string }
export interface Venda {
  id: string; alunoId: string; tipo: TipoVenda; itens: LinhaItem[];
  comercialCents: number;   // valor comercial já com desconto (comissionável conforme política)
  taxasCents: number;       // taxas oficiais a repassar — fora das vendas comerciais
  descontoCents: number;
  negociadorId: string;     // crédito comercial
  participantesIds: string[]; // sem duplicar valor
  operadorId: string;       // quem concluiu a matrícula
  caixaId: string;          // quem recebeu — NÃO transfere o crédito comercial
  orcamentoId?: string; matriculaId?: string; criadaEm: string; unidade: string;
  /** Identificador do envio na tela: repetir o envio não cria outra venda. */ chaveEnvio?: string;
  pagamento?: Pagamento;
  /** Compra registrada, mas a forma de pagamento ainda será definida no Caixa do aluno. */
  pagamentoPendente?: boolean;
  /** Protocolo de entrega de material didático, por item da compra. */
  entregas?: Record<string, { entregue: boolean; porId?: string; em?: string; obs?: string }>;
  autoria: AlteracaoAutoria[];
}

export interface State {
  funcionarios: Funcionario[]; catalogo: ItemCatalogo[]; leads: Lead[]; orcamentos: Orcamento[];
  alunos: Aluno[]; matriculas: Matricula[]; vendas: Venda[]; seq: number;
  fin: Fin;
  agenda: Agenda;
  preferencias: Preferencias;
  frota: Frota;
  config: Regras;
  cadastro: Cadastro;
  pendencias: PendenciaManual[];
  /** Pendências automáticas em espera por retorno do cliente. Ausente em dados antigos. */
  tratativas?: Tratativa[];
  /** Conferências do envelope do dia feitas pelo gerente/gestor. Ausente em dados antigos. */
  conferencias?: ConferenciaEnvelope[];
  metasPessoais?: MetaPessoal[];
  interesses?: InteresseAula[];
  salarios?: Salario[];
  pagamentosFolha?: PagamentoFolha[];
  notasDia?: NotaDia[];
  prelista: PreItem[];
  /** Permissões ajustadas pelo gestor (por cargo e por pessoa). Ausente = padrões do sistema. */
  permissoes?: Permissoes;
  /** Registro geral de auditoria (só cresce). Ausente em dados antigos. */
  auditoria?: RegistroAuditoria[];
}

export type AreaAuditoria = "recebimento" | "parcela" | "conta_pagar" | "caixa" | "repasse" | "conta" | "venda" | "contrato" | "credito" | "regras" | "dados";
/** Uma alteração registrada: quem, quando, o quê, antes e depois. */
export interface RegistroAuditoria {
  id: string;
  em: string;                // "AAAA-MM-DD HH:MM"
  porId: string;             // quem estava usando o sistema
  area: AreaAuditoria;
  acao: string;              // ex.: "Recebimento confirmado"
  refId: string;             // registro alterado (movimento, parcela, venda...)
  resumo: string;            // frase legível
  valorCents?: number;
  antes?: string; depois?: string;
  unidade?: string; alunoId?: string;
}

export type Resultado = { ok: true; state: State; id?: string } | { ok: false; erro: string };

// ======================= Fase 3 — Financeiro, créditos e contratos =======================
/** Câmbio do veículo/aula/exame: manual ou automático. Vale para qualquer categoria (carro, moto…). */
export type Cambio = "manual" | "automatico";
export type ServicoCredito = "aula_pratica" | "exame_teorico" | "exame_pratico";
export type ContaTipo = "caixa" | "cofre" | "banco" | "pix" | "cartao";
export interface Conta { id: string; nome: string; tipo: ContaTipo; donoId?: string; unidade?: string; saldoInicialCents: number; /** false = inativa (some das escolhas, mantém o histórico). */ ativa?: boolean }

/** Recebimento no cartão: débito, crédito à vista ou parcelado (a taxa é absorvida ou repassada ao aluno). */
export interface CartaoRecebimento { modo: "debito" | "credito"; parcelas: number; /** taxa da maquininha em centésimos de % (199 = 1,99%) */ taxaBp: number; /** acréscimo cobrado do aluno no parcelado (centavos) */ acrescimoCents: number }

/** Parcela/entrada a receber. Só movimentos CONFIRMADOS contam em pagoCents. */
export interface Recebivel {
  id: string; vendaId: string; alunoId: string; unidade: string; descricao: string;
  valorCents: number; vencimento: string; meio: FormaPagamento; pagoCents: number;
  cancelado?: boolean; substituidoPor?: string; // renegociado: deixa de ser cobrado, pagamentos feitos permanecem
  /** Cobrança à parte (prorrogação de contrato): não conta no quanto da compra já foi pago. */
  extra?: boolean;
}

export type TipoMov = "entrada" | "saida" | "transferencia" | "estorno";
export interface Movimento {
  id: string; data: string; tipo: TipoMov; valorCents: number; unidade: string;
  contaOrigemId?: string; contaDestinoId?: string; categoria: string; descricao: string; usuarioId: string;
  confirmado: boolean;         // Pix/comprovante NÃO é confirmação: nasce pendente (exceto dinheiro em mãos)
  meio?: FormaPagamento; recebivelId?: string; repasseId?: string; contaPagarId?: string;
  /** Lançamento que acompanha outro (acréscimo e taxa do cartão): são estornados junto. */ paiId?: string;
  estornoDe?: string; justificativa?: string; rejeitado?: boolean; // rejeitado = Pix/comprovante que não foi confirmado
  cartao?: CartaoRecebimento;
  /** Dia em que a baixa sai sozinha (meios com baixa automática com prazo). */ baixaPrevista?: string;
  /** A baixa saiu pela regra do meio de pagamento, sem conferência de uma pessoa. */ baixaAutomatica?: boolean;
  /** Despesa paga do caixa: a funcionária guardou o recibo/comprovante no envelope. */
  comprovante?: boolean;
}

/** Taxa oficial recebida de aluno para repasse ao Detran: obrigação de terceiros, NÃO despesa. */
export interface Repasse { id: string; vendaId: string; unidade: string; valorCents: number; pago: boolean; movimentoId?: string; contaPagamentoId?: string }

export interface ContaPagar {
  id: string; fornecedor: string; categoria: string; unidade: string; descricao: string; competencia: string;
  vencimento: string; valorCents: number; pagoCents: number; recorrente: boolean; cancelada?: boolean; responsavelId: string; comprovante?: boolean;
  /** Forma e conta previstas para o pagamento (usadas no fluxo projetado). */
  formaPrevista?: FormaPagamento; contaPrevistaId?: string;
  /** Gerada por uma despesa recorrente. */
  recorrenciaId?: string;
  /** Data da série que esta conta representa (guardada quando o vencimento é mudado, para a série não recriá-la). */
  ocorrencia?: string;
}

/** Despesa recorrente (aluguel, internet...): o sistema gera as contas a pagar com antecedência, sem duplicar. */
export interface Recorrencia {
  id: string; descricao: string; fornecedor: string; categoria: string; unidade: string; valorCents: number;
  frequencia: "semanal" | "mensal" | "anual";
  /** Primeiro vencimento. Os seguintes repetem o dia (mensal), o dia da semana (semanal) ou o dia e mês (anual). */
  inicio: string; fim?: string; ativa: boolean;
  formaPrevista?: FormaPagamento; contaPrevistaId?: string; responsavelId: string;
}

/** Abertura do caixa do dia: o que a atendente contou no início e o que o sistema esperava. Reabrir depois de fechado exige gerência. */
export interface AberturaCaixa { id: string; contaId: string; data: string; esperadoCents: number; informadoCents: number; diferencaCents: number; justificativa?: string; porId: string; reabertura?: boolean }

export type StatusEnvelope = "lacrado" | "no_cofre" | "depositado";
export interface Fechamento {
  id: string; contaId: string; data: string; esperadoCents: number; contadoCents: number; diferencaCents: number; valorEnvelopeCents: number;
  justificativa?: string; fechadoPorId: string; status: StatusEnvelope; /** Retirada de dinheiro no meio do dia: não fecha nem bloqueia o caixa. */ sangria?: boolean; conferidoPorId?: string; bancoId?: string;
}

export type StatusAssinatura = "rascunho" | "enviado" | "assinado";
export type ProrrogacaoTipo = "gratuita" | "paga";
export interface Prorrogacao { em: string; meses: number; tipo: ProrrogacaoTipo; valorCents: number; aprovadorId: string }
export interface Contrato {
  id: string; matriculaId: string; alunoId: string; pacote: string; valorCents: number;
  inicio: string; fim: string; assinatura: StatusAssinatura;
  /** Assinatura eletrônica. Sem "real": simulada (nada saiu do sistema). Com "real": o documento existe no ZapSign. */
  zapsign?: { docId: string; link: string; real?: boolean; ambiente?: "sandbox" | "producao"; emailEnviado?: boolean; confirmadoEm?: string };
  prorrogacoes: Prorrogacao[];
}

export interface Credito {
  alunoId: string; matriculaId?: string; vendaId: string; servico: ServicoCredito; categoria?: string; cambio?: Cambio; contratado: number; utilizado: number; estornado: number;
  /** Quantas aulas desta linha foram convertidas para outro câmbio. */ convertido?: number;
  /** Linha criada por uma conversão: só libera depois da diferença paga. */ conversaoId?: string; cobrancaId?: string;
}

export interface Fin {
  conversoes?: ConversaoCredito[];
  contas: Conta[]; recebiveis: Recebivel[]; movimentos: Movimento[]; repasses: Repasse[];
  contasPagar: ContaPagar[]; fechamentos: Fechamento[]; contratos: Contrato[]; creditos: Credito[];
  /** Créditos não usados que foram removidos do aluno (podem ser devolvidos). */
  recorrencias?: Recorrencia[];
  aberturas?: AberturaCaixa[];
  creditosRemovidos?: { id: string; alunoId: string; vendaId: string; servico: ServicoCredito; categoria?: string; cambio?: Cambio; qtd: number; motivo: string; em: string; porId: string; devolvido: boolean }[];
}

// ======================= Fase 4 — Operação: agenda por veículo, frota, viagens, exames, pendências =======================
/** Nome de uma cidade cadastrada (as cidades são um cadastro editável da empresa). */
export type Cidade = string;

export type TipoVeiculo = "carro" | "moto" | "carreta" | "onibus" | "simulador";
export interface Veiculo {
  id: string; tipo: TipoVeiculo; categoria: string; marca: string; modelo: string; placa: string;
  automatico: boolean; cidadeBase: Cidade; kmAtual: number; ativo: boolean;
}
/** Grade = janela de aulas de um veículo (como no sistema atual): início, fim, 50 min de aula + 10 de intervalo. */
export interface Grade { veiculoId: string; horaInicio: string; horaFim: string; duracaoMin: number; intervaloMin: number; bloqueada?: boolean }
/** Instrutor padrão do veículo (pode ser trocado em cada aula). */
export interface Vinculo { veiculoId: string; instrutorId: string }
export type StatusViagem = "planejada" | "concluida" | "cancelada";
export type MeioRetorno = "rodoviario" | "carona" | "outro_veiculo" | "volta_no_veiculo";
export interface Viagem {
  id: string; veiculoId: string; origem: Cidade; destino: Cidade; saida: string; chegada: string; // "AAAA-MM-DD HH:MM"
  motoristaIdaId: string; motoristaVoltaId?: string; meioRetorno: MeioRetorno;
  motivo: "prova" | "aulas" | "treinamento" | "operacional"; status: StatusViagem; obs?: string;
  /** Programação ida + volta: as duas pernas têm o mesmo programaId. */
  programaId?: string; perna?: "ida" | "volta";
  /** O que acontece no destino (ex.: "Prova 09:30–10:30"). Fica na perna de ida. */
  atividade?: string;
  /** Instrutores que ficam no destino entre a ida e a volta (para avisar ao marcar aula com eles em outra cidade). */
  instrutoresFora?: string[];
}
export interface RegistroKm { veiculoId: string; data: string; km: number; porId: string }
/** Abastecimento registrado pelo instrutor (litros, valor pago e KM do painel). */
export interface Abastecimento { id: string; veiculoId: string; instrutorId: string; data: string; litros: number; valorCents: number; km: number; obs?: string }
export type TipoManutencao = "revisao" | "pneu" | "freio" | "oleo" | "eletrica" | "lataria" | "outro";
/** Problema/solicitação de manutenção aberto pelo instrutor; a gerência acompanha. */
export interface Manutencao { id: string; veiculoId: string; instrutorId: string; data: string; tipo: TipoManutencao; descricao: string; status: "aberta" | "em_andamento" | "resolvida"; resolvidaEm?: string; resolvidaPorId?: string; nota?: string }
export interface Frota {
  veiculos: Veiculo[]; grades: Grade[]; vinculos: Vinculo[]; viagens: Viagem[]; kms: RegistroKm[];
  abastecimentos?: Abastecimento[]; manutencoes?: Manutencao[];
}

export type StatusAula = "agendada" | "realizada" | "falta" | "cancelada";
export interface Aula {
  /** Crédito reservado por esta aula (compra de origem e, se for o caso, conversão). Aulas antigas não têm. */
  credito?: { vendaId: string; conversaoId?: string };
  id: string; alunoId: string; instrutorId: string; veiculoId: string; cidade: Cidade;
  data: string; hora: string; duracaoMin: number; status: StatusAula; criadaPorId: string;
  cancelamento?: { em: string; porId: string; justificativa: string };
  remarcacoes?: { em: string; porId: string; de: string }[]; // "de" = "AAAA-MM-DD HH:MM" anterior
  /** Aula lançada em data que já passou (retroativa): quem lançou e quem autorizou. */
  retroativo?: { porId: string; autorizadoPorId?: string };
}

export type TipoExame = "medico" | "psicologico" | "teorico" | "pratico" | "toxicologico";
export type StatusExame = "marcado" | "aprovado" | "reprovado" | "ausente" | "desmarcado";
export interface Exame {
  id: string; alunoId: string; tipo: TipoExame; categoria?: string; data: string; hora: string; cidade: string; local: string;
  veiculoId?: string; protocolo: string; status: StatusExame; novaTentativaPendente?: boolean; criadoPorId: string;
  avisado?: boolean;                                  // aluno foi avisado da data
  instrutorId?: string;                               // instrutor que acompanha o exame (lança o resultado no portal dele)
  historico?: { em: string; texto: string }[];        // o que aconteceu com este exame
}
/** Horário bloqueado de um veículo (ex.: manutenção, feriado). */
export interface Bloqueio { id: string; veiculoId: string; data: string; hora: string; porId: string; motivo?: string; tipoId?: string }
/** Horário em que o instrutor não pode dar aula (ex.: compromisso, aula em outra cidade). */
export interface BloqueioInstrutor { id: string; instrutorId: string; data: string; hora: string; duracaoMin: number; porId: string; motivo?: string; tipoId?: string }
/** Tipo de bloqueio cadastrado pela gerência (Feriado, Manutenção, Aula em VJ...). */
export interface TipoBloqueio { id: string; nome: string; alcance: "veiculo" | "instrutor" | "ambos" }
export interface Agenda { aulas: Aula[]; exames: Exame[]; bloqueios: Bloqueio[]; bloqueiosInstrutor?: BloqueioInstrutor[] }
/** Preferências de tela por usuário: quais veículos cada pessoa quer ver na agenda. */
export interface Preferencias { veiculosExibidos: Record<string, string[]> }

/** Pré-lista: aluno aguardando marcação oficial. NÃO consome crédito (só a marcação oficial consome). */
export interface PreItem { id: string; alunoId: string; tipo: "teorico" | "pratico"; criadoEm: string; criadoPorId: string; dataPrevista?: string; status: "aguardando" | "marcado" | "removido" }

export type MeioBaixa = "pix" | "debito" | "credito_vista" | "credito_parcelado";
/** Como o recebimento deixa de ficar "aguardando baixa": sozinho (após "dias"; 0 = na hora) ou só quando alguém autorizado confere. "dias" também é a previsão mostrada. */
export interface RegraBaixa { modo: "automatica" | "autorizacao"; dias: number }
export interface RegraParcelamento { maxBoleto: number; maxPromissoria: number; promissoriaExigeEntrada: boolean; /** % do total a pagar agora para aceitar boleto ou promissória (0 = qualquer valor). */ entradaMinimaPct?: number }
export interface MeiosPagamento {
  baixa: Record<MeioBaixa, RegraBaixa>;
  taxaDe: Record<"debito" | "credito_vista" | "credito_parcelado", "empresa" | "aluno">;
  /** Por tipo de processo da matrícula (e "Outras compras"). */ parcelamento: Record<string, RegraParcelamento>;
}

/** Regras configuráveis por empresa. Valores iniciais ILUSTRATIVOS (decisões pendentes: política de cancelamento etc.). */
export interface Regras {
  /** Regras da Central de Propostas. Ausente = padrões. */
  comercial?: RegrasComercial;
  prazoDesmarcarHoras: number;       // desmarcar com menos que isso exige autorização
  /** Dias da semana em que a empresa funciona (0 = domingo ... 6 = sábado). Ausente = todos os dias. O prazo de desmarcar não cai em dia sem expediente. */
  diasFuncionamento?: number[];
  /** Hora em que a empresa fecha (HH:MM). Se o prazo cair num dia sem expediente, ele recua para este horário do último dia útil. Padrão 18:00. */
  horaFechamento?: string;
  /** O aluno pode desmarcar a própria aula pelo portal, dentro do prazo. Desligado por padrão (precisa de login real). */
  alunoPodeDesmarcar?: boolean;
  /** Limite de desmarcações pelo aluno por mês (0 ou ausente = sem limite). */
  maxDesmarcacoesAlunoMes?: number;
  maxAulasDia: number;               // por aluno
  maxConsecutivas: number;           // aulas seguidas por aluno
  simultaneasPorCategoria: Record<string, number>; // quantas aulas do mesmo instrutor ao mesmo tempo (ex.: moto)
  maxAulasPorCategoria: Record<string, number>;    // 0 = sem limite
  aulasMinimasParaExamePratico: number;
  /** Atendente pode lançar e alterar aulas em datas que já passaram sem pedir autorização (padrão: desligado). */
  atendentePodeRetroativo?: boolean;
  exigirTeoricoParaAula?: boolean;   // aulas só após o teórico aprovado (primeira habilitação); ausente = ligado
  exigirMedicoParaTeorico?: boolean; // teórico só após o exame médico e psicológico apto; ausente = ligado
  exigirProcessoNoExame: boolean;
  /** Taxas da maquininha (centésimos de %): débito e crédito à vista a empresa absorve; parcelado é repassado ao aluno. Ausente = sem taxa. */
  /** Cenários do fluxo projetado: % das parcelas a vencer que se espera receber. Ausente = 70 / 85 / 100. */
  cenariosFluxo?: { conservador: number; base: number; otimista: number };
  /** Grupos e categorias de despesa da empresa (personalizáveis). Ausente = grupos padrão do sistema. */
  gruposDespesa?: GrupoDespesa[];
  /** Política de comissão definida pelo gestor. Ausente = padrão (1% base, sem faixas, instrutor sem valor fixo). */
  comissao?: ConfigComissao;
  /** Categorias que a empresa não vende hoje. Ausente = caminhão (C), ACC e simulador. */
  categoriasEmStandby?: string[];
  /** Identidade visual por empresa (chave = identificador da empresa). Sem entrada, vale o padrão do AutoGestão. */
  identidades?: Record<string, IdentidadeVisual>;
  /** Ajustes de dados antigos já feitos (para cada um rodar uma vez só). */
  migracoes?: string[];
  /** Tabela de preços das aulas e modelos de pacote. */
  precos?: ConfigPrecos;
  modelos?: ModeloPacote[];
  /** Baixa, taxas do cartão e parcelamento. Ausente = tudo aguarda conferência. */
  meiosPagamento?: MeiosPagamento;
  /** Meta mensal de vendas (valor comercial): da empresa toda e/ou de cada unidade. Ausente = sem meta. */
  metasVendas?: { empresaCents?: number; porUnidade?: Record<string, number> };
  /** Dias sem movimento para considerar o aluno parado, por etapa. Ausente = 15 / 10 / 20. */
  limitesParado?: { teorica: number; pratica: number; aguardando_exame: number };
  taxasCartao?: { debitoBp: number; creditoVistaBp: number; parceladoBp: Record<string, number> };    // exame só com número de processo/protocolo
  indicadoPorObrigatorio: boolean;
  concluirProcessoAutomatico: boolean;
  mostrarDomingo: boolean;
  alteracoes: { em: string; porId: string; texto: string }[]; // auditoria das mudanças de regra
}

export type PrioridadePend = "alta" | "media" | "baixa";
export type StatusPend = "aberta" | "em_andamento" | "concluida" | "cancelada";
export interface HistoricoPend { em: string; porId: string; texto: string }
export interface PendenciaManual {
  id: string; titulo: string; descricao?: string; alunoId?: string; unidade: string; responsavelId: string;
  prazo: string; prioridade: PrioridadePend; status: StatusPend; historico: HistoricoPend[];
}

export interface ItemConferencia { esperadoCents: number; contadoCents: number }
/** O gerente/gestor abre o envelope da funcionária e confere dinheiro, cartão, Pix e recibos das despesas do dia. */
export interface ConferenciaEnvelope {
  id: string; contaId: string; data: string; porId: string; em: string;
  dinheiro: ItemConferencia; cartao: ItemConferencia; pix: ItemConferencia;
  /** Movimentos de despesa cujo recibo estava no envelope. */
  recibosConferidos: string[]; recibosFaltando: string[];
  diferencaCents: number; observacao?: string;
  /** Observações de lançamentos específicos (ex.: Pix baixado hoje, mas pago de fato dias antes). */
  linhas?: { movimentoId: string; texto: string; dataPagamento?: string }[];
}
/** Recado da funcionária para quem vai conferir o envelope do dia. */
export interface NotaDia { contaId: string; data: string; texto: string; porId: string; em: string }
export type MetricaMeta = "vendido" | "recebido" | "matriculas" | "aulas_vendidas" | "aulas_dadas";
/** Sobre o que a porcentagem do prêmio é calculada: o valor vendido ou recebido pela pessoa no mês, ou o salário base dela. */
export type BasePremio = "vendido" | "recebido" | "salario";
/**
 * Nível de uma meta individual. "alvo" em centavos (valores) ou em quantidade. O prêmio (opcional) é o do nível mais alto atingido e
 * pode ser um valor fixo (premioCents) ou uma porcentagem (premioPct sobre premioBase). Sem os dois, o nível não tem prêmio.
 */
export interface NivelMeta { alvo: number; premioCents?: number; premioPct?: number; premioBase?: BasePremio }
/** Meta de uma pessoa (vendedora ou instrutor) em um mês, com até 3 níveis. */
export interface MetaPessoal { funcionarioId: string; mes: string; metrica: MetricaMeta; niveis: NivelMeta[]; definidaPorId: string; em: string }

export type PeriodoDia = "manha" | "tarde" | "noite";
/** Questionário do aluno aprovado na prova teórica: quando ele quer fazer aula (base para encaixar em horário que ficar livre). */
export interface InteresseAula {
  alunoId: string; dias: number[]; periodos: PeriodoDia[];
  /** Quadro de horários: dia da semana ("1" = segunda) → horários de início em que o aluno pode. Respostas antigas não têm. */
  horarios?: Record<string, string[]>;
  /** Topa ser chamado em cima da hora (hoje ou amanhã). */
  avisoCurto: boolean;
  /** Topa fazer aula em outra cidade/unidade. */
  outraCidade: boolean;
  observacao?: string; em: string; porId: string;
}

export interface Salario { funcionarioId: string; baseCents: number; atualizadoEm: string; porId: string }
export interface PagamentoFolha {
  id: string; funcionarioId: string; mes: string; baseCents: number; comissaoCents: number; premioCents: number; ajusteCents: number; totalCents: number;
  observacao?: string; contaId: string; data: string; porId: string;
  /** Saídas deste pagamento (salário e comissão): estornam juntas. */ movimentoIds?: string[];
}

export interface CategoriaDespesa { id: string; nome: string }
/** Grupo de despesas (ex.: "Gastos com pessoal"). A categoria é onde cada lançamento cai (ex.: "Salários"). */
export interface GrupoDespesa { id: string; nome: string; categorias: CategoriaDespesa[] }

export type EscopoMeta = "vendedora" | "unidade" | "empresa";
/** Política de comissão. Atendente: % sobre o recebido (confirmado) das vendas que negociou, com bônus por faixa de meta. Instrutor: valor fixo por pacote e por aula vendida. */
export interface ConfigComissao {
  atendentePct: number;
  /** Ao atingir a meta (em centavos recebidos no período), o percentual da faixa passa a valer no lugar da base. */
  faixas: { metaCents: number; pct: number }[];
  escopoMeta: EscopoMeta;
  instrutorPorPacoteCents: number; instrutorPorAulaCents: number;
  /** O valor por pacote só vale quando o pacote foi pago à vista. */
  pacoteSoAVista: boolean;
}

/** "Já cobrei / já avisei, aguardando retorno": esconde a pendência automática até a data, ou até a situação mudar (assinatura diferente). */
export interface Tratativa { chave: string; assinatura?: string; ate: string; em: string; porId: string; texto: string }

// ======================= Cadastros da empresa (cidades, distâncias, locais de prova) =======================
/** Cidade cadastrada. "unidade" = a empresa tem unidade nela (pode ter funcionários e veículos); senão é só destino (ex.: cidade de banca ou prova). */
export interface CidadeCad { nome: string; unidade: boolean }
export type TipoLocal = "teorica" | "pratica";
/** Local de prova: UAI (prova escrita) ou local de banca prática, sempre dentro de uma cidade. */
export interface LocalProva { id: string; tipo: TipoLocal; nome: string; cidade: Cidade }
export interface Cadastro {
  cidades: CidadeCad[];
  distancias: Record<string, number>; // chave "CidadeA|CidadeB" (ordem alfabética), em km
  locais: LocalProva[];
  velocidadeMediaKmH: number;         // para o tempo médio de viagem
  tiposBloqueio?: TipoBloqueio[];     // ausente = tipos padrão
  /** Dados da empresa para os relatórios impressos (logo no canto esquerdo). */
  empresa?: { /** identificador da empresa: a identidade visual é guardada por ele */ id?: string; nome?: string; logo?: string };
}

/** Ajuste sobre o padrão: o que foi concedido ou negado de forma explícita. */
export interface AjustePermissao { conceder: string[]; negar: string[] }
export interface Permissoes {
  cargos: Record<string, AjustePermissao>;
  pessoas: Record<string, AjustePermissao & { /** Unidades que a pessoa pode consultar nas telas de indicadores, relatórios e financeiro. Vazio/ausente = todas. */ unidades?: string[] }>;
}

/** Só as duas cores são escolhidas; as variações são geradas (domain/identidade.ts). */
export interface IdentidadeVisual { primaria: string; secundaria: string; atualizadaEm?: string; atualizadaPorId?: string }
