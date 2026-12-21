// Briefing einer oeffentlichen Seite (Bewerbung, Creator-Anfrage) als einfaches PDF.

export async function downloadBriefingPdf(briefing) {
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
  await new Promise((resolve, reject) => {
    if (window.jspdf?.jsPDF) return resolve();
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('PDF-Bibliothek nicht geladen'));
    document.head.appendChild(script);
  });
  const doc = new window.jspdf.jsPDF();
  let y = 20;
  doc.setFontSize(16);
  doc.text(briefing?.title || 'Briefing', 14, y);
  y += 12;
  doc.setFontSize(11);
  for (const section of briefing?.sections || []) {
    const lines = doc.splitTextToSize(`${section.label}: ${section.text}`, 180);
    if (y > 270) { doc.addPage(); y = 20; }
    doc.text(lines, 14, y);
    y += lines.length * 6 + 4;
  }
  doc.save('briefing.pdf');
}
