// Builds the one page resume PDF with jsPDF (lib/jspdf.umd.min.js).
// Plain single column text in Helvetica, so company resume filters can read it.

const PAGE_MARGIN = 43.2; // points, 0.6 inch
const FONT_SIZES = [10.5, 10, 9.5]; // tried in order until it fits
const LINE_SPACINGS = [1.2, 1.25, 1.3, 1.35, 1.4, 1.45]; // opened up if the page looks empty
const TARGET_FILL = 0.95;
const MOST_EMPTY = 0.92; // below this, projects are expanded if they can be

// The built-in PDF fonts only have basic characters, so swap the common fancy ones.
function pdfSafe(value) {
  return String(value)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/(\d)\s*[\u2013\u2014]\s*(?=\d|Present)/g, '$1 to ') // date ranges
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, 'to')
    .replace(/\u20B9\s*/g, 'Rs ')
    .replace(/\s+/g, ' ')
    .trim();
}

// The bullets a project shows now: your edited ones, or those of its level.
const bulletsOf = (project) => project.edited || project.levels[project.level];

// Draws the resume at one font size. Returns the document and whether it stayed on the page.
function layoutResume(r, size, spacing) {
  const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth() - PAGE_MARGIN * 2;
  const bottom = doc.internal.pageSize.getHeight() - PAGE_MARGIN;
  let y = PAGE_MARGIN;

  const write = (value, { bold = false, fontSize = size, indent = 0, bullet = false } = {}) => {
    const text = pdfSafe(value);
    if (!text) return;
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(fontSize);
    doc.splitTextToSize(text, width - indent).forEach((line, i) => {
      y += fontSize * spacing;
      if (bullet && i === 0) doc.text('\u2022', PAGE_MARGIN + 2, y);
      doc.text(line, PAGE_MARGIN + indent, y);
    });
  };

  const heading = (title) => {
    y += size * 0.6;
    write(title, { bold: true, fontSize: size + 0.5 });
    y += 4;
    doc.setDrawColor(0).setLineWidth(0.5).line(PAGE_MARGIN, y, PAGE_MARGIN + width, y);
    y += 1;
  };

  // A project name in bold, then optional text and the link, on one line. False if they do not fit.
  const projectLine = (name, text, link) => {
    const title = pdfSafe(text ? `${name}:` : name);
    const rest = pdfSafe([text, link].filter(Boolean).join('  '));
    doc.setFont('helvetica', 'bold').setFontSize(size);
    const titleWidth = doc.getTextWidth(title) + size * 0.5; // a clear gap before the text
    doc.setFont('helvetica', 'normal');
    if (titleWidth + doc.getTextWidth(rest) > width) return false;
    y += size * spacing;
    doc.setFont('helvetica', 'bold').text(title, PAGE_MARGIN, y);
    if (rest) doc.setFont('helvetica', 'normal').text(rest, PAGE_MARGIN + titleWidth, y);
    return true;
  };

  write(r.header.name, { bold: true, fontSize: size + 6 });
  write(r.header.headline);
  write(r.header.location);
  write(r.header.contact);

  heading('Summary');
  write(r.summary.join(' '));

  heading('Experience');
  let group = null; // the first role under the current employer
  r.experience.forEach((job, i) => {
    if (i) y += size * 0.35;
    const title = [job.role, job.company].filter((part) => part.trim()).join(', ');
    if (job.employer) {
      if (job.employer !== group?.employer) {
        group = job;
        write(`${job.employer}, ${job.dates}`, { bold: true, fontSize: size + 0.5 });
      }
      write(title, { bold: true, indent: 6 });
      if (job.dates !== group.dates) write(job.dates, { indent: 6 });
    } else {
      group = null;
      write(title, { bold: true });
      write(job.dates);
    }
    job.bullets.filter((b) => b.trim()).forEach((b) => write(b, { indent: 12, bullet: true }));
  });

  heading('Skills');
  r.skills.filter((line) => line.items.trim()).forEach((line) => write(`${line.label}: ${line.items}`));

  const projects = r.projects.filter((p) => !p.removed && (p.name.trim() || bulletsOf(p).some((b) => b.trim())));
  if (projects.length) {
    heading('Projects');
    projects.forEach((p) => {
      const name = p.name.trim();
      const link = p.link.trim();
      const bullets = bulletsOf(p).filter((b) => b.trim());
      // Level 1 is one line: name, the fact, the link.
      if (p.level === 1 && !p.edited && bullets.length === 1 && projectLine(name, bullets[0], link)) return;
      if (!projectLine(name, '', link)) {
        write(name, { bold: true });
        write(link);
      }
      bullets.forEach((b) => write(b, { indent: 12, bullet: true }));
    });
  }

  heading('Education');
  write(r.education);

  return { doc, fits: y <= bottom, fill: (y - PAGE_MARGIN) / (bottom - PAGE_MARGIN) };
}

// Experience and Skills are fixed. Projects get the room that is left, most relevant first.
// Returns the font size that fits, or undefined.
function fitProjects(r) {
  const fitting = () => FONT_SIZES.find((size) => layoutResume(r, size, LINE_SPACINGS[0]).fits);
  const movable = r.projects.filter((p) => !p.fixed && !p.removed && !p.edited).sort((a, b) => a.rank - b.rank);
  for (const p of movable) p.level = [3, 3, 2, 1][p.rank] ?? 1;
  let size = fitting();

  // Too long even at the smallest font: lower levels, the least relevant project first.
  const [first, second, third, ...rest] = movable;
  for (const project of [...rest.reverse(), third, second, first, second, first]) {
    if (size) break;
    if (project && project.level > 1) {
      project.level--;
      size = fitting();
    }
  }

  // Room left over: expand, the most relevant project first.
  for (const project of movable) {
    while (size && project.level < 3 && layoutResume(r, size, LINE_SPACINGS[0]).fill < MOST_EMPTY) {
      project.level++;
      const next = fitting();
      if (!next) {
        project.level--;
        break;
      }
      size = next;
    }
  }
  return size;
}

// "Your_Name_CompanyName.pdf"
function pdfName(name, company) {
  const part = (value) =>
    String(value || '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]+/gu, '_')
      .replace(/^_|_$/g, '');
  return `${part(name) || 'Resume'}_${part(company) || 'Company'}.pdf`;
}

// Returns { name, dataUrl, size }, or { error } with a message to show.
function makeResumePdf(r, company) {
  const everything = JSON.stringify([r.header, r.summary, r.experience, r.skills, r.projects, r.education]);
  const unsupported = [...new Set(pdfSafe(everything).match(/[^\x20-\x7E\xA0-\xFF\u2022]/gu) ?? [])];
  if (unsupported.length) {
    return { error: `The PDF font cannot show: ${unsupported.join(' ')}. Please remove or retype them.` };
  }
  const size = fitProjects(r);
  if (!size) return { error: 'Too long for one page. Choose something to remove from the list below.', tooLong: true };
  let best = null;
  for (const spacing of LINE_SPACINGS) {
    const page = layoutResume(r, size, spacing);
    if (!page.fits) break;
    best = page;
    if (page.fill >= TARGET_FILL) break;
  }
  return { name: pdfName(r.header.name, company), dataUrl: best.doc.output('datauristring'), size, fill: Math.round(best.fill * 100) };
}

function downloadPdf({ name, dataUrl }) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = name;
  link.click();
}
