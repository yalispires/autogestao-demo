"use client";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips, Mais, Simulado, PageHeader } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { POLITICA_LIBERACAO, TOLERANCIA_ATRASO_DIAS, abertoRecebivel, carteira, consumirCredito, estornarCredito, podeAgendar, simularLiberacao } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { ServicoCredito } from "@/domain/types";
import { rotuloCategoria } from "@/lib/categorias";
import { brl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "./shared";

const NOME: Record<ServicoCredito, string> = { aula_pratica: "Aulas práticas", exame_teorico: "Exame teórico (marcação)", exame_pratico: "Exame prático (marcação)" };
const regra = (s: ServicoCredito) => { const p = POLITICA_LIBERACAO[s]; return p.modo === "proporcional" ? "libera conforme o % pago" : p.pct >= 1 ? "só com quitação integral" : `libera a partir de ${Math.round(p.pct * 100)}% pago`; };

export function CreditosView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const comCredito = [...new Set(state.fin.creditos.map((c) => c.alunoId))];
  const [alunoId, setAlunoId] = useState("");
  const busca = useBusca(state.alunos.filter((a) => comCredito.includes(a.id)), (a) => [a.nome, a.cpf, a.codigo]);
  const aluno = state.alunos.find((a) => a.id === alunoId);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [adic, setAdic] = useState<"parcela" | "metade" | "tudo" | null>(null);
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const linhas = carteira(state, alunoId);
  const pode = podeAgendar(state, alunoId, HOJE);
  const vendas = [...new Set(linhas.map((l) => l.vendaId))];
  const abertoVenda = (v: string) => state.fin.recebiveis.filter((r) => r.vendaId === v).reduce((a, r) => a + abertoRecebivel(r), 0);
  const proxParcela = (v: string) => state.fin.recebiveis.filter((r) => r.vendaId === v && abertoRecebivel(r) > 0).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];

  return (
    <div className="space-y-4">
      <PageHeader titulo="Créditos do aluno" />
      <Simulado>Regras de liberação ilustrativas (política pendente): aulas proporcionais ao % pago; exame teórico a partir de 30%; exame prático só com quitação. Atraso acima de {TOLERANCIA_ATRASO_DIAS} dias bloqueia NOVOS agendamentos, sem cancelar aulas já marcadas.</Simulado>
      {!aluno ? (
        <div className="space-y-2">
          <CampoBusca b={busca} placeholder="Nome, CPF ou ID do aluno" />
          {busca.modo !== "curto" && (
            <Card>
              {busca.achados === 0 && <p className="text-sm text-slate-500">Nenhum aluno com créditos nesta pesquisa.</p>}
              <ul className="divide-y divide-slate-100 text-sm">
                {busca.visiveis.map((a) => (
                  <li key={a.id}><button className="w-full py-2 text-left hover:bg-slate-50" onClick={() => { setAlunoId(a.id); setAdic(null); setMsg({ t: "", ok: false }); }}><strong>{a.nome}</strong> <span className="font-mono text-xs text-slate-500">{a.codigo}</span></button></li>
                ))}
              </ul>
              <MaisResultados b={busca} />
            </Card>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2">
          <p className="text-sm"><strong>{aluno.nome}</strong> <span className="font-mono text-xs text-slate-500"><Icone nome="lock" className="h-4 w-4 shrink-0" /> {aluno.codigo}</span></p>
          <button className="text-xs font-medium text-orange-700 underline" onClick={() => { setAlunoId(""); setAdic(null); }}>Trocar aluno</button>
        </div>
      )}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {aluno && <div className={`rounded-lg px-3 py-2 text-sm ${pode.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{pode.ok ? "✓ Pode agendar e usar créditos liberados." : `⛔ ${pode.motivo}`}</div>}

      {aluno && linhas.length === 0 && <p className="text-sm text-slate-500">Este aluno não tem créditos contratados.</p>}
      {linhas.map((l) => (
        <Card key={`${l.vendaId}-${l.servico}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-semibold">{NOME[l.servico]}{l.categoria ? ` — ${rotuloCategoria(l.categoria)}` : ""}</p><p className="text-xs text-slate-500">Venda {l.vendaId} · {regra(l.servico)}</p></div>
            <div className="text-right"><p className="text-2xl font-bold">{l.disponivel}</p><p className="text-xs text-slate-500">disponível</p></div>
          </div>
          <div className="mt-3 flex h-3 overflow-hidden rounded bg-slate-100" aria-label={`Contratado ${l.contratado}: usado ${l.utilizado}, disponível ${l.disponivel}, bloqueado ${l.bloqueado}`}>
            <div className="bg-slate-400" style={{ width: `${(l.utilizado / l.contratado) * 100}%` }} />
            <div className="bg-emerald-500" style={{ width: `${(l.disponivel / l.contratado) * 100}%` }} />
            <div className="bg-amber-300" style={{ width: `${(l.bloqueado / l.contratado) * 100}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            <span className="text-slate-600">■ usado {l.utilizado}</span> · <span className="text-emerald-700">■ disponível {l.disponivel}</span> · <span className="text-amber-600">■ bloqueado {l.bloqueado}</span> · contratado {l.contratado}{l.estornado ? ` · estornado ${l.estornado}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {l.servico === "aula_pratica"
              ? <button className={btnCls} disabled={l.disponivel < 1} onClick={() => out(run((s) => consumirCredito(s, { alunoId, servico: l.servico, categoria: l.categoria, qtd: 1, hoje: HOJE })), "1 aula consumida.")}>Usar 1 aula</button>
              : <button className={btnCls} disabled={l.disponivel < 1} onClick={() => out(run((s) => consumirCredito(s, { alunoId, servico: l.servico, qtd: 1, hoje: HOJE, marcacaoOficial: true })), "Marcação oficial registrada: crédito consumido.")}>Registrar marcação oficial</button>}
            {u.gerencia && l.utilizado > 0 && <button className={btn2Cls} onClick={() => out(run((s) => estornarCredito(s, { alunoId, vendaId: l.vendaId, servico: l.servico, categoria: l.categoria, qtd: 1, justificativa: "Estorno solicitado pela gestão", aprovadorId: u.id })), "1 crédito estornado.")}>Estornar 1</button>}
          </div>
          {l.servico !== "aula_pratica" && <p className="mt-1 text-xs text-slate-500">A pré-lista não consome crédito: só a marcação oficial registrada.</p>}
        </Card>
      ))}

      {vendas.length > 0 && (
        <Card title="E se o aluno pagar mais? (simulação)">
          <Chips small label="Cenário" value={adic} onChange={setAdic} options={[{ id: "parcela", label: "Próxima parcela" }, { id: "metade", label: "Metade do que falta" }, { id: "tudo", label: "Quitar tudo" }]} />
          {adic && vendas.map((v) => {
            const falta = abertoVenda(v);
            const valor = adic === "tudo" ? falta : adic === "metade" ? Math.floor(falta / 2) : proxParcela(v)?.valorCents ?? 0;
            return (
              <div key={v} className="mt-3 text-sm">
                <p className="font-medium">Venda {v}: pagando {brl(valor)} (falta {brl(falta)})</p>
                <ul className="mt-1 space-y-1">
                  {simularLiberacao(state, v, valor).map((x) => (
                    <li key={x.servico} className="flex items-center justify-between"><span>{NOME[x.servico]}</span><span>{x.agora} → <strong className={x.depois > x.agora ? "text-emerald-700" : ""}>{x.depois}</strong> de {x.contratado} {x.depois > x.agora && <Badge tom="ok">libera mais</Badge>}</span></li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Card>
      )}
      <Mais resumo="Como funciona"><p className="text-xs">Créditos nascem do pacote vendido (valores ilustrativos). O que é liberado depende do que foi pago e confirmado: Pix pendente não libera nada. Exceções e liberações manuais exigirão alçada e auditoria (Fase 6).</p></Mais>
    </div>
  );
}
