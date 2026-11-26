"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chips } from "@/components/ui";
import { PERIODOS, periodo, type Periodo, type PeriodoId } from "@/domain/indicadores";
import { HOJE } from "@/domain/relogio";
import { addDays } from "@/lib/money";
import { inputCls, useStore } from "@/components/fase2/store";
import { comFiltro, guardarFiltro, lerFiltro } from "@/lib/destinos";
import { useEscopoUnidade } from "@/components/fase3/shared";

/** Filtros de período e unidade (os mesmos do painel do gestor), respeitando as unidades que a pessoa pode ver. */
export function useFiltroPeriodo(inicial: PeriodoId = "mes", unidadeInicial = "", compacta = false) {
  const veio = lerFiltro(useStore().intencao);
  const [per, setPer] = useState<PeriodoId>(() => (PERIODOS.some((x) => x.id === veio?.per) ? (veio!.per as PeriodoId) : inicial));
  const [pers, setPers] = useState(() => ({ de: veio?.de || addDays(HOJE, -30), ate: veio?.ate || HOJE }));
  const [unidadeSel, setUnidade] = useState(() => veio?.unidade ?? unidadeInicial);
  const esc = useEscopoUnidade(unidadeSel);
  const inicio = useRef(`${per}|${unidadeSel}|${pers.de}|${pers.ate}`);
  useEffect(() => {
    const agora = `${per}|${unidadeSel}|${pers.de}|${pers.ate}`;
    if (agora === inicio.current) return; // só depois que a pessoa mexer no filtro
    inicio.current = "";
    guardarFiltro(comFiltro(per, unidadeSel, pers.de, pers.ate));
  }, [per, unidadeSel, pers]);
  const p: Periodo = useMemo(() => periodo(per, HOJE, pers), [per, pers]);
  const unidade = esc.efetiva;
  const datas = per === "personalizado" && (<>
    <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">De</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.de} max={HOJE} onChange={(e) => setPers({ ...pers, de: e.target.value })} /></label>
    <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Até</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.ate} max={HOJE} onChange={(e) => setPers({ ...pers, ate: e.target.value })} /></label>
  </>);
  const barra = compacta ? (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <Chips small label="Período" value={per} onChange={setPer} options={PERIODOS} />{datas}
      <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />
      <p className="pb-2 text-xs font-medium text-slate-600">{p.rotulo}</p>
    </div>
  ) : (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <Chips small label="Período" value={per} onChange={setPer} options={PERIODOS} />
        {per === "personalizado" && <>
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">De</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.de} max={HOJE} onChange={(e) => setPers({ ...pers, de: e.target.value })} /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Até</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.ate} max={HOJE} onChange={(e) => setPers({ ...pers, ate: e.target.value })} /></label>
        </>}
      </div>
      <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />
      <p className="text-xs text-slate-500"><strong className="text-slate-700">{p.rotulo}</strong></p>
    </div>
  );
  return { p, unidade: unidade || undefined, barra };
}
