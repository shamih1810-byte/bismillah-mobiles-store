export async function picture(file) {
  if (file.size > 10 * 1024 * 1024) throw Error('Choose a file smaller than 10 MB.');
  const canvas = document.createElement('canvas');
  // Enable alpha channel so transparency is preserved
  const ctx = canvas.getContext('2d', { alpha: true });

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    const pdfjs = await import('/vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, useSystemFonts: true }).promise;
    try {
      const page = await pdf.getPage(1);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1280 / Math.max(size.width, size.height) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: ctx, viewport, background: 'white' }).promise;
    } finally {
      await pdf.destroy();
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw Error('Could not prepare this picture.');
    return blob;
  } else {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));

    // Clear canvas to keep transparent background intact (no white canvas fill)
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();

    // Preserve transparency: export as PNG with full alpha channel
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw Error('Could not prepare this picture.');
    return blob;
  }
}
