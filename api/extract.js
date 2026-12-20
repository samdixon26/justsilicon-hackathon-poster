const headings = [
  'Hackathon name', 'Overview', 'Themes / focus areas', 'Eligibility', 'Team size',
  'Mode and location', 'Organizer(s)', 'Prize pool / rewards', 'Important dates',
  'Registration link', 'Other notes'
];

function cleanHtml(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim();
}

async function readSource(input) {
  if (input.text?.trim()) return input.text.trim().slice(0, 30000);
  if (!input.url?.trim()) throw new Error('Paste a description or enter a webpage link.');
  let url;
  try { url = new URL(input.url.trim()); } catch { throw new Error('That link does not look valid.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https links are supported.');
  const response = await fetch(url, { headers: { 'user-agent': 'HackathonDetailsPrototype/1.0' }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`The webpage returned ${response.status}. Try pasting its description instead.`);
  if (!(response.headers.get('content-type') || '').includes('text/')) throw new Error('That link did not return a readable webpage.');
  const text = cleanHtml(await response.text()).slice(0, 30000);
  if (text.length < 80) throw new Error('Could not find enough readable text on that page. Try pasting its description.');
  return text;
}

async function extract(source) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set in the deployment environment.');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const prompt = `Extract hackathon information using only facts stated in the source. Never guess. For missing fields write “Not specified”. Return exactly one line for each field, in this exact format: Heading: value. Use these headings exactly: ${headings.join('; ')}. Keep each value concise, but include all dates, deadlines, prize details, eligibility and URLs provided.\n\nSOURCE:\n${source}`;
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ model, input: prompt, store: false }), signal: AbortSignal.timeout(60000)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `Gemini request failed (${response.status}). Check model access and quota.`);
  const result = data.output_text || data.steps?.flatMap(step => step.content || []).filter(part => part.type === 'text').map(part => part.text).join('').trim();
  if (!result) throw new Error('The AI returned an empty result. Try again.');
  return result;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const input = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const source = await readSource(input);
    return res.status(200).json({ result: await extract(source) });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Something went wrong.' });
  }
};
