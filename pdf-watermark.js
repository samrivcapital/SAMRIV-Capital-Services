/* SAMRIV watermark for every PDF the website makes (Fund X-Ray, goal planner, risk profile).
 * Call window.samrivWatermark(doc) on a finished jsPDF document, just before it is saved or shared.
 * A small, very light diagonal "SAMRIV" in the middle of each page: visible as a mark, never in the way of the text. */
(function () {
  window.samrivWatermark = function (doc) {
    try {
      var n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
      var light = doc.GState ? new doc.GState({ opacity: 0.045 }) : null, normal = doc.GState ? new doc.GState({ opacity: 1 }) : null;
      for (var i = 1; i <= n; i++) {
        doc.setPage(i);
        if (light) doc.setGState(light);
        doc.setTextColor(30, 94, 78);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(46);
        doc.setCharSpace && doc.setCharSpace(2);
        doc.text('SAMRIV', W / 2, H / 2, { align: 'center', baseline: 'middle', angle: 30 });
        doc.setCharSpace && doc.setCharSpace(0);
        if (normal) doc.setGState(normal);
      }
      doc.setTextColor(0, 0, 0);
    } catch (e) { /* a watermark problem must never stop the download */ }
    return doc;
  };
})();
