import { notFound, redirect } from "next/navigation";
import { isPerfil, perfis } from "@/lib/profiles";
import { Card } from "@/components/ui";
import { Dashboard } from "@/components/dashboards";
import { AlunosView } from "@/components/fase2/AlunosView";
import { ComissoesView } from "@/components/fase6/ComissoesView";
import { ComercialView } from "@/components/fase6/ComercialView";
import { PedagogicoView } from "@/components/fase6/PedagogicoView";
import { MetasView } from "@/components/fase6/MetasView";
import { ConferenciaView } from "@/components/fase3/ConferenciaView";
import { MatriculaWizard } from "@/components/fase2/MatriculaWizard";
import { CentralPropostas } from "@/components/propostas/Central";
import { VendaRapidaView } from "@/components/fase2/VendaRapidaView";
import { VendasView } from "@/components/fase2/VendasView";
import { CaixaView } from "@/components/fase3/CaixaView";
import { ContratosView } from "@/components/fase3/ContratosView";
import { CreditosView } from "@/components/fase3/CreditosView";
import { FinanceiroView } from "@/components/fase3/FinanceiroView";
import { MeiosPagamentoView } from "@/components/fase3/MeiosPagamentoView";
import { PrecosView } from "@/components/vendas/PrecosView";
import { CadastrosView } from "@/components/fase4/CadastrosView";
import { AlunoAulasExames, AlunoDocumentos, AlunoEstudos, AlunoFinanceiro } from "@/components/fase5/PortalAluno";
import { InstrutorAulas, InstrutorPropostas, InstrutorVeiculo } from "@/components/fase5/PortalInstrutor";
import { Catalogo } from "@/components/fase4/CatalogoView";
import { ConfiguracoesView } from "@/components/fase6/ConfiguracoesView";
import { GuardaTela } from "@/components/fase6/GuardaTela";
import { RelatoriosView } from "@/components/fase6/RelatoriosView";
import { PainelGestorView } from "@/components/fase6/PainelGestorView";
import { AuditoriaView } from "@/components/fase6/AuditoriaView";
import { AgendaView } from "@/components/fase4/AgendaView";
import { ExamesView } from "@/components/fase4/ExamesView";
import { FrotaView } from "@/components/fase4/FrotaView";
import { PendenciasView } from "@/components/fase4/PendenciasView";
import { RegrasView } from "@/components/fase4/RegrasView";

const PacotesView = () => <Catalogo grupo="pacote" />;
const ItensView = () => <Catalogo grupo="avulso" />;
const TaxasView = () => <Catalogo grupo="taxa" />;

const fase2 = { precos: PrecosView, pagamentos: MeiosPagamentoView, metas: MetasView, pedagogico: PedagogicoView, conferencia: ConferenciaView, comercial: ComercialView, configuracoes: ConfiguracoesView, relatorios: RelatoriosView, indicadores: PainelGestorView, auditoria: AuditoriaView, "venda-rapida": VendaRapidaView, pacotes: PacotesView, itens: ItensView, taxas: TaxasView, cadastros: CadastrosView, agenda: AgendaView, exames: ExamesView, frota: FrotaView, pendencias: PendenciasView, regras: RegrasView, caixa: CaixaView, contratos: ContratosView, creditos: CreditosView, financeiro: FinanceiroView, matricula: MatriculaWizard, orcamentos: CentralPropostas, alunos: AlunosView, vendas: VendasView, comissoes: ComissoesView } as const;

const portalAluno = { aulas: AlunoAulasExames, documentos: AlunoDocumentos, financeiro: AlunoFinanceiro, estudos: AlunoEstudos } as const;
const portalInstrutor = { aulas: InstrutorAulas, veiculo: InstrutorVeiculo, propostas: InstrutorPropostas } as const;

// Protótipo: todas as rotas são conhecidas (generateStaticParams). Desliga só o aviso de validação de "navegação instantânea".
export const instant = false;

export function generateStaticParams() {
  return Object.values(perfis).flatMap((p) => p.nav.map((n) => ({ perfil: p.id, modulo: n.slug })));
}

export default async function ModuloPage({ params }: PageProps<"/[perfil]/[modulo]">) {
  const { perfil, modulo } = await params;
  if (!isPerfil(perfil)) notFound();
  // endereços antigos continuam funcionando: o CRM separado virou parte da Central de Propostas
  if (modulo === "crm" && perfis[perfil].nav.some((n) => n.slug === "orcamentos")) redirect(`/${perfil}/orcamentos`);
  const item = perfis[perfil].nav.find((n) => n.slug === modulo);
  if (!item) notFound();
  if (modulo === "painel") return <Dashboard perfil={perfis[perfil]} />;
  // Telas da equipe nunca abrem para aluno/instrutor (mesmo que o nome do item de menu coincida).
  const equipe = perfil === "gestor" || perfil === "gerente" || perfil === "atendente";
  if (equipe && modulo in fase2) {
    const View = fase2[modulo as keyof typeof fase2];
    return <GuardaTela slug={modulo}><View /></GuardaTela>;
  }
  if (perfil === "aluno" && modulo in portalAluno) { const V = portalAluno[modulo as keyof typeof portalAluno]; return <V />; }
  if (perfil === "instrutor" && modulo in portalInstrutor) { const V = portalInstrutor[modulo as keyof typeof portalInstrutor]; return <V />; }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-[#c2410c]">{item.label}</h1>
      <Card>
        <p className="text-sm text-slate-600">
          Módulo planejado para a <strong>Fase {item.fase}</strong>. Ainda não implementado — apenas a estrutura de navegação existe.
        </p>
      </Card>
    </div>
  );
}
