"use client";
import type { ChangeEvent, InputHTMLAttributes } from "react";

/** Só os dígitos viram centavos: digitar 1 mostra 0,01; 100 mostra 1,00; 123456 mostra 1.234,56. Vazio continua vazio. */
export function mascaraDinheiro(texto: string): string {
  const digitos = texto.replace(/\D/g, "").replace(/^0+/, "");
  if (!digitos) return "";
  const cents = digitos.padStart(3, "0");
  const inteiro = cents.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${inteiro},${cents.slice(-2)}`;
}

/** Valor que já está no estado: "1234,50" vira "1.234,50"; "50" (sem vírgula) conta como 50 reais. */
export const formatarDinheiro = (valor: string): string => (!valor ? "" : mascaraDinheiro(valor.includes(",") ? valor : `${valor.replace(/\D/g, "")}00`) || "0,00");

/**
 * Campo de dinheiro: igual a um <input>, mas formata enquanto digita (pontos e vírgula, centavos à direita).
 * O valor guardado continua um texto no formato "1.234,56" (o mesmo que parseBrl entende).
 */
export function Dinheiro({ value, onChange, className = "", ...resto }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & { value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <input
      {...resto}
      className={className}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={formatarDinheiro(value)}
      placeholder={resto.placeholder ?? "0,00"}
      onChange={(e) => onChange({ ...e, target: { value: mascaraDinheiro(e.target.value) } } as ChangeEvent<HTMLInputElement>)}
    />
  );
}
