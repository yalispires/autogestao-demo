// Foto do aluno: recorta no formato 3x4 e reduz para caber no armazenamento do navegador (~20 a 40 KB).
export const FOTO_LARGURA = 240;
export const FOTO_ALTURA = 320;

export async function prepararFoto(arquivo: File): Promise<string> {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem (JPG ou PNG).");
  if (arquivo.size > 15 * 1024 * 1024) throw new Error("Imagem muito grande (máximo 15 MB).");
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error("Não consegui abrir essa imagem."));
      i.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = FOTO_LARGURA; canvas.height = FOTO_ALTURA;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não consegui processar a imagem neste navegador.");
    // recorte central na proporção 3:4 (cobre o quadro)
    const alvo = FOTO_LARGURA / FOTO_ALTURA;
    let sw = img.width, sh = img.height, sx = 0, sy = 0;
    if (sw / sh > alvo) { sw = sh * alvo; sx = (img.width - sw) / 2; } else { sh = sw / alvo; sy = (img.height - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, FOTO_LARGURA, FOTO_ALTURA);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
