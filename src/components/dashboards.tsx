"use client";
import { DashAtendente } from "@/components/dash/DashAtendente";
import { DashGerente } from "@/components/dash/DashGerente";
import { DashGestor } from "@/components/dash/DashGestor";
import { EsqueletoPainel } from "@/components/dash/blocos";
import { useStore } from "@/components/fase2/store";
import { AlunoProcesso } from "@/components/fase5/PortalAluno";
import { InstrutorInicio } from "@/components/fase5/PortalInstrutor";
import type { Perfil } from "@/lib/profiles";

/**
 * Página inicial de cada perfil. A equipe tem três painéis diferentes, com a mesma identidade e as mesmas fontes de dados:
 * gestor = Visão geral (estratégico), gerente = Gestão da unidade (tático), atendente = Meu dia (operacional).
 */
export function Dashboard({ perfil }: { perfil: Perfil }) {
  const { pronto } = useStore();
  if (perfil.id === "aluno") return <AlunoProcesso />;
  if (perfil.id === "instrutor") return <InstrutorInicio />;
  if (!pronto) return <EsqueletoPainel />;
  if (perfil.id === "gestor") return <DashGestor />;
  if (perfil.id === "gerente") return <DashGerente />;
  return <DashAtendente />;
}
