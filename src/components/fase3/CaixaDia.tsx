"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Icone } from "@/components/Icone";
import { Badge, Card } from "@/components/ui";
import { notaDoDia, salvarNotaDoDia } from "@/domain/conferencia";
import { relatorioDoDia, type LinhaRecebida } from "@/domain/despesas";
import { fazerSangria, gavetaDoCaixa } from "@/domain/finance";
import { agoraTexto } from "@/domain/relogio";
import { abrirImpressao } from "@/lib/impressao";
import { htmlRelatorioDoDia } from "@/lib/relatorioDoDia";
import { HOJE } from "@/domain/relogio";
import { brl, parseBrl, toInput } from "@/lib/money";
import { btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "./shared";


const dm = (d: string) => d.split("-").reverse().join("/");
const dataHora = (t: string) => `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)} ${t.slice(11)}`;

function Tabela({ titulo, total, vazio, colunas, children, vazioTexto }: { titulo: string; total?: number; vazio: boolean; colunas: string[]; children: React.ReactNode; vazioTexto?: string }) {
  return (
    <section aria-label={titulo} className="break-inside-avoid">
      <h3 className="mb-1.5 flex items-baseline justify-between border-b border-slate-200 pb-1 text-sm font-semibold text-slate-800"><span>{titulo}</span>{total !== undefined && <span className="tabular-nums">{brl(total)}</span>}</h3>
      {vazio ? <p className="py-1 text-sm text-slate-500">{vazioTexto ?? "Nada hoje."}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="text-xs text-slate-500"><tr>{colunas.map((x, k) => <th key={x} className={`py-1 pr-3 font-medium ${k === colunas.length - 1 ? "text-right" : ""}`}>{x}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{children}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
const Td = ({ children, fim, fraco }: { children: React.ReactNode; fim?: boolean; fraco?: boolean }) => <td className={`py-1.5 pr-3 ${fim ? "text-right font-semibold tabular-nums" : ""} ${fraco ? "text-xs text-slate-500" : ""}`}>{children}</td>;

/** O relatório do dia da funcionária: tudo o que ela movimentou, no desenho do relatório de fechamento que a equipe já conhece. */
export function RelatorioDoDia({ caixaId }: { caixaId: string }) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const r = relatorioDoDia(state, caixaId, HOJE);
  const linha = (l: LinhaRecebida, extra?: string) => (
    <tr key={l.id}>
      <Td>{l.alunoNome}</Td><Td fraco>{l.estorno ? "estorno" : l.descricao}{extra ? ` · ${extra}` : ""}</Td>
      <Td fim>{!l.confirmado && !l.estorno && <span className="mr-2 align-middle"><Badge tom="media">aguardando</Badge></span>}<span className={l.valorCents < 0 ? "text-red-600" : ""}>{brl(l.valorCents)}</span></Td>
    </tr>
  );
  const soma = (l: LinhaRecebida[]) => l.reduce((a, x) => a + x.valorCents, 0);
  const entradas = r.resumo.dinheiroCents + r.resumo.pixCents + r.resumo.cartaoCents + r.resumo.outrosCents;
  const resultado = entradas - r.resumo.saidasCents;
  const cards: [string, number][] = [["Dinheiro", r.resumo.dinheiroCents], ["Pix e transferência", r.resumo.pixCents], ["Cartão", r.resumo.cartaoCents], ["Total recebido", entradas]];
  return (
    <div className="area-impressao space-y-5">
      <Card title="Movimentações do dia" action={<button type="button" className={`${btn2Cls} print:hidden`} onClick={() => { abrirImpressao(htmlRelatorioDoDia(r, { empresa: state.cadastro.empresa, geradoPor: state.funcionarios.find((f) => f.id === u.id)?.nome ?? "—", geradoEm: dataHora(agoraTexto()) })); }}><Icone nome="receipt" className="h-4 w-4 shrink-0" /> Imprimir / PDF</button>}>
        <p className="mb-4 text-sm text-slate-600"><strong className="text-slate-900">{r.funcionarioNome}</strong> · {r.caixaNome} · {dm(r.data)}</p>
        <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {cards.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-slate-50 p-3"><dt className="text-xs text-slate-500">{k}</dt><dd className="text-lg font-bold tabular-nums">{brl(v)}</dd></div>
          ))}
        </dl>
        <div className="space-y-4">
          <div className="space-y-5 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4">
          <h2 className="flex items-baseline justify-between text-sm font-bold uppercase tracking-wide text-emerald-800"><span>Entradas</span><span className="tabular-nums">{brl(entradas)}</span></h2>
          <Tabela titulo="Recebido em dinheiro" total={soma(r.dinheiro)} vazio={r.dinheiro.length === 0} colunas={["Aluno", "Referente a", "Valor"]}>{r.dinheiro.map((l) => linha(l))}</Tabela>
          <Tabela titulo="Recebido por Pix e transferência" total={soma(r.pix)} vazio={r.pix.length === 0} colunas={["Aluno", "Referente a", "Valor"]}>{r.pix.map((l) => linha(l, l.contaNome))}</Tabela>
          <Tabela titulo="Recebido no cartão (para conferir)" total={soma(r.cartao)} vazio={r.cartao.length === 0} colunas={["Aluno", "Referente a", "Valor"]}>{r.cartao.map((l) => linha(l, [l.detalhe, l.contaNome].filter(Boolean).join(" · ")))}</Tabela>
          {r.outros.length > 0 && <Tabela titulo="Boleto e outros" total={soma(r.outros)} vazio={false} colunas={["Aluno", "Referente a", "Valor"]}>{r.outros.map((l) => linha(l))}</Tabela>}
          </div>
          <section aria-label="Saídas do caixa" className="break-inside-avoid rounded-2xl border border-red-300 bg-red-50/70 p-4">
            <h3 className="mb-2 flex items-baseline justify-between text-sm font-bold uppercase tracking-wide text-red-800"><span>Saídas do caixa</span><span className="tabular-nums">{brl(r.resumo.saidasCents)}</span></h3>
            {r.saidas.length === 0 ? <p className="py-1 text-sm text-slate-500">Nenhuma despesa hoje.</p> : r.saidas.map((g) => (
              <div key={g.grupo} className="mb-2">
                <p className="flex justify-between text-xs font-semibold text-slate-500"><span>{g.grupo}</span><span className="tabular-nums">{brl(g.totalCents)}</span></p>
                <ul className="divide-y divide-slate-100 text-sm">{g.itens.map((i) => <li key={i.id} className="flex justify-between gap-3 py-1.5"><span>{i.descricao} <span className="text-xs text-slate-500">· {i.tipo} · {i.comprovante ? "com recibo" : "sem recibo"}</span></span><span className="tabular-nums">− {brl(i.valorCents)}</span></li>)}</ul>
              </div>
            ))}
          </section>
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
          <Tabela titulo="Vendas de hoje para receber depois" total={r.aReceber.reduce((a, x) => a + x.valorCents, 0)} vazio={r.aReceber.length === 0} colunas={["Aluno", "Forma e vencimento", "Valor"]} vazioTexto="Nenhuma venda a prazo hoje.">
            {r.aReceber.slice(0, 12).map((x) => <tr key={x.id}><Td>{x.alunoNome}</Td><Td fraco>{x.forma} · vence {dm(x.vencimento)} · {x.descricao}</Td><Td fim>{brl(x.valorCents)}</Td></tr>)}
          </Tabela>
          {r.aReceber.length > 12 && <p className="-mt-4 text-xs text-slate-500">Mostrando 12 de {r.aReceber.length} parcelas; o total acima inclui todas.</p>}
          {r.descontos.length > 0 && <Tabela titulo="Descontos liberados" total={r.descontos.reduce((a, x) => a + x.valorCents, 0)} vazio={false} colunas={["Aluno", "Liberado por", "Valor"]}>
            {r.descontos.map((x) => <tr key={x.id}><Td>{x.alunoNome}</Td><Td fraco>{x.liberadoPor}</Td><Td fim>{brl(x.valorCents)}</Td></tr>)}
          </Tabela>}
          <Tabela titulo="Sangrias" total={r.resumo.sangriasCents} vazio={r.sangrias.length === 0} colunas={["Envelope", "Valor"]} vazioTexto="Nenhuma sangria hoje.">
            {r.sangrias.map((x) => <tr key={x.id}><Td fraco>{x.status}</Td><Td fim>− {brl(x.valorCents)}</Td></tr>)}
          </Tabela>
          </div>
        </div>
        <div role="status" className={`mt-6 flex items-center justify-between gap-3 rounded-2xl border-2 p-4 ${resultado >= 0 ? "border-emerald-500 bg-emerald-100 text-emerald-900" : "border-red-500 bg-red-100 text-red-900"}`}>
          <span className="text-sm font-semibold">Resultado do dia <span className="font-normal opacity-80">(entradas − saídas)</span></span>
          <strong className="text-xl tabular-nums">{resultado < 0 ? "− " : ""}{brl(Math.abs(resultado))}</strong>
        </div>
        <dl className="mt-3 space-y-1 px-1 text-sm text-slate-600">
          <div className="flex justify-between"><dt>Sangrias do dia (dinheiro que já saiu da gaveta)</dt><dd className="tabular-nums">{brl(r.resumo.sangriasCents)}</dd></div>
          <div className="flex justify-between font-semibold text-slate-900"><dt>Dinheiro na gaveta agora</dt><dd className="tabular-nums">{brl(r.resumo.naGavetaCents)}</dd></div>
        </dl>
      </Card>
    </div>
  );
}

/** Retiradas de dinheiro de hoje (cada uma vai para um envelope lacrado). */
export function SangriasDoDia({ caixaId }: { caixaId: string }) {
  const { state } = useStore();
  const l = state.fin.fechamentos.filter((f) => f.contaId === caixaId && f.data === HOJE && f.sangria);
  return (
    <Card title="Sangrias de hoje" action={l.length > 0 ? <span className="text-sm font-semibold tabular-nums">{brl(l.reduce((a, f) => a + f.valorEnvelopeCents, 0))}</span> : undefined}>
      {l.length === 0 ? <p className="text-sm text-slate-500">Nenhuma sangria hoje.</p> : (
        <ul className="divide-y divide-slate-100 text-sm">
          {l.map((f) => <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5"><span className="text-slate-700">Envelope {f.status === "lacrado" ? "lacrado, esperando conferência" : f.status === "no_cofre" ? (f.conferidoPorId ? "no cofre, conferido" : "no cofre, aguardando conferência") : "depositado"}</span><strong className="tabular-nums">− {brl(f.valorEnvelopeCents)}</strong></li>)}
        </ul>
      )}
    </Card>
  );
}

/** Sangria: tira dinheiro da gaveta a qualquer hora, quantas vezes precisar. Não fecha o caixa. */
export function Sangria({ caixaId, onFeita }: { caixaId: string; onFeita: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const gaveta = gavetaDoCaixa(state, caixaId);
  const [valor, setValor] = useState("");
  const confirmar = () => {
    const res = run((s) => fazerSangria(s, { contaId: caixaId, valorCents: parseBrl(valor), hoje: HOJE, usuarioId: u.id }));
    onFeita(res.ok ? "Sangria feita. O envelope já está no cofre, esperando a conferência do gestor. Pode continuar vendendo." : res.erro, res.ok);
    if (res.ok) setValor("");
  };
  return (
    <Card title="Fazer sangria">
      {gaveta <= 0 ? <p className="text-sm text-slate-500">Não há dinheiro na gaveta para retirar.</p> : (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Na gaveta agora: <strong className="text-slate-900">{brl(gaveta)}</strong>. Quanto você vai retirar?</p>
          <div className="flex flex-wrap items-center gap-2">
            <Dinheiro className={`${inputCls} !w-36`} aria-label="Valor da sangria" value={valor} onChange={(e) => setValor(e.target.value)} />
            <button type="button" className={btn2Cls} onClick={() => setValor(toInput(gaveta))}>Tudo ({brl(gaveta)})</button>
          </div>
          <p className="text-xs text-slate-500">O dinheiro vai em um envelope direto para o cofre, e o gestor confere depois. O caixa continua aberto: se vender mais, é só fazer outra sangria.</p>
          <button type="button" className={btnCls} disabled={parseBrl(valor) <= 0 || parseBrl(valor) > gaveta} onClick={confirmar}><Icone nome="lock" className="h-4 w-4 shrink-0" /> Confirmar sangria</button>
        </div>
      )}
    </Card>
  );
}

/** Recado do dia: a funcionária deixa para quem vai conferir o envelope (ex.: "Pix do aluno X caiu na sexta"). */
export function NotaDoDia({ caixaId, onMsg }: { caixaId: string; onMsg: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const atual = notaDoDia(state, caixaId, HOJE)?.texto ?? "";
  const [texto, setTexto] = useState(atual);
  return (
    <Card title="Recado para quem vai conferir o envelope">
      <div className="space-y-2">
        <textarea className={`${inputCls} min-h-20`} maxLength={300} aria-label="Recado do dia" placeholder="Ex.: o Pix da Maria caiu na sexta, mas só dei baixa hoje" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button type="button" className={btn2Cls} disabled={texto.trim() === atual.trim()} onClick={() => { const r = run((s) => salvarNotaDoDia(s, { contaId: caixaId, data: HOJE, texto, hoje: HOJE, usuarioId: u.id })); onMsg(r.ok ? "Recado salvo." : r.erro, r.ok); }}>Salvar recado</button>
      </div>
    </Card>
  );
}
