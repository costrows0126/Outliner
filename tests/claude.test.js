jest.mock('@anthropic-ai/sdk');

const Anthropic = require('@anthropic-ai/sdk');

const mockCreate = jest.fn();

Anthropic.mockImplementation(() => ({
  messages: { create: mockCreate },
}));

const { generateOutline } = require('../claude');

const mockBlogResponse = {
  format: 'blog',
  topic: 'Node.js',
  sections: [{ title: 'Intro', talking_points: ['Fast'], source_links: ['https://nodejs.org'] }],
};

beforeEach(() => {
  process.env.CLAUDE_API_KEY = 'test-key';
  mockCreate.mockResolvedValue({
    content: [{ type: 'text', text: JSON.stringify(mockBlogResponse) }],
  });
});

describe('generateOutline', () => {
  it('returns parsed JSON for blog format', async () => {
    const result = await generateOutline('Node.js', 'blog');
    expect(result).toEqual(mockBlogResponse);
  });

  it('throws on invalid JSON response from Claude', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: 'not valid json' }],
    });
    await expect(generateOutline('Node.js', 'blog')).rejects.toThrow();
  });

  it('throws when topic is empty', async () => {
    await expect(generateOutline('', 'blog')).rejects.toThrow('topic is required');
  });

  it('throws when topic is whitespace only', async () => {
    await expect(generateOutline('   ', 'blog')).rejects.toThrow('topic is required');
  });

  it('throws when format is invalid', async () => {
    await expect(generateOutline('Node.js', 'pdf')).rejects.toThrow('Invalid format');
  });
});
