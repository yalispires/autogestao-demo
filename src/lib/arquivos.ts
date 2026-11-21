// Armazenamento de arquivos enviados (documentos do aluno).
// HOJE: guardados neste navegador (IndexedDB), fora do backup de dados. FUTURO: trocar por um drive na nuvem
// implementando a mesma interface (ArmazenamentoArquivos) — o resto do sistema não muda.

export interface ArmazenamentoArquivos {
  salvar(id: string, arquivo: Blob): Promise<void>;
  ler(id: string): Promise<Blob | null>;
  apagar(id: string): Promise<void>;
}

const BANCO = "autogestao-arquivos", LOJA = "arquivos";

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    if (typeof indexedDB === "undefined") { falha(new Error("Este navegador não permite guardar arquivos.")); return; }
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error ?? new Error("Não consegui abrir o armazenamento de arquivos."));
  });
}
function transacao<T>(modo: IDBTransactionMode, fn: (loja: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return abrir().then((db) => new Promise<T>((ok, falha) => {
    const req = fn(db.transaction(LOJA, modo).objectStore(LOJA));
    req.onsuccess = () => { ok(req.result); db.close(); };
    req.onerror = () => { falha(req.error ?? new Error("Falha ao acessar o arquivo.")); db.close(); };
  }));
}

export const armazenamentoLocal: ArmazenamentoArquivos = {
  salvar: async (id, arquivo) => { await transacao("readwrite", (l) => l.put(arquivo, id)); },
  ler: async (id) => ((await transacao<Blob | undefined>("readonly", (l) => l.get(id) as IDBRequest<Blob | undefined>)) ?? null),
  apagar: async (id) => { await transacao("readwrite", (l) => l.delete(id)); },
};

/** Onde os arquivos ficam. Trocar aqui quando houver integração com drive na nuvem. */
export const arquivos: ArmazenamentoArquivos = armazenamentoLocal;

export const LIMITE_MB = 10;
export const EXTENSOES = ["pdf", "jpg", "jpeg", "png", "webp", "doc", "docx", "xls", "xlsx", "txt"];
export const extensao = (nome: string) => nome.split(".").pop()?.toLowerCase() ?? "";
export const tamanhoLegivel = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
