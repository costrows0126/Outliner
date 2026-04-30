const { toMarkdown, toDocx } = require('../export');

const blogOutline = {
  format: 'blog',
  topic: 'Node.js Best Practices',
  sections: [
    {
      title: 'Error Handling',
      talking_points: ['Use try/catch', 'Log errors centrally'],
      source_links: ['https://nodejs.org/docs'],
    },
  ],
};

const videoOutline = {
  format: 'video',
  topic: 'Node.js Tips',
  sections: [
    {
      segment: 'Hook',
      script_notes: 'Open with a surprising statistic.',
      talking_points: ['Node handles 10k req/sec', 'Used by Netflix'],
      source_links: ['https://nodejs.org'],
    },
  ],
};

describe('toMarkdown', () => {
  it('generates blog markdown with heading and bullets', () => {
    const md = toMarkdown(blogOutline, 'blog');
    expect(md).toContain('# Node.js Best Practices');
    expect(md).toContain('## Error Handling');
    expect(md).toContain('- Use try/catch');
    expect(md).toContain('- Source: https://nodejs.org/docs');
  });

  it('generates video markdown with segment and script notes', () => {
    const md = toMarkdown(videoOutline, 'video');
    expect(md).toContain('# Node.js Tips');
    expect(md).toContain('### Hook');
    expect(md).toContain('> Open with a surprising statistic.');
    expect(md).toContain('- Node handles 10k req/sec');
    expect(md).toContain('- Source: https://nodejs.org');
  });
});

describe('toDocx', () => {
  it('returns a Buffer for blog outline', async () => {
    const buf = await toDocx(blogOutline, 'blog');
    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.length).toBeGreaterThan(0);
  });

  it('returns a Buffer for video outline', async () => {
    const buf = await toDocx(videoOutline, 'video');
    expect(buf).toBeInstanceOf(Buffer);
    expect(buf.length).toBeGreaterThan(0);
  });
});

describe('toMarkdown format guard', () => {
  it('throws for unsupported format', () => {
    expect(() => toMarkdown(blogOutline, 'both')).toThrow('unsupported format');
  });
});

describe('toDocx format guard', () => {
  it('throws for unsupported format', async () => {
    await expect(toDocx(blogOutline, 'both')).rejects.toThrow('unsupported format');
  });
});

describe('toDocx content', () => {
  it('returns a valid zip/docx container for blog', async () => {
    const buf = await toDocx(blogOutline, 'blog');
    // .docx files are zip archives — first 4 bytes are PK\x03\x04
    expect(buf.slice(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  });
});
