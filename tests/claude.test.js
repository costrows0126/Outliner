jest.mock('@anthropic-ai/sdk');

const Anthropic = require('@anthropic-ai/sdk');
const { generateOutline } = require('../claude');

const mockBlogResponse = {
  format: 'blog',
  topic: 'Node.js',
  sections: [{ title: 'Intro', talking_points: ['Fast'], source_links: ['https://nodejs.org'] }],
};

beforeEach(() => {
  process.env.CLAUDE_API_KEY = 'test-key';
  Anthropic.mockImplementation(() => ({
    messages: {
      create: jest.fn().mockResolvedValue({
        content: [{ text: JSON.stringify(mockBlogResponse) }],
      }),
    },
  }));
});

describe('generateOutline', () => {
  it('returns parsed JSON for blog format', async () => {
    const result = await generateOutline('Node.js', 'blog');
    expect(result).toEqual(mockBlogResponse);
  });

  it('throws on invalid JSON response from Claude', async () => {
    Anthropic.mockImplementation(() => ({
      messages: {
        create: jest.fn().mockResolvedValue({
          content: [{ text: 'not valid json' }],
        }),
      },
    }));
    await expect(generateOutline('Node.js', 'blog')).rejects.toThrow();
  });
});
