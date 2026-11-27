"use client";
// A única ponte entre a identidade da empresa e as telas: grava as variáveis CSS no documento. Vale para todos os
// perfis, janelas e botões flutuantes, porque tudo lê as mesmas variáveis.
import { useEffect, useSyncExternalStore } from "react";
import { useStore } from "@/components/fase2/store";
import { identidadeDe, variaveisDaIdentidade } from "@/domain/identidade";

type Cores = { primaria: string; secundaria: string } | null;
// pré-visualização: enquanto a pessoa escolhe, o sistema inteiro mostra as cores sem salvar nada
let previa: Cores = null;
const ouvintes = new Set<() => void>();
export function verPrevia(cores: Cores) { previa = cores; ouvintes.forEach((f) => f()); }
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

export function TemaDaEmpresa() {
  const { state, pronto } = useStore();
  const emPrevia = useSyncExternalStore(assinar, () => previa, () => null);
  const { primaria, secundaria } = emPrevia ?? identidadeDe(state);
  useEffect(() => {
    if (!pronto) return;
    const raiz = document.documentElement.style;
    for (const [nome, valor] of Object.entries(variaveisDaIdentidade({ primaria, secundaria }))) raiz.setProperty(nome, valor);
  }, [pronto, primaria, secundaria]);
  return null;
}
