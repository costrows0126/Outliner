require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk');

const BLOG_SCHEMA = JSON.stringify({
  format: 'blog',
  topic: 'string',
  sections: [{ title: 'string', talking_points: ['string'], source_links: ['string'] }],
}, null, 2);

const VIDEO_SCHEMA = JSON.stringify({
  format: 'video',
  topic: 'string',
  sections: [{ segment: 'string', script_notes: 'string', talking_points: ['string'], source_links: ['string'] }],
}, null, 2);

const BOTH_SCHEMA = JSON.stringify({
  blog: { format: 'blog', topic: 'string', sections: [{ title: 'string', talking_points: ['string'], source_links: ['string'] }] },
  video: { format: 'video', topic: 'string', sections: [{ segment: 'string', script_notes: 'string', talking_points: ['string'], source_links: ['string'] }] },
}, null, 2);

function getSchema(format) {
  if (format === 'blog') return BLOG_SCHEMA;
  if (format === 'video') return VIDEO_SCHEMA;
  return BOTH_SCHEMA;
}

async function generateOutline(topic, format) {
  const client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  const schema = getSchema(format);

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 4096,
    messages: [
      {
        role: 'user',
        content: `You are a research assistant. The user wants a ${format} outline on the topic: "${topic}".\n\nReturn ONLY valid JSON matching this schema — no commentary, no markdown fences:\n\n${schema}`,
      },
    ],
  });

  const text = message.content[0].text;
  return JSON.parse(text);
}

module.exports = { generateOutline };
