function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars = 84): string[] {
  const output: string[] = [];
  const paragraphs = sanitizePdfText(text).split(/\r?\n/);

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      output.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word.slice(0, maxChars);
      } else if (current.length + 1 + word.length <= maxChars) {
        current = `${current} ${word}`;
      } else {
        output.push(current);
        current = word.slice(0, maxChars);
      }
    }
    if (current) {
      output.push(current);
    }
  }

  return output;
}

export function buildStudyPdfBytes(title: string, subtitle: string, markdownContent: string): Uint8Array {
  const cleanBody = markdownContent
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, ''))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');

  const lines = [
    ...wrapLines(title, 70),
    ...wrapLines(subtitle, 84),
    '--------------------------------------------------------------------------------',
    '',
    ...wrapLines(cleanBody, 84),
  ];

  const linesPerPage = 46;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) {
    pages.push(['Vortex Study Hub']);
  }

  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageObjNums: number[] = [];
  const pageContentsNums: number[] = [];
  let nextObjNum = 4;

  for (let p = 0; p < pages.length; p++) {
    pageObjNums.push(nextObjNum++);
    pageContentsNums.push(nextObjNum++);
  }

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  );

  for (let p = 0; p < pages.length; p++) {
    const pageNum = pageObjNums[p];
    const contentNum = pageContentsNums[p];
    const pageLines = pages[p];

    const streamOps: string[] = ['BT', '/F1 10.5 Tf', '50 755 Td', '14 TL'];
    pageLines.forEach((line, idx) => {
      const escaped = escapePdfLiteral(line);
      if (idx === 0) {
        streamOps.push(`(${escaped}) Tj`);
      } else {
        streamOps.push(`T* (${escaped}) Tj`);
      }
    });
    streamOps.push('ET');
    const contentStream = streamOps.join('\n');

    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export function buildStudyPdfBlob(title: string, subtitle: string, markdownContent: string): Blob {
  const bytes = buildStudyPdfBytes(title, subtitle, markdownContent);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}
