let browserPdfjsPromise;

export function loadBrowserPdfjs() {
  if (!browserPdfjsPromise) {
    browserPdfjsPromise = import(/* webpackIgnore: true */ "/pdfjs/build/pdf.mjs")
      .then((pdfjs) => {
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/build/pdf.worker.mjs";
        return pdfjs;
      })
      .catch((error) => {
        browserPdfjsPromise = null;
        throw error;
      });
  }
  return browserPdfjsPromise;
}
