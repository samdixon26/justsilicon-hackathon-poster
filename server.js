const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Load local .env values without requiring a dependency. Existing shell values win.
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !match[1].startsWith('#') && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
} catch (error) { if (error.code !== 'ENOENT') throw error; }

const PORT = Number(process.env.PORT || 3000);
const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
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
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/')) throw new Error('That link did not return a readable webpage.');
  const text = cleanHtml(await response.text()).slice(0, 30000);
  if (text.length < 80) throw new Error('Could not find enough readable text on that page. Try pasting its description.');
  return text;
}
const headings = ['Hackathon name', 'Overview', 'Themes / focus areas', 'Eligibility', 'Team size', 'Mode and location', 'Organizer(s)', 'Prize pool / rewards', 'Important dates', 'Registration link', 'Other notes'];
async function extract(source) {
  if (!KEY) throw new Error('Add GEMINI_API_KEY to your environment to enable AI extraction. Get a key from Google AI Studio and use a project on the Free tier.');
  const prompt = `Extract hackathon information using only facts stated in the source. Never guess. For missing fields write “Not specified”. Return exactly one line for each field, in this exact format: Heading: value. Use these headings exactly: ${headings.join('; ')}. Keep each value concise, but include all dates, deadlines, prize details, eligibility and URLs provided.\n\nSOURCE:\n${source}`;
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ model: MODEL, input: prompt, store: false }),
    signal: AbortSignal.timeout(60000)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `Gemini request failed (${response.status}). Check that your model is available on your project's tier and that you have not exceeded its quota.`);
  const result = data.output_text || data.steps?.flatMap(step => step.content || []).filter(part => part.type === 'text').map(part => part.text).join('').trim();
  if (!result) throw new Error('The AI returned an empty result. Try again.');
  return result;
}
http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'), 'text/html; charset=utf-8');
  }
  if (req.method === 'GET' && req.url === '/company-symbol.png') {
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' });
    return res.end(fs.readFileSync(path.join(__dirname, 'company-symbol.png')));
  }
  if (req.method === 'POST' && req.url === '/api/extract') {
    try {
      let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 50000) throw new Error('Input is too large.'); }
      const source = await readSource(JSON.parse(body));
      return send(res, 200, { result: await extract(source) });
    } catch (error) { return send(res, 400, { error: error.message || 'Something went wrong.' }); }
  }
  send(res, 404, { error: 'Not found' });
}).listen(PORT, () => console.log(`Hackathon extractor running at http://localhost:${PORT}`));
