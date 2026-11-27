// Ícones próprios de veículo: silhueta de lado, mesmo traço e mesma grade (48 × 32) em todos. A carroceria leva um
// preenchimento suave da própria cor, então o desenho acompanha a cor da empresa.
import type { ReactNode } from "react";
import type { TipoVeiculo } from "@/domain/types";

export type DesenhoVeiculo = TipoVeiculo | "caminhao" | "ciclomotor";

/** A categoria manda quando o tipo não distingue (caminhão C e ACC). */
export function desenhoDe(v: { tipo?: TipoVeiculo; categoria?: string }): DesenhoVeiculo {
  if (v.categoria === "C") return "caminhao";
  if (v.categoria === "ACC") return "ciclomotor";
  if (v.categoria === "SIMULADOR") return "simulador";
  if (v.tipo) return v.tipo;
  return v.categoria === "A" ? "moto" : v.categoria === "D" ? "onibus" : v.categoria === "E" ? "carreta" : "carro";
}
export const NOME_DESENHO: Record<DesenhoVeiculo, string> = { carro: "Carro", moto: "Moto", caminhao: "Caminhão", onibus: "Ônibus", carreta: "Carreta", ciclomotor: "Ciclomotor", simulador: "Simulador" };

const corpo = { fill: "currentColor", fillOpacity: 0.2 } as const;
const Roda = ({ x, y = 24, r = 4.2 }: { x: number; y?: number; r?: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill="var(--roda, #fff)" />
    <circle cx={x} cy={y} r={r * 0.28} fill="currentColor" stroke="none" />
  </>
);

const DESENHOS: Record<DesenhoVeiculo, ReactNode> = {
  // hatch de autoescola, com o aviso no teto
  carro: (<>
    <path {...corpo} d="M4 23v-5.2c0-1.3.9-2.3 2.2-2.6l6-1.3 5-5.6c.7-.8 1.7-1.3 2.8-1.3h10.2c1.2 0 2.3.6 3 1.6l4.2 5.8 4.3 1.1c1.4.4 2.3 1.5 2.3 2.9V23c0 .6-.4 1-1 1H5c-.6 0-1-.4-1-1Z" />
    <path d="M15.5 14.2 19.6 9.8h5v4.4ZM28 9.8h2.8c.6 0 1.1.3 1.4.7l2.6 3.7H28Z" />
    <path {...corpo} d="M21.5 7V4.6h8V7" />
    <path d="M41.5 18h2.4" />
    <Roda x={13} /><Roda x={35.5} />
  </>),
  // naked de treinamento: tanque, banco, garfo e motor
  moto: (<>
    <Roda x={10} y={22.5} r={6.2} /><Roda x={38} y={22.5} r={6.2} />
    <path d="M10 22.5 18 15.5h10l5.5 7H22l-4-7M38 22.5 31.5 9.5 30.8 7.5M31.5 9.5H27M28 7.5h6" />
    <path {...corpo} d="M21 15.5c1.2-4 6.2-5.2 10-3.4l1.6 3.4Z" />
    <path {...corpo} d="M11.5 13h8.5c1.2 0 2 .9 2.3 2.5H15Z" />
    <path {...corpo} d="M21.5 18.5h8l-1.6 5h-4.8Z" />
  </>),
  // ciclomotor: rodas pequenas, assoalho baixo e escudo frontal
  ciclomotor: (<>
    <path {...corpo} d="M7 21c.4-4.6 4-7.4 9-7.4h3.4c1 0 1.8.7 2 1.7L23 22h7.6l3.2-12.4h2.6L41 21h-4a5.6 5.6 0 0 0-11 1.5H17.2A5.6 5.6 0 0 0 7 21Z" />
    <path d="M10.5 11.8h9.5M34.8 9.6 33.4 6h-4" />
    <Roda x={12} y={24.5} r={4} /><Roda x={37} y={24.5} r={4} />
  </>),
  // caminhão toco: baú e cabine no mesmo chassi
  caminhao: (<>
    <path {...corpo} d="M3 6.5h26v15H3Z" />
    <path d="M9.5 6.5v15M16 6.5v15M22.5 6.5v15" strokeOpacity={0.45} />
    <path {...corpo} d="M31 10.5h8c.7 0 1.3.3 1.7.9l3.8 5.2c.3.4.5.9.5 1.4v4c0 .6-.4 1-1 1H31Z" />
    <path d="M33.8 13.5h4.8l2.8 3.8h-7.6Z" />
    <path d="M3 23.5h28" />
    <Roda x={11} y={24.5} r={4} /><Roda x={38} y={24.5} r={4} />
  </>),
  // ônibus: corpo longo, fileira de janelas e porta
  onibus: (<>
    <path {...corpo} d="M3 8c0-2 1.6-3.5 3.5-3.5H39c2.3 0 3.9 1.2 4.7 3.4l1.1 3.6c.1.4.2.9.2 1.3V22c0 .6-.4 1-1 1H4c-.6 0-1-.4-1-1Z" />
    <path d="M6.5 8.5h6v6h-6ZM15 8.5h6v6h-6ZM23.5 8.5h6v6h-6ZM38 8.5h3.6l1.7 6H38Z" />
    <path d="M32 23V8.5h3.8V23M3 18.2h29M35.8 18.2H45" />
    <Roda x={11} /><Roda x={39} />
  </>),
  // carreta: cavalo separado do semirreboque, com eixos duplos
  carreta: (<>
    <path {...corpo} d="M2 6h27v13.5H2Z" />
    <path d="M8.75 6v13.5M15.5 6v13.5M22.25 6v13.5" strokeOpacity={0.45} />
    <path d="M2 21.5h30M29 21.5h6" />
    <path {...corpo} d="M33.5 9h6.2c.7 0 1.3.3 1.6.9l3.9 6c.2.4.3.8.3 1.2V22H33.5Z" />
    <path d="M36 12h3.4l2.9 4.4H36Z" />
    <Roda x={7.5} y={25} r={3.4} /><Roda x={16} y={25} r={3.4} /><Roda x={34.5} y={25} r={3.4} /><Roda x={42.5} y={25} r={3.4} />
  </>),
  // simulador: tela com a pista e o volante na frente
  simulador: (<>
    <path {...corpo} d="M17 3.5h26c.8 0 1.5.7 1.5 1.5v13c0 .8-.7 1.5-1.5 1.5H17c-.8 0-1.5-.7-1.5-1.5V5c0-.8.7-1.5 1.5-1.5Z" />
    <path d="M23 19.5 28 8.5h4l5 11M30 11v2M30 15.5v2.5M30 19.5V25M24 27.5h12" />
    <circle cx="12" cy="20" r="8" fill="var(--roda, #fff)" />
    <circle cx="12" cy="20" r="2.2" {...corpo} />
    <path d="M4.2 19h5.6M14.2 19h5.6M12 22.2V28" />
  </>),
};

export function IconeVeiculo({ tipo, categoria, className = "h-6 w-9", titulo }: { tipo?: TipoVeiculo; categoria?: string; className?: string; /** quando o ícone aparece sem o nome ao lado */ titulo?: string }) {
  const d = desenhoDe({ tipo, categoria });
  return (
    <svg viewBox="0 0 48 32" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" data-veiculo={d} {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}>
      {DESENHOS[d]}
    </svg>
  );
}

/** O ícone dentro de um quadro, para listas e cartões de veículo. */
export function SeloVeiculo({ tipo, categoria, tamanho = "md" }: { tipo?: TipoVeiculo; categoria?: string; tamanho?: "sm" | "md" }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg bg-orange-100 text-orange-800 [--roda:#fff] ${tamanho === "sm" ? "h-8 w-11" : "h-11 w-14"}`}>
      <IconeVeiculo tipo={tipo} categoria={categoria} className={tamanho === "sm" ? "h-6 w-9" : "h-8 w-12"} />
    </span>
  );
}
