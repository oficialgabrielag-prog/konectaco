/**
 * Utilitário seguro para descarregamento de ficheiros (PDFs de livros, APKs, etc.)
 * sem expor nem mostrar a URL interna de armazenamento (Supabase) na interface.
 */

export async function downloadFileSecurely(
  url: string,
  preferredFilename: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  if (!url) {
    throw new Error('URL de descarregamento não fornecido.');
  }

  // Limpar e sanitizar nome do ficheiro
  const cleanName = preferredFilename
    .trim()
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ');

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': '*/*'
      }
    });

    if (!response.ok) {
      throw new Error(`Falha no descarregamento (${response.status})`);
    }

    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = blobUrl;
    link.download = cleanName;
    document.body.appendChild(link);
    link.click();

    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    }, 3000);
  } catch (err) {
    // Se CORS impedir o fetch blob direto, descarregar via link oculto efémero
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = url;
    link.download = cleanName;
    link.rel = 'noopener noreferrer';
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
    }, 1500);
  }
}

/**
 * Abre documento em nova janela/aba utilizando Blob URL temporário
 * para evitar exibir o endpoint do Supabase na barra de navegação.
 */
export async function openDocumentInNewTabSafely(url: string, title?: string): Promise<void> {
  if (!url) return;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Não foi possível carregar documento');
    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const win = window.open(blobUrl, '_blank');
    if (win && title) {
      win.document.title = title;
    }
    setTimeout(() => {
      window.URL.revokeObjectURL(blobUrl);
    }, 60000);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
