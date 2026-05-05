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

const client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });

function getSchema(format) {
  if (format === 'blog') return BLOG_SCHEMA;
  if (format === 'video') return VIDEO_SCHEMA;
  return BOTH_SCHEMA;
}

async function generateOutline(topic, format) {
  if (!topic || !topic.trim()) throw new Error('topic is required');
  if (!['blog', 'video', 'both'].includes(format)) throw new Error(`Invalid format: "${format}"`);

  const schema = getSchema(format);

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    messages: [
      {
        role: 'user',
        content: `You are a research assistant. The user wants a ${format} outline on the topic: "${topic}".\n\nReturn ONLY valid JSON matching this schema — no commentary, no markdown fences:\n\n${schema}`,
      },
    ],
  });

  if (message.stop_reason === 'max_tokens') {
    throw new Error('Response was truncated — try a more specific topic');
  }

  const block = message.content[0];
  if (!block || block.type !== 'text') {
    throw new Error('Unexpected Claude response: no text content block');
  }

  let text = block.text.trim();
  // strip markdown fences if Claude wrapped the JSON anyway
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fenced) text = fenced[1];

  return JSON.parse(text);
}

module.exports = { generateOutline };
