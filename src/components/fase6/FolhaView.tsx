"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Badge, Card, Chips, Mais } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useEscopoUnidade, useUsuarioAtual } from "@/components/fase3/shared";
import { nomeDoMes } from "@/components/dash/QuadroMeta";
import { definirSalario, folhaDoMes, pagarFolha, salarioDe, type LinhaFolha } from "@/domain/folha";
import { saldoConta } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import { brl, parseBrl, toInput } from "@/lib/money";

const CARGO: Record<string, string> = { gestor: "Gestor", gerente: "Gerente", atendente: "Vendedora", instrutor: "Instrutor" };
const dm = (d: string) => d.split("-").reverse().join("/");
const desloca = (mes: string, n: number) => new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
const rotulo = "mb-1 block text-xs font-semibold text-slate-600";

/** Baixa de um pagamento: o valor já vem montado; só escolher a conta (e ajustar, se precisar). */
export function Baixa({ l, mes, contaPadrao, onContaPadrao, onFeito }: { l: LinhaFolha; mes: string; contaPadrao: string; onContaPadrao: (id: string) => void; onFeito: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const contas = state.fin.contas.filter((c) => c.ativa !== false);
  const conta = contas.find((c) => c.id === contaPadrao)?.id ?? contas.find((c) => c.tipo === "banco")?.id ?? contas[0]?.id ?? "";
  const [ajuste, setAjuste] = useState("");
  const [sinal, setSinal] = useState<"desconto" | "acrescimo">("desconto");
  const [obs, setObs] = useState("");
  const ajusteCents = parseBrl(ajuste) * (sinal === "desconto" ? -1 : 1);
  const total = l.totalCents + ajusteCents;
  const pagar = () => {
    const r = run((s) => pagarFolha(s, { funcionarioId: l.funcionarioId, mes, contaId: conta, ajusteCents, observacao: obs || undefined, usuarioId: u.id, hoje: HOJE }));
    onFeito(r.ok ? `Pagamento de ${l.nome} registrado: ${brl(total)}.` : r.erro, r.ok);
  };
  return (
    <div className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/50 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block"><span className={rotulo}>Sai de qual conta?</span><select className={`${inputCls} !w-64`} value={conta} onChange={(e) => onContaPadrao(e.target.value)}>{contas.map((c) => <option key={c.id} value={c.id}>{c.nome} ({brl(saldoConta(state, c.id))})</option>)}</select></label>
        <label className="block"><span className={rotulo}>Ajuste (opcional)</span>
          <span className="flex gap-2"><select className={`${inputCls} !w-32`} aria-label="Tipo de ajuste" value={sinal} onChange={(e) => setSinal(e.target.value as "desconto" | "acrescimo")}><option value="desconto">Desconto</option><option value="acrescimo">Acréscimo</option></select><Dinheiro className={`${inputCls} !w-32`} aria-label="Valor do ajuste" value={ajuste} onChange={(e) => setAjuste(e.target.value)} /></span>
        </label>
        {ajusteCents !== 0 && <label className="block min-w-48 flex-1"><span className={rotulo}>Por quê? (obrigatório)</span><input className={inputCls} placeholder="Ex.: adiantamento do dia 10…" value={obs} onChange={(e) => setObs(e.target.value)} /></label>}
      </div>
      {mes === HOJE.slice(0, 7) && <p className="text-xs text-amber-800">O mês ainda não terminou: comissão e prêmio podem aumentar até o dia 30.</p>}
      <button type="button" className={btnCls} disabled={total <= 0 || (ajusteCents !== 0 && !obs.trim())} onClick={pagar}>Dar baixa em {brl(total)}</button>
    </div>
  );
}

function Salarios({ unidade, onFeito }: { unidade?: string; onFeito: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const pessoas = state.funcionarios.filter((f) => f.ativo && (!unidade || f.unidade === unidade)).sort((a, b) => a.unidade.localeCompare(b.unidade) || a.nome.localeCompare(b.nome));
  const [valores, setValores] = useState<Record<string, string>>({});
  const semSalario = pessoas.filter((f) => !salarioDe(state, f.id)).length;
  return (
    <Mais resumo={`Salários base (${pessoas.length - semSalario} de ${pessoas.length} definidos)`}>
      <p className="text-xs text-slate-500">Defina uma vez. Todo mês o pagamento já aparece montado: salário base + comissão + prêmio da meta.</p>
      <ul className="divide-y divide-slate-100">
        {pessoas.map((f) => {
          const atual = salarioDe(state, f.id)?.baseCents ?? 0;
          const v = valores[f.id] ?? toInput(atual);
          return (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0"><span className="block text-sm font-medium text-slate-900">{f.nome}</span><span className="block text-xs text-slate-500">{CARGO[f.cargo] ?? f.cargo} · {f.unidade.replace("Unidade ", "")}</span></span>
              <span className="flex items-center gap-2">
                <Dinheiro className={`${inputCls} !w-36`} aria-label={`Salário base de ${f.nome}`} value={v} onChange={(e) => setValores({ ...valores, [f.id]: e.target.value })} />
                <button type="button" className={btn2Cls} disabled={parseBrl(v) === atual} onClick={() => { const r = run((s) => definirSalario(s, { funcionarioId: f.id, baseCents: parseBrl(v), usuarioId: u.id, hoje: HOJE })); onFeito(r.ok ? `Salário de ${f.nome} salvo.` : r.erro, r.ok); }}>Salvar</button>
              </span>
            </li>
          );
        })}
      </ul>
    </Mais>
  );
}

/** Salários e pagamento do mês: já vem montado, com baixa em um passo. */
export function FolhaView() {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const [mes, setMes] = useState(HOJE.slice(0, 7));
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva || undefined;
  const [aberto, setAberto] = useState<string | null>(null);
  const [conta, setConta] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  if (!u.pode("folha")) return <p className="text-sm text-slate-600">Salários e pagamentos aparecem só para quem tem permissão (por padrão, o gestor).</p>;
  const linhas = folhaDoMes(state, { mes, unidade });
  const aPagar = linhas.filter((l) => !l.pago).reduce((a, l) => a + l.totalCents, 0);
  const pago = linhas.reduce((a, l) => a + (l.pago?.totalCents ?? 0), 0);
  const meses = [0, -1, -2, -3, -4].map((n) => { const id = desloca(HOJE.slice(0, 7), n); return { id, label: nomeDoMes(id) }; });
  const feito = (t: string, ok: boolean) => { setMsg({ t, ok }); if (ok) setAberto(null); };

  return (
    <div className="space-y-4">
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <Chips small label="Mês" value={mes} onChange={(m) => { setMes(m); setAberto(null); }} options={meses} />
        <Chips small label="Unidade" value={esc.efetiva} onChange={setUnidade} options={esc.opcoes} />
      </div>
      <Card title={`Pagamento de ${nomeDoMes(mes)}`} action={<span className="text-sm text-slate-600">falta pagar <strong className="tabular-nums text-slate-900">{brl(aPagar)}</strong> · pago <span className="tabular-nums">{brl(pago)}</span></span>}>
        {linhas.length === 0 ? <p className="text-sm text-slate-500">Ninguém com salário ou comissão neste mês. Defina os salários base abaixo.</p> : (
          <ul className="divide-y divide-slate-100">
            {linhas.map((l) => (
              <li key={l.funcionarioId} className="py-3">
                <div className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_minmax(0,1.2fr)_auto]">
                  <span className="min-w-0"><span className="block truncate font-medium text-slate-900">{l.nome}</span><span className="block text-xs text-slate-500">{CARGO[l.cargo] ?? l.cargo} · {l.unidade.replace("Unidade ", "")}</span></span>
                  <span className="text-sm tabular-nums"><span className="mr-2 text-xs text-slate-500 sm:block">Salário base</span>{brl(l.baseCents)}</span>
                  <span className="text-sm tabular-nums"><span className="mr-2 text-xs text-slate-500 sm:block">Comissão</span>{brl(l.comissaoCents)}</span>
                  <span className="text-sm tabular-nums"><span className="mr-2 text-xs text-slate-500 sm:block">Prêmio de meta</span>{brl(l.premioCents)}</span>
                  <span className="text-sm font-semibold tabular-nums"><span className="mr-2 text-xs font-normal text-slate-500 sm:block">{l.pago ? "Pago" : "A pagar"}</span>{brl(l.totalCents)}</span>
                  {l.pago ? <Badge tom="ok">pago em {dm(l.pago.data)}</Badge> : <button type="button" className={btnCls} aria-expanded={aberto === l.funcionarioId} onClick={() => setAberto(aberto === l.funcionarioId ? null : l.funcionarioId)}>Dar baixa</button>}
                </div>
                {l.retidaCents > 0 && !l.pago && <p className="mt-1 text-xs text-amber-800">{brl(l.retidaCents)} de comissão ainda não liberada (venda sem quitação): fica fora deste pagamento.</p>}
                {l.complemento && <p className="mt-1 text-xs text-slate-600">Complemento: comissão liberada depois do pagamento do mês.</p>}
                {l.pago?.observacao && <p className="mt-1 text-xs text-slate-500">Ajuste de {brl(l.pago.ajusteCents)}: {l.pago.observacao}</p>}
                {aberto === l.funcionarioId && !l.pago && <div className="mt-2"><Baixa l={l} mes={mes} contaPadrao={conta} onContaPadrao={setConta} onFeito={feito} /></div>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-slate-500">A baixa lança o salário na categoria Salários e a comissão (com o prêmio) na categoria Comissões, e entra no financeiro e no fluxo de caixa. Impostos e encargos não são calculados aqui.</p>
      </Card>
      <Salarios unidade={unidade} onFeito={feito} />
    </div>
  );
}
