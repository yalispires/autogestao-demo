// Padrões do sistema: catálogo de pacotes/itens e regras iniciais da empresa (valores ILUSTRATIVOS, editáveis).
import type { ItemCatalogo, Regras, TipoBloqueio } from "./types";

/** Tipos de bloqueio iniciais (a gerência edita em Cadastros → Tipos de bloqueio). */
export const tiposBloqueioPadrao: TipoBloqueio[] = [
  { id: "TB1", nome: "Feriado", alcance: "ambos" },
  { id: "TB2", nome: "Manutenção", alcance: "veiculo" },
  { id: "TB3", nome: "Instrutor indisponível", alcance: "instrutor" },
];

export const catalogoPadrao: ItemCatalogo[] = [
    { id: "P1", nome: "Pacote Categoria B (completo)", categoria: "B", grupo: "pacote", precoCents: 280000, tipoVenda: "matricula_completa", creditos: [{ servico: "aula_pratica", qtd: 20, categoria: "B" }, { servico: "exame_teorico", qtd: 1 }, { servico: "exame_pratico", qtd: 1 }] },
    { id: "P2", nome: "Pacote Categoria AB (completo)", categoria: "AB", grupo: "pacote", precoCents: 360000, tipoVenda: "matricula_completa", creditos: [{ servico: "aula_pratica", qtd: 20, categoria: "B" }, { servico: "aula_pratica", qtd: 10, categoria: "A" }, { servico: "exame_teorico", qtd: 1 }, { servico: "exame_pratico", qtd: 2 }] },
    { id: "P3", nome: "Pacote Categoria A (completo)", categoria: "A", grupo: "pacote", precoCents: 190000, tipoVenda: "matricula_completa", creditos: [{ servico: "aula_pratica", qtd: 15, categoria: "A" }, { servico: "exame_teorico", qtd: 1 }, { servico: "exame_pratico", qtd: 1 }] },
    { id: "A1", nome: "Renovação de CNH (serviço)", grupo: "avulso", precoCents: 45000, tipoVenda: "venda_rapida" },
    { id: "A2", nome: "Simulado impresso", grupo: "avulso", precoCents: 8000, tipoVenda: "venda_rapida" },
    { id: "A3", nome: "Curso especializado", grupo: "avulso", precoCents: 60000, tipoVenda: "venda_rapida" },
    { id: "A4", nome: "Aula prática extra — carro", categoria: "B", grupo: "avulso", precoCents: 9000, tipoVenda: "venda_rapida", creditos: [{ servico: "aula_pratica", qtd: 1, categoria: "B" }] },
    { id: "A5", nome: "Aula prática extra — moto", categoria: "A", grupo: "avulso", precoCents: 7000, tipoVenda: "venda_rapida", creditos: [{ servico: "aula_pratica", qtd: 1, categoria: "A" }] },
    { id: "T1", nome: "Taxa estadual — 1ª habilitação", grupo: "taxa", precoCents: 30000, tipoVenda: "matricula_completa" },
    { id: "T2", nome: "Taxa estadual — renovação", grupo: "taxa", precoCents: 22000, tipoVenda: "venda_rapida" },
  ];

export const regrasPadrao: Regras = {
    prazoDesmarcarHoras: 24, diasFuncionamento: [1, 2, 3, 4, 5], horaFechamento: "18:00", alunoPodeDesmarcar: false, maxDesmarcacoesAlunoMes: 0, maxAulasDia: 2, maxConsecutivas: 2,
    simultaneasPorCategoria: { A: 1, ACC: 1, SIMULADOR: 1 },
    maxAulasPorCategoria: { A: 0, B: 0, C: 0, D: 0, E: 0, ACC: 0 },
    aulasMinimasParaExamePratico: 0, atendentePodeRetroativo: false, exigirTeoricoParaAula: true, exigirMedicoParaTeorico: true, exigirProcessoNoExame: false, indicadoPorObrigatorio: false,
    concluirProcessoAutomatico: false, mostrarDomingo: false, alteracoes: [],
  };
