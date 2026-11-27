"use client";
import { CATEGORIAS_AULA, definirStandby, emStandby, nomeCategoriaVeiculo } from "@/domain/modalidades";
import { Fragment, useState } from "react";
import { Abas, Badge, Card, PageHeader } from "@/components/ui";
import { IdentidadeVisual } from "@/components/identidade/IdentidadeVisual";
import { unidadesLista } from "@/domain/cadastro";
import { CARGOS_AJUSTAVEIS, NOME_CARGO, PERMISSOES, ajusteDaPessoa, definirPermissaoCargo, definirPermissaoPessoa, definirUnidadesPessoa, permissaoDoCargo, temPermissao, unidadesPermitidas, type PermissaoId } from "@/domain/permissoes";
import { HOJE } from "@/domain/relogio";
import { Aviso, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";

const GRUPOS = ["Consultar", "Dinheiro", "Agenda", "Empresa"] as const;

export function ConfiguracoesView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [aba, setAba] = useState<"permissoes" | "empresa">("permissoes");
  const pessoas = state.funcionarios.filter((f) => f.ativo && CARGOS_AJUSTAVEIS.includes(f.cargo));
  const [pessoaId, setPessoaId] = useState(pessoas[0]?.id ?? "");
  const pessoa = pessoas.find((f) => f.id === pessoaId) ?? pessoas[0];
  const unidades = unidadesLista(state);
  const out = (r: { ok: boolean }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as unknown as { erro: string }).erro, ok: false });

  if (u.perfil !== "gestor") {
    if (temPermissao(state, u.id, "identidade_visual")) return <div className="space-y-4"><PageHeader titulo="Configurações" subtitulo="Dados e identidade visual da empresa." /><IdentidadeVisual /></div>;
    return <Card><p className="text-sm text-slate-700">Só o gestor altera permissões.</p></Card>;
  }
  const lista = unidadesPermitidas(state, pessoa?.id ?? "") ?? [];

  return (
    <div className="space-y-4">
      <PageHeader titulo="Configurações e permissões" subtitulo="Dados da empresa e o que cada cargo e cada pessoa pode ver e fazer. O gestor sempre pode tudo." />
      <Abas label="Configurações" value={aba} onChange={setAba} options={[{ id: "permissoes", label: "Permissões", icone: "lock" }, { id: "empresa", label: "Empresa", icone: "landmark" }]} />
      {aba === "empresa" && <IdentidadeVisual />}
      {aba === "permissoes" && <>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      <Card title="Categorias que a empresa trabalha">
        <p className="mb-2 text-xs text-slate-600">Categoria em standby não aparece nas vendas, nas propostas nem na tabela de preços. O que já foi vendido continua valendo.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {CATEGORIAS_AULA.map((c) => <label key={c} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-orange-600" aria-label={`Trabalha com ${nomeCategoriaVeiculo(c)} (${c})`} checked={!emStandby(state, c)} onChange={(e) => run((s) => definirStandby(s, { categoria: c, standby: !e.target.checked, usuarioId: u.id, hoje: HOJE }))} />{nomeCategoriaVeiculo(c)}{c === "SIMULADOR" ? "" : ` (${c})`}{emStandby(state, c) && <span className="text-xs text-slate-500">em standby</span>}</label>)}
        </div>
      </Card>
      <Card title="O que cada cargo pode">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-[11px] text-slate-500">
              <tr><th className="py-2">Permissão</th><th className="w-24 text-center">Gestor</th>{CARGOS_AJUSTAVEIS.map((c) => <th key={c} className="w-24 text-center">{NOME_CARGO[c]}</th>)}</tr>
            </thead>
            <tbody>
              {GRUPOS.map((g) => (
                <Fragment key={g}>
                  <tr><td colSpan={2 + CARGOS_AJUSTAVEIS.length} className="bg-slate-50 px-2 py-1.5 text-[11px] font-bold text-slate-500">{g}</td></tr>
                  {PERMISSOES.filter((p) => p.grupo === g).map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-3"><span className="block font-medium text-slate-900">{p.nome}</span><span className="block text-xs text-slate-500">{p.descricao}</span></td>
                      <td className="text-center"><input type="checkbox" checked disabled aria-label={`Gestor: ${p.nome}`} className="h-4 w-4 accent-orange-600" /></td>
                      {CARGOS_AJUSTAVEIS.map((c) => (
                        <td key={c} className="text-center">
                          <input type="checkbox" className="h-4 w-4 accent-orange-600" aria-label={`${NOME_CARGO[c]}: ${p.nome}`} checked={permissaoDoCargo(state, c, p.id)}
                            onChange={(e) => out(run((s) => definirPermissaoCargo(s, { cargo: c, permissao: p.id, valor: e.target.checked, usuarioId: u.id, hoje: HOJE })), `${p.nome}: ${e.target.checked ? "liberada" : "retirada"} para ${NOME_CARGO[c].toLowerCase()}s.`)} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">“Aulas em datas passadas” para o atendente também segue a chave de Regras de agenda (“Atendente pode lançar e alterar aulas retroativas”): ligar uma ou outra libera.</p>
      </Card>

      <Card title="Ajustes por pessoa">
        {pessoas.length === 0 ? <p className="text-sm text-slate-500">Nenhum gerente ou atendente ativo.</p> : (
          <div className="space-y-4">
            <label className="block max-w-sm"><span className="mb-1 block text-xs font-medium text-slate-600">Pessoa</span>
              <select className={inputCls} value={pessoa?.id} onChange={(e) => setPessoaId(e.target.value)}>
                {pessoas.map((f) => <option key={f.id} value={f.id}>{f.nome} — {NOME_CARGO[f.cargo]} ({f.unidade.replace("Unidade ", "")})</option>)}
              </select>
            </label>
            {pessoa && <>
              <ul className="divide-y divide-slate-100">
                {PERMISSOES.map((p) => {
                  const aj = ajusteDaPessoa(state, pessoa.id, p.id);
                  const cargoTem = permissaoDoCargo(state, pessoa.cargo, p.id);
                  const efetiva = temPermissao(state, pessoa.id, p.id);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <span className="min-w-0"><span className="font-medium text-slate-900">{p.nome}</span> <Badge tom={efetiva ? "ok" : "baixa"}>{efetiva ? "pode" : "não pode"}</Badge></span>
                      <select className={`${inputCls} !w-56 !py-1.5`} aria-label={`${p.nome} para ${pessoa.nome}`} value={aj}
                        onChange={(e) => { const v = e.target.value === "permitir" ? true : e.target.value === "negar" ? false : null; out(run((s) => definirPermissaoPessoa(s, { funcionarioId: pessoa.id, permissao: p.id as PermissaoId, valor: v, usuarioId: u.id, hoje: HOJE })), `${p.nome} de ${pessoa.nome}: ${v === null ? "segue o cargo" : v ? "permitida" : "negada"}.`); }}>
                        <option value="herdar">Segue o cargo ({cargoTem ? "pode" : "não pode"})</option>
                        <option value="permitir">Permitir</option>
                        <option value="negar">Negar</option>
                      </select>
                    </li>
                  );
                })}
              </ul>
              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-800">Unidades que {pessoa.nome.split(" ")[0]} pode consultar</p>
                <div className="flex flex-wrap gap-3">
                  {unidades.map((x) => (
                    <label key={x.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" className="h-4 w-4 accent-orange-600" checked={lista.includes(x.id)}
                        onChange={(e) => { const novas = e.target.checked ? [...lista, x.id] : lista.filter((y) => y !== x.id); out(run((s) => definirUnidadesPessoa(s, { funcionarioId: pessoa.id, unidades: novas, unidadesValidas: unidades.map((y) => y.id), usuarioId: u.id, hoje: HOJE })), novas.length ? `Unidades de ${pessoa.nome}: ${novas.map((n) => n.replace("Unidade ", "")).join(", ")}.` : `${pessoa.nome} volta a consultar todas as unidades.`); }} />
                      {x.label}
                    </label>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">Nenhuma marcada = todas as unidades. A restrição vale no Painel do gestor, nos Relatórios, no Fluxo de caixa e no Financeiro. As demais telas ainda mostram todas as unidades: o isolamento completo por unidade e por empresa só existe com o servidor (Fase 7).</p>
              </div>
            </>}
          </div>
        )}
      </Card>
      </>}
    </div>
  );
}
