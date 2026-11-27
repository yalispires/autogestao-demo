export type PerfilId = "gestor" | "gerente" | "atendente" | "instrutor" | "aluno";

export interface NavItem { slug: string; label: string; fase: number }
export interface Perfil {
  id: PerfilId;
  nome: string;
  descricao: string;
  usuario: string;
  nav: NavItem[];
}

export const perfis: Record<PerfilId, Perfil> = {
  gestor: {
    id: "gestor", nome: "Gestor", usuario: "Gestor",
    descricao: "Visão consolidada, políticas, financeiro, permissões e auditoria.",
    nav: [
      { slug: "painel", label: "Visão geral", fase: 1 },
      { slug: "orcamentos", label: "Central de Propostas", fase: 2 },
      { slug: "matricula", label: "Matrícula completa", fase: 2 },
      { slug: "venda-rapida", label: "Venda rápida", fase: 2 },
      { slug: "alunos", label: "Alunos e matrículas", fase: 2 },
      { slug: "vendas", label: "Autoria das vendas", fase: 2 },
      { slug: "financeiro", label: "Financeiro e caixa", fase: 3 },
      { slug: "caixa", label: "Caixas e envelopes", fase: 3 },
      { slug: "conferencia", label: "Conferência de envelopes", fase: 6 },
      { slug: "contratos", label: "Contratos", fase: 3 },
      { slug: "precos", label: "Preços e modelos", fase: 3 },
      { slug: "pacotes", label: "Pacotes de serviço", fase: 3 },
      { slug: "itens", label: "Itens de serviço", fase: 3 },
      { slug: "taxas", label: "Taxas estaduais", fase: 3 },
      { slug: "pagamentos", label: "Meios de pagamento", fase: 3 },
      { slug: "agenda", label: "Agenda de aulas", fase: 4 },
      { slug: "frota", label: "Frota e viagens", fase: 4 },
      { slug: "pendencias", label: "Pendências e decisões", fase: 4 },
      { slug: "regras", label: "Regras de agenda", fase: 4 },
      { slug: "cadastros", label: "Cadastros", fase: 4 },
      { slug: "exames", label: "Exames", fase: 4 },
      { slug: "comercial", label: "Comercial", fase: 6 },
      { slug: "metas", label: "Metas", fase: 6 },
      { slug: "pedagogico", label: "Pedagógico", fase: 6 },
      { slug: "comissoes", label: "Comissões", fase: 6 },
      { slug: "indicadores", label: "Indicadores", fase: 6 },
      { slug: "relatorios", label: "Relatórios", fase: 6 },
      { slug: "auditoria", label: "Auditoria e qualidade", fase: 6 },
      { slug: "configuracoes", label: "Configurações e permissões", fase: 6 },
    ],
  },
  gerente: {
    id: "gerente", nome: "Gerente", usuario: "Gerente",
    descricao: "Operação, equipe, relatórios e aprovações das unidades autorizadas.",
    nav: [
      { slug: "painel", label: "Gestão da unidade", fase: 1 },
      { slug: "orcamentos", label: "Central de Propostas", fase: 2 },
      { slug: "matricula", label: "Matrícula completa", fase: 2 },
      { slug: "venda-rapida", label: "Venda rápida", fase: 2 },
      { slug: "alunos", label: "Alunos e matrículas", fase: 2 },
      { slug: "vendas", label: "Autoria das vendas", fase: 2 },
      { slug: "financeiro", label: "Financeiro e caixa", fase: 3 },
      { slug: "caixa", label: "Caixas e envelopes", fase: 3 },
      { slug: "conferencia", label: "Conferência de envelopes", fase: 6 },
      { slug: "contratos", label: "Contratos", fase: 3 },
      { slug: "precos", label: "Preços e modelos", fase: 3 },
      { slug: "pacotes", label: "Pacotes de serviço", fase: 3 },
      { slug: "itens", label: "Itens de serviço", fase: 3 },
      { slug: "taxas", label: "Taxas estaduais", fase: 3 },
      { slug: "pagamentos", label: "Meios de pagamento", fase: 3 },
      { slug: "agenda", label: "Agenda de aulas", fase: 4 },
      { slug: "frota", label: "Frota e viagens", fase: 4 },
      { slug: "pendencias", label: "Pendências", fase: 4 },
      { slug: "regras", label: "Regras de agenda", fase: 4 },
      { slug: "cadastros", label: "Cadastros", fase: 4 },
      { slug: "exames", label: "Exames", fase: 4 },
      { slug: "comercial", label: "Comercial", fase: 6 },
      { slug: "metas", label: "Metas", fase: 6 },
      { slug: "pedagogico", label: "Pedagógico", fase: 6 },
      { slug: "comissoes", label: "Comissões", fase: 6 },
      { slug: "indicadores", label: "Indicadores", fase: 6 },
      { slug: "relatorios", label: "Relatórios", fase: 6 },
      { slug: "auditoria", label: "Auditoria e qualidade", fase: 6 },
    ],
  },
  atendente: {
    id: "atendente", nome: "Atendente", usuario: "Atendente",
    descricao: "Orçamentos, matrículas, vendas rápidas, caixa e agendamentos.",
    nav: [
      { slug: "painel", label: "Meu dia", fase: 1 },
      { slug: "orcamentos", label: "Central de Propostas", fase: 2 },
      { slug: "matricula", label: "Matrícula completa", fase: 2 },
      { slug: "venda-rapida", label: "Venda rápida", fase: 2 },
      { slug: "alunos", label: "Alunos e matrículas", fase: 2 },
      { slug: "caixa", label: "Meu caixa", fase: 3 },
      { slug: "contratos", label: "Contratos", fase: 3 },
      { slug: "agenda", label: "Agenda de aulas", fase: 4 },
      { slug: "pendencias", label: "Pendências", fase: 4 },
      { slug: "exames", label: "Exames", fase: 4 },
      // Telas guardadas por permissão: ficam ocultas e fechadas até o gestor liberar (Configurações e permissões).
      { slug: "indicadores", label: "Indicadores", fase: 6 },
      { slug: "relatorios", label: "Relatórios", fase: 6 },
      { slug: "auditoria", label: "Auditoria e qualidade", fase: 6 },
    ],
  },
  instrutor: {
    id: "instrutor", nome: "Instrutor", usuario: "Neuri Moura",
    descricao: "Seu dia, agenda, veículo (abastecer e avisar problema) e indicações.",
    nav: [
      { slug: "painel", label: "Meu dia", fase: 1 },
      { slug: "aulas", label: "Agenda", fase: 5 },
      { slug: "veiculo", label: "Veículo", fase: 5 },
      { slug: "propostas", label: "Indicar aluno", fase: 5 },
    ],
  },
  aluno: {
    id: "aluno", nome: "Aluno", usuario: "Joana Alves (fictícia)",
    descricao: "Seu processo, aulas, exames, créditos e documentos.",
    nav: [
      { slug: "painel", label: "Meu processo", fase: 1 },
      { slug: "aulas", label: "Aulas e exames", fase: 5 },
      { slug: "documentos", label: "Documentos e contratos", fase: 5 },
      { slug: "financeiro", label: "Créditos e pagamentos", fase: 5 },
      { slug: "estudos", label: "Estudos e simulados", fase: 5 },
    ],
  },
};

export const isPerfil = (v: string): v is PerfilId => v in perfis;
