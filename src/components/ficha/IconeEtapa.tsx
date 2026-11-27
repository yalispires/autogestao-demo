// Um desenho próprio para cada etapa do processo do aluno. Mesma família dos ícones de veículo: grade 32 × 32,
// mesmo traço e preenchimento suave da própria cor.
import type { ReactNode } from "react";

const corpo = { fill: "currentColor", fillOpacity: 0.2 } as const;

const DESENHOS: Record<string, ReactNode> = {
  // matrícula: o contrato com a assinatura
  contrato: (<>
    <path {...corpo} d="M7 4h12l6 6v17c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V5c0-.6.4-1 1-1Z" />
    <path d="M19 4v6h6M10.5 13h7M10.5 17h11M10.5 23c1.4-2.8 2.8-2.8 3.2-.8s1.6 1.6 2.6 0 1.6-.8 2.2 0h3" />
  </>),
  // taxas: o boleto/recibo com a moeda confirmada
  taxas: (<>
    <path {...corpo} d="M6 4h16v14.5L19.500 17l-2.8 1.5L14 17l-2.7 1.5L8.600 17 6 18.500Z" />
    <path d="M10 8.500h8M10 12.500h5" />
    <circle cx="21.500" cy="22" r="6.500" fill="var(--furo, #fff)" />
    <path d="m18.800 22 1.9 1.9 3.5-3.8" />
  </>),
  // exames médico e psicológico: coração com o traçado
  medicos: (<>
    <path {...corpo} d="M16 27C9 22.500 4.500 18 4.500 12.500 4.500 8.900 7.200 6 10.600 6c2.300 0 4.300 1.200 5.400 3.100C17.100 7.200 19.100 6 21.400 6c3.400 0 6.100 2.900 6.100 6.500C27.500 18 23 22.500 16 27Z" />
    <path d="M7.500 15.500H12l2-4 3.500 8 2.200-4h4.800" />
  </>),
  // etapa teórica: apostila aberta com marcador
  teorica: (<>
    <path {...corpo} d="M16 8.500C13 6.200 8.500 5.700 4.500 6.500v18c4-.8 8.500-.3 11.500 2 3-2.300 7.500-2.800 11.500-2v-18c-4-.8-8.500-.3-11.500 2Z" />
    <path d="M16 8.500v18M8 11.500c1.6-.1 3.200.1 4.500.6M8 16c1.600-.1 3.200.1 4.500.6M20 6.300v8l2.200-1.800 2.200 1.8v-8.300" />
  </>),
  // exame teórico: folha de prova de marcar
  teorico: (<>
    <path {...corpo} d="M7 5.500h18c.6 0 1 .4 1 1V27c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V6.500c0-.6.4-1 1-1Z" />
    <path d="M12 5.500V4h8v1.500M10 11.500h3v3h-3ZM10 19h3v3h-3ZM16.500 13h5.500M16.500 20.500h5.500m-11.800-8 1.1 1.2 2.4-3" />
  </>),
  // aulas práticas: o cone de treino
  aulas: (<>
    <path {...corpo} d="M13.300 5.500h5.400L24 24H8Z" />
    <path d="M11.600 12.500h8.800M9.900 18.500h12.2" />
    <path {...corpo} d="M4.500 24h23v3.500h-23Z" />
  </>),
  // exame prático: baliza, o carro visto de cima entre as hastes
  pratico: (<>
    <rect {...corpo} x="11" y="5" width="10" height="22" rx="3.500" />
    <path d="M13 12.500c2-.9 4-.9 6 0M13 21c2 .9 4 .9 6 0M9 10.500h2M21 10.500h2" />
    <circle cx="5" cy="5.500" r="1.800" /><circle cx="27" cy="5.500" r="1.800" /><circle cx="5" cy="26.500" r="1.800" /><circle cx="27" cy="26.500" r="1.800" />
  </>),
  // conclusão: a habilitação
  conclusao: (<>
    <rect {...corpo} x="3.500" y="7" width="25" height="18" rx="2.500" />
    <circle cx="10.500" cy="14" r="2.600" />
    <path d="M6.800 21c.6-4 6.800-4 7.4 0M17.500 12.500h7M17.500 16.500h5" />
    <path d="m18.500 21 2 1.800 4-3.8" />
  </>),
};

export function IconeEtapa({ id, className = "h-7 w-7" }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden data-etapa={id}>
      {DESENHOS[id] ?? DESENHOS.contrato}
    </svg>
  );
}
