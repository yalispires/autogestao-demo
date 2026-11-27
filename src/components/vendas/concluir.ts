"use client";
import { useRef } from "react";
import { useAbrirFicha, useStore } from "@/components/fase2/store";

/** Depois de qualquer venda: abre o Caixa do aluno certo (pelo identificador que a operação devolveu) para definir o pagamento. */
export function useIrAoCaixa() {
  const { avisar } = useStore();
  const abrirFicha = useAbrirFicha();
  return (alunoId: string, texto = "Venda registrada. Agora defina como o aluno vai pagar.") => {
    avisar(texto);
    abrirFicha(alunoId, "financeiro");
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
