const { Document, Packer, Paragraph, HeadingLevel, TextRun } = require('docx');

function blogSectionToMd(section) {
  const points = section.talking_points.map(p => `- ${p}`).join('\n');
  const sources = section.source_links.map(s => `- Source: ${s}`).join('\n');
  return `## ${section.title}\n\n${points}\n${sources}`;
}

function videoSectionToMd(section) {
  const points = section.talking_points.map(p => `- ${p}`).join('\n');
  const sources = section.source_links.map(s => `- Source: ${s}`).join('\n');
  return `### ${section.segment}\n> ${section.script_notes}\n\n${points}\n${sources}`;
}

function toMarkdown(outline, format) {
  if (format !== 'blog' && format !== 'video') {
    throw new Error(`toMarkdown: unsupported format "${format}". Must be 'blog' or 'video'.`);
  }
  const header = `# ${outline.topic}\n\n`;
  if (format === 'blog') {
    return header + outline.sections.map(blogSectionToMd).join('\n\n');
  }
  return header + outline.sections.map(videoSectionToMd).join('\n\n');
}

function blogSectionToDocx(section) {
  return [
    new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_2 }),
    ...section.talking_points.map(p => new Paragraph({ text: p, bullet: { level: 0 } })),
    ...section.source_links.map(s => new Paragraph({ text: `Source: ${s}` })),
  ];
}

function videoSectionToDocx(section) {
  return [
    new Paragraph({ text: section.segment, heading: HeadingLevel.HEADING_2 }),
    new Paragraph({ children: [new TextRun({ text: section.script_notes, italics: true })] }),
    ...section.talking_points.map(p => new Paragraph({ text: p, bullet: { level: 0 } })),
    ...section.source_links.map(s => new Paragraph({ text: `Source: ${s}` })),
  ];
}

async function toDocx(outline, format) {
  if (format !== 'blog' && format !== 'video') {
    throw new Error(`toDocx: unsupported format "${format}". Must be 'blog' or 'video'.`);
  }
  const topicParagraph = new Paragraph({ text: outline.topic, heading: HeadingLevel.HEADING_1 });
  const sectionParagraphs = format === 'blog'
    ? outline.sections.flatMap(blogSectionToDocx)
    : outline.sections.flatMap(videoSectionToDocx);

  const doc = new Document({
    sections: [{ children: [topicParagraph, ...sectionParagraphs] }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { toMarkdown, toDocx };
