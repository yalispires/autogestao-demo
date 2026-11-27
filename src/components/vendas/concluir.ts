"use client";
import { useRef } from "react";
import { useAbrirFicha, useStore } from "@/components/fase2/store";

/** Depois de qualquer venda: abre o Financeiro do aluno certo (pelo identificador que a operação devolveu), com a venda destacada. */
export function useVendaConcluida() {
  const { avisar } = useStore();
  const abrirFicha = useAbrirFicha();
  return (alunoId: string, vendaId: string) => {
    avisar("Venda registrada com sucesso. Confira abaixo os detalhes financeiros.");
    abrirFicha(alunoId, `lancamentos:${vendaId}`);
  };
}

/**
 * Identificador do envio desta tela: o duplo clique ou a nova tentativa não criam outra venda. É criado na primeira
 * confirmação (sortear ao abrir a tela não é permitido na montagem das páginas).
 */
export function useChaveDeEnvio() {
  const chave = useRef("");
  return () => (chave.current ||= `envio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
}
