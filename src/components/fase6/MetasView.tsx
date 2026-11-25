"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Badge, Card, Chips, PageHeader } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useEscopoUnidade, useUsuarioAtual } from "@/components/fase3/shared";
import { Niveis, nomeDoMes } from "@/components/dash/QuadroMeta";
import { MAX_NIVEIS, METRICAS_META, copiarMetas, definirMeta, elegiveisAMeta, metaDe, metricaPadrao, progressoPessoal } from "@/domain/metas";
import { HOJE } from "@/domain/relogio";
import type { Funcionario, MetricaMeta } from "@/domain/types";
import { parseBrl, toInput } from "@/lib/money";

const CARGO: Record<string, string> = { atendente: "Vendedora", gerente: "Gerente", instrutor: "Instrutor" };
const desloca = (mes: string, n: number) => new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const rotulo = "mb-1 block text-xs font-semibold text-slate-600";

function Editor({ f, mes, onSalvo }: { f: Funcionario; mes: string; onSalvo: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const atual = metaDe(state, f.id, mes);
  const [metrica, setMetrica] = useState<MetricaMeta>(atual?.metrica ?? metricaPadrao(f.cargo));
  const def = METRICAS_META.find((m) => m.id === metrica)!;
  const paraTexto = (v: number, dinheiro: boolean) => (dinheiro ? toInput(v) : String(v));
  const [niveis, setNiveis] = useState(() => atual?.niveis.map((n) => ({ alvo: paraTexto(n.alvo, METRICAS_META.find((m) => m.id === atual.metrica)!.dinheiro), premio: toInput(n.premioCents ?? 0) })) ?? [{ alvo: "", premio: "" }]);
  const salvar = (lista: typeof niveis) => {
    const prontos = lista.filter((n) => n.alvo.trim()).map((n) => ({ alvo: def.dinheiro ? parseBrl(n.alvo) : Number(n.alvo), premioCents: parseBrl(n.premio) || undefined }));
    const r = run((s) => definirMeta(s, { funcionarioId: f.id, mes, metrica, niveis: prontos, usuarioId: u.id, hoje: HOJE }));
    onSalvo(r.ok ? (prontos.length ? `Meta de ${f.nome} salva.` : `Meta de ${f.nome} removida.`) : r.erro, r.ok);
  };
  return (
    <div className="space-y-3 border-t border-slate-100 pt-3">
      <label className="block max-w-sm"><span className={rotulo}>Medida da meta</span>
        <select className={inputCls} value={metrica} onChange={(e) => { setMetrica(e.target.value as MetricaMeta); setNiveis([{ alvo: "", premio: "" }]); }}>{METRICAS_META.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        <span className="mt-1 block text-xs text-slate-500">{def.ajuda}</span>
      </label>
      <ul className="space-y-2">
        {niveis.map((n, i) => (
          <li key={i} className="flex flex-wrap items-end gap-2">
            <label className="block"><span className={rotulo}>Nível {i + 1}: alvo{def.dinheiro ? " (R$)" : ""}</span>
              {def.dinheiro
                ? <Dinheiro className={`${inputCls} !w-40`} aria-label={`Alvo do nível ${i + 1}`} value={n.alvo} onChange={(e) => setNiveis(niveis.map((x, j) => (j === i ? { ...x, alvo: e.target.value } : x)))} />
                : <input className={`${inputCls} !w-32`} inputMode="numeric" aria-label={`Alvo do nível ${i + 1}`} value={n.alvo} onChange={(e) => setNiveis(niveis.map((x, j) => (j === i ? { ...x, alvo: e.target.value.replace(/\D/g, "").slice(0, 5) } : x)))} />}
            </label>
            <label className="block"><span className={rotulo}>Prêmio (opcional)</span><Dinheiro className={`${inputCls} !w-36`} aria-label={`Prêmio do nível ${i + 1}`} value={n.premio} onChange={(e) => setNiveis(niveis.map((x, j) => (j === i ? { ...x, premio: e.target.value } : x)))} /></label>
            {niveis.length > 1 && <button type="button" className={btn2Cls} onClick={() => setNiveis(niveis.filter((_, j) => j !== i))}>Remover</button>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {niveis.length < MAX_NIVEIS && <button type="button" className={btn2Cls} onClick={() => setNiveis([...niveis, { alvo: "", premio: "" }])}>+ Adicionar nível {niveis.length + 1}</button>}
        <button type="button" className={btnCls} disabled={!niveis.some((n) => n.alvo.trim())} onClick={() => salvar(niveis)}>Salvar meta</button>
        {atual && <button type="button" className={btn2Cls} onClick={() => salvar([])}>Remover meta do mês</button>}
      </div>
      <p className="text-xs text-slate-500">O prêmio vale para o nível mais alto que a pessoa atingir (não soma os anteriores) e aparece no pagamento do mês.</p>
    </div>
  );
}

/** Metas individuais do mês: vendedoras e instrutores, com até 3 níveis cada. */
export function MetasView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [mes, setMes] = useState(HOJE.slice(0, 7));
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const [editando, setEditando] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const pessoas = elegiveisAMeta(state, esc.efetiva ? [esc.efetiva] : undefined).sort((a, b) => a.cargo.localeCompare(b.cargo) || a.nome.localeCompare(b.nome));
  const meses = [1, 0, -1, -2, -3].map((n) => { const id = desloca(HOJE.slice(0, 7), n); return { id, label: nomeDoMes(id) }; });
  const comMeta = pessoas.filter((p) => metaDe(state, p.id, mes)).length;

  return (
    <div className="space-y-4">
      <PageHeader titulo="Metas" subtitulo="Defina até 3 níveis por mês para cada vendedora e instrutor. O progresso é calculado sozinho." />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <Chips small label="Mês" value={mes} onChange={(m) => { setMes(m); setEditando(null); }} options={meses} />
        <Chips small label="Unidade" value={esc.efetiva} onChange={setUnidade} options={esc.opcoes} />
        <button type="button" className={btn2Cls} onClick={() => { const r = run((s) => copiarMetas(s, { deMes: desloca(mes, -1), paraMes: mes, usuarioId: u.id, hoje: HOJE })); setMsg(r.ok ? { t: "Metas do mês anterior copiadas.", ok: true } : { t: r.erro, ok: false }); }}>Copiar metas do mês anterior</button>
        <p className="pb-2 text-xs text-slate-500">{comMeta} de {pessoas.length} com meta</p>
      </div>
      {pessoas.length === 0 && <p className="text-sm text-slate-500">Nenhuma vendedora ou instrutor ativo nesta unidade.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {pessoas.map((f) => {
          const p = progressoPessoal(state, f.id, mes);
          const aberto = editando === f.id;
          return (
            <Card key={f.id} title={f.nome} action={<span className="flex items-center gap-2"><Badge tom="info">{CARGO[f.cargo]}</Badge><span className="text-xs text-slate-500">{f.unidade.replace("Unidade ", "")}</span></span>}>
              <div className="space-y-3">
                {p ? <Niveis p={p} /> : <p className="text-sm text-slate-500">Sem meta em {nomeDoMes(mes)}.</p>}
                <button type="button" className={btn2Cls} aria-expanded={aberto} onClick={() => setEditando(aberto ? null : f.id)}>{aberto ? "Fechar" : p ? "Editar meta" : "Definir meta"}</button>
                {aberto && <Editor key={f.id + mes} f={f} mes={mes} onSalvo={(t, ok) => { setMsg({ t, ok }); if (ok) setEditando(null); }} />}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
