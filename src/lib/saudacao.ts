"use client";
import { useSyncExternalStore } from "react";

/** Bom dia / Boa tarde / Boa noite, pela hora do computador. No servidor (pré-montagem) mostra só "Olá", para não depender da hora. */
export function useSaudacao(): string {
  return useSyncExternalStore(
    () => () => {},
    () => { const h = new Date().getHours(); return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"; },
    () => "Olá",
  );
}
