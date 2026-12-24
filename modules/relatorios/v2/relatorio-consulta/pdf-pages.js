let library;
const pdfBase = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.4.299/build/';

async function verifiedModule(file, integrity) {
  if (!('integrity' in Request.prototype)) throw new Error('O navegador não verifica a integridade do leitor PDF.');
  const response = await fetch(pdfBase + file, { integrity, credentials: 'omit' });
  if (!response.ok) throw new Error('Não foi possível carregar o leitor PDF.');
  return new Blob([await response.arrayBuffer()], { type: 'text/javascript' });
}

async function loadPdfLibrary() {
  const [main, worker] = await Promise.all([
    verifiedModule('pdf.mjs', 'sha384-n0EGU7JQbmHa030diRrGtwVAVwW1LrTrL/zlvPRKbpOB22CU6XNlyMfdCnAvb57R'),
    verifiedModule('pdf.worker.mjs', 'sha384-ytwpB+gRk9DztxbTtL5f3JCuZw9Q04HOadVLu1jLt1i5sweNfkxHak4DQ8iGDBRz'),
  ]);
  const mainUrl = URL.createObjectURL(main);
  try {
    const pdfjs = await import(mainUrl);
    pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(worker);
    return pdfjs;
  } finally {
    URL.revokeObjectURL(mainUrl);
  }
}

function getPdfLibrary() {
  library ||= loadPdfLibrary().catch(error => {
    library = null;
    throw error;
  });
  return library;
}

export function createPdfPages(host) {
  let revision = 0;
  let loading;
  let document;
  function clear() {
    revision++;
    if (loading) loading.destroy().catch(() => {});
    loading = null;
    document = null;
    host.replaceChildren();
    host.hidden = true;
  }
  return {
    clear,
    async show(blob) {
      clear();
      const expected = revision;
      const pdfjs = await getPdfLibrary();
      if (expected !== revision) return null;
      loading = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false });
      document = await loading.promise;
      if (expected !== revision) return null;
      host.hidden = false;
      const count = document.numPages;
      const total = window.document.createElement('div');
      total.className = 'gcv2-rc-pdf-count';
      total.setAttribute('role', 'status');
      total.textContent = `PDF real · ${count} ${count === 1 ? 'página' : 'páginas'}`;
      host.append(total);
      for (let number = 1; number <= count; number++) {
        if (expected !== revision) return null;
        const page = await document.getPage(number);
        if (expected !== revision) return null;
        const figure = window.document.createElement('figure');
        figure.className = 'gcv2-rc-pdf-page';
        const label = window.document.createElement('figcaption');
        label.textContent = `Página ${number} de ${count}`;
        const canvas = window.document.createElement('canvas');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', label.textContent);
        figure.append(label, canvas);
        host.append(figure);
        const natural = page.getViewport({ scale: 1 });
        const width = Math.max(250, Math.min(900, host.clientWidth - 24));
        const viewport = page.getViewport({ scale: width / natural.width });
        const pixels = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * pixels);
        canvas.height = Math.floor(viewport.height * pixels);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport,
          transform: pixels === 1 ? null : [pixels, 0, 0, pixels, 0, 0] }).promise;
        page.cleanup();
      }
      return count;
    },
  };
}

// Contar sem desenhar páginas intermédias ao preparar pedidos de várias modalidades.
export async function countPdfPages(blob) {
  const pdfjs = await getPdfLibrary();
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false });
  try { return (await task.promise).numPages; }
  finally { await task.destroy().catch(() => {}); }
}
