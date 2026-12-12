/* SAMRIV watermark for every PDF the website makes (Fund X-Ray, goal planner, risk profile).
 * Call window.samrivWatermark(doc) on a finished jsPDF document, just before it is saved or shared.
 * Draws a faint diagonal "SAMRIV" across the middle of each page, with the website and ARN under it. */
(function () {
  window.samrivWatermark = function (doc) {
    try {
      var n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
      var k = doc.internal.scaleFactor ? 72 / 25.4 / doc.internal.scaleFactor : 1;   // 1 mm in the document's unit
      var light = doc.GState ? new doc.GState({ opacity: 0.07 }) : null, normal = doc.GState ? new doc.GState({ opacity: 1 }) : null;
      for (var i = 1; i <= n; i++) {
        doc.setPage(i);
        if (light) doc.setGState(light);
        doc.setTextColor(30, 94, 78);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(96);
        doc.text('SAMRIV', W / 2, H / 2, { align: 'center', baseline: 'middle', angle: 35 });
        doc.setFont('helvetica', 'normal'); doc.setFontSize(16);
        doc.text('samriv.in  ·  AMFI ARN-327357', W / 2 + 10 * k, H / 2 + 22 * k, { align: 'center', baseline: 'middle', angle: 35 });
        if (normal) doc.setGState(normal);
      }
      doc.setTextColor(0, 0, 0);
    } catch (e) { /* a watermark problem must never stop the download */ }
    return doc;
  };
})();
