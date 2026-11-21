"use client";
import type { ReactNode } from "react";
import { Card } from "@/components/ui";
import { PERMISSAO_DA_TELA, permissao, temPermissao } from "@/domain/permissoes";
import { useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";

/** Só mostra a tela a quem tem a permissão. Quem não tem vê um aviso claro (e a regra também vale nas funções do sistema). */
export function GuardaTela({ slug, children }: { slug: string; children: ReactNode }) {
  const { state, pronto } = useStore();
  const u = useUsuarioAtual();
  const perm = PERMISSAO_DA_TELA[slug];
  if (!perm) return <>{children}</>;
  if (!pronto) return null; // espera carregar os dados salvos: não mostra a tela protegida antes de checar
  if (temPermissao(state, u.id, perm)) return <>{children}</>;
  return (
    <div className="space-y-4">
      <Card>
        <p className="text-base font-semibold text-slate-900">Você não tem permissão para abrir esta tela.</p>
        <p className="mt-1 text-sm text-slate-600">Permissão necessária: <strong>{permissao(perm)?.nome}</strong>. Peça ao gestor para liberar em Configurações e permissões.</p>
      </Card>
    </div>
  );
}
