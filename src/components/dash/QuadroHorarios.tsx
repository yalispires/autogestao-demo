"use client";

export type Quadro = Record<string, string[]>;

const atalho = "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-orange-300 hover:text-orange-800 focus-visible:outline-2 focus-visible:outline-orange-600";

/**
 * Quadro de dias (colunas) e horários (linhas): o aluno toca em cada horário em que pode.
 * O nome do dia marca o dia inteiro; o horário da esquerda marca aquele horário em todos os dias.
 */
export function QuadroHorarios({ dias, horas, valor, onChange }: { dias: { id: string; nome: string }[]; horas: string[]; valor: Quadro; onChange: (q: Quadro) => void }) {
  const tem = (d: string, h: string) => !!valor[d]?.includes(h);
  const poe = (celulas: [string, string][], marcar: boolean) => {
    const q: Quadro = { ...valor };
    for (const [d, h] of celulas) q[d] = marcar ? [...new Set([...(q[d] ?? []), h])].sort() : (q[d] ?? []).filter((x) => x !== h);
    onChange(q);
  };
  const alternaGrupo = (celulas: [string, string][]) => poe(celulas, !celulas.every(([d, h]) => tem(d, h)));
  const tudo = dias.flatMap((d) => horas.map((h): [string, string] => [d.id, h]));
  const total = tudo.filter(([d, h]) => tem(d, h)).length;

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-slate-800">Em quais horários você consegue? (segunda a sexta)</legend>
      <p className="text-xs text-slate-600">Toque em cada horário em que você pode. Toque no dia para marcar o dia inteiro, ou na hora para marcar todos os dias.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={atalho} onClick={() => poe(tudo, true)}>Posso em qualquer horário</button>
        <button type="button" className={atalho} onClick={() => onChange({})}>Limpar</button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full border-collapse text-center text-xs">
          <thead>
            <tr>
              <th scope="col" className="w-14 py-1 font-semibold text-slate-500">Hora</th>
              {dias.map((d) => <th key={d.id} scope="col" className="p-0.5"><button type="button" aria-label={`${d.nome}: dia inteiro`} aria-pressed={horas.every((h) => tem(d.id, h))} onClick={() => alternaGrupo(horas.map((h) => [d.id, h]))} className="w-full rounded-lg bg-slate-100 py-2 font-semibold text-slate-700 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-orange-600">{d.nome.slice(0, 3)}<span className="block text-[10px] font-normal text-slate-500">dia todo</span></button></th>)}
            </tr>
          </thead>
          <tbody>
            {horas.map((h) => (
              <tr key={h}>
                <th scope="row" className="p-0.5"><button type="button" aria-label={`${h} em todos os dias`} onClick={() => alternaGrupo(dias.map((d) => [d.id, h]))} className="w-full rounded-lg py-2 font-semibold tabular-nums text-slate-700 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-orange-600">{h}</button></th>
                {dias.map((d) => {
                  const on = tem(d.id, h);
                  return <td key={d.id} className="p-0.5"><button type="button" aria-label={`${d.nome} às ${h}`} aria-pressed={on} onClick={() => poe([[d.id, h]], !on)} className={`h-9 w-full rounded-lg border text-sm font-bold focus-visible:outline-2 focus-visible:outline-orange-600 ${on ? "border-transparent bg-orange-600 text-white" : "border-slate-200 bg-white text-transparent hover:border-orange-300"}`}>✓</button></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-600" role="status">{total === 0 ? "Nenhum horário marcado ainda." : `${total} horário(s) marcado(s) na semana.`}</p>
    </fieldset>
  );
}
