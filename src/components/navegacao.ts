"use client";
import { usePathname } from "next/navigation";
import type { Pendencia } from "@/domain/pendencias";
import { perfilComPermissoes } from "@/lib/menu";
import { perfis, type PerfilId } from "@/lib/profiles";
import { destinoDaPendencia, type Destino } from "@/lib/destinos";
import { useAbrirFicha, useIrPara, useStore, usuarioDoPerfil } from "@/components/fase2/store";

/** A pessoa atual consegue abrir esta tela? (mesma regra do menu: cargo + permissões) */
export function usePodeAbrir() {
  const perfilId = usePathname().split("/")[1];
  const { state, atores } = useStore();
  const base = perfis[perfilId as PerfilId];
  const nav = base ? perfilComPermissoes(base, state, usuarioDoPerfil(base.id, state, atores)).nav : [];
  return (slug: string) => nav.some((n) => n.slug === slug);
}

/** Abre o lugar onde uma pendência é resolvida. `pode` diz se o botão deve aparecer. */
export function useAbrirPendencia() {
  const irPara = useIrPara();
  const abrirFicha = useAbrirFicha();
  const podeAbrir = usePodeAbrir();
  const pode = (d: Destino) => podeAbrir(d.tipo === "ficha" ? "alunos" : d.slug);
  return {
    pode: (p: Pendencia) => pode(destinoDaPendencia(p)),
    abrir: (p: Pendencia) => {
      const d = destinoDaPendencia(p);
      if (!pode(d)) return irPara("pendencias");
      if (d.tipo === "ficha") abrirFicha(d.alunoId, d.aba); else irPara(d.slug, d.intencao);
    },
  };
}
