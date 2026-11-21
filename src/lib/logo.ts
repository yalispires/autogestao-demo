// Logo da empresa: reduz para no máximo 360×140 (mantendo a proporção) para caber no armazenamento do navegador.
export async function prepararLogo(arquivo: File): Promise<string> {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem (PNG, JPG ou WebP).");
  if (arquivo.size > 15 * 1024 * 1024) throw new Error("Imagem muito grande (máximo 15 MB).");
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error("Não consegui abrir essa imagem.")); i.src = url; });
    const k = Math.min(1, 360 / img.width, 140 / img.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * k)); canvas.height = Math.max(1, Math.round(img.height * k));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não consegui processar a imagem neste navegador.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}
