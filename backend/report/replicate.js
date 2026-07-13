// Replicate API wrapper — port of generate_flux_illustration from
// sibookrator/llm.py. Calls Flux Schnell via the synchronous prediction
// endpoint (Prefer: wait), polls if it doesn't finish in the wait window,
// and downloads the resulting PNG.
//
// Style is tuned for tharusikuru: classical Sri Lankan / Indian
// palm-leaf manuscript line-drawing on cream, with optional saffron and
// burgundy accents — distinct from the technical reference illustrations
// in the Himalaya Vedic World sample, and aligned with the site palette.
//
// Cost: ~$0.003 per image at Flux Schnell pricing.

'use strict';

const REPLICATE_BASE_URL = 'https://api.replicate.com/v1';

const sleep = ms => new Promise(r => setTimeout(r, ms));

function token() {
  const t = (process.env.REPLICATE_API_TOKEN || '').trim();
  if (!t) {
    throw new Error(
      'REPLICATE_API_TOKEN is not set. Add it to backend/.env.'
    );
  }
  return t;
}

function model() {
  return (process.env.REPLICATE_IMAGE_MODEL || 'black-forest-labs/flux-schnell').trim();
}

function aspectFor(brief) {
  const b = (brief || '').toLowerCase();
  if (/\b(standing|tall|vertical|portrait|seated upright|kneeling)\b/.test(b)) return '3:4';
  if (/\b(landscape|wide|horizon|river|panorama|mountain range|two figures side by side)\b/.test(b)) return '16:9';
  return '4:3';
}

// House-style block reused for every image so the report reads as one
// visually coherent volume. Saffron + burgundy accents on cream tie back
// to the site palette without making the image feel like a stock render.
const STYLE_BLOCK =
  'STYLE: classical Sri Lankan / South Asian palm-leaf manuscript '
  + 'illustration. Confident hand-drawn black-ink line-art on warm cream '
  + 'background (#fbf3dc), with restrained saffron (#f2c730) and burgundy '
  + '(#7c1b1f) color accents only — no full painting, no shaded masses. '
  + 'Period-correct dress and setting (traditional Sinhala / South Asian, '
  + 'pre-modern). Restrained and diagrammatic, like a 19th-century '
  + 'scholarly woodblock print, not a photograph.';

const COMMON_GUARDRAILS =
  'BACKGROUND: warm cream background (#fbf3dc). NO photographic background, '
  + 'NO dark / black background, NO inverted colors. The image shows ONLY '
  + 'the figures and any directly relevant props on cream — nothing else.\n\n'
  + 'FRAMING: just the illustration itself, full bleed. NO decorative '
  + 'border, NO rectangular frame, NO page edges, NO book margins, NO '
  + '"illustration inside a page" look. Standalone drawing, not a photo of '
  + 'a book page.\n\n'
  + 'ANATOMY: each figure has exactly TWO arms, TWO hands, TWO legs, TWO '
  + 'feet, ONE head, ONE face. Hands have five fingers each. Faces look '
  + 'natural, eyes correctly placed. NO extra limbs, NO duplicated hands, '
  + 'NO third arm.\n\n'
  + 'FORBIDDEN: no text, no letters, no labels, no signature, no '
  + 'watermark, no page numbers, no English or Sinhala script in the '
  + 'image, no anachronistic objects (no airplanes, cars, phones, modern '
  + 'furniture, modern clothing), no extra figures crowding the scene, no '
  + 'dark backgrounds, no book-page borders.';

// Generate one PNG illustration via Replicate's Flux Schnell.
//
// `visualBrief` — the scene description (what to show).
// Returns Buffer (PNG bytes). Throws on hard failure.
async function generateIllustration({ visualBrief, timeoutMs = 180000 } = {}) {
  const brief = (visualBrief || '').trim();
  if (!brief) return Buffer.alloc(0);

  const prompt =
    `SCENE: ${brief}\n\n`
    + `${STYLE_BLOCK} Single figure or at most two figures forming ONE `
    + `composition — never a collage of multiple unrelated subjects.\n\n`
    + COMMON_GUARDRAILS;

  const aspect = aspectFor(brief);
  const apiToken = token();
  const m = model();

  const body = {
    input: {
      prompt,
      aspect_ratio: aspect,
      output_format: 'png',
      num_outputs: 1,
      go_fast: true,
      disable_safety_checker: true,
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(
      `${REPLICATE_BASE_URL}/models/${m}/predictions`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Token ${apiToken}`,
          'Content-Type': 'application/json',
          'Prefer': 'wait',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      },
    );
  } finally { clearTimeout(timer); }

  const text = await res.text();
  if (res.status >= 400) {
    throw new Error(`Replicate HTTP ${res.status}: ${text.slice(0, 400)}`);
  }
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error(`Replicate returned non-JSON: ${text.slice(0, 200)}`); }

  // If `Prefer: wait` didn't complete inside its window, poll until done.
  if (data.status && data.status !== 'succeeded') {
    if (data.id) {
      for (let i = 0; i < 60; i++) { // ~2 minutes
        await sleep(2000);
        const pr = await fetch(
          `${REPLICATE_BASE_URL}/predictions/${data.id}`,
          { headers: { 'Authorization': `Token ${apiToken}` } },
        );
        if (pr.status !== 200) continue;
        data = await pr.json();
        if (['succeeded', 'failed', 'canceled'].includes(data.status)) break;
      }
    }
    if (data.status !== 'succeeded') {
      throw new Error(
        `Replicate prediction did not succeed (status=${data.status}): `
        + `${(data.error || '').toString().slice(0, 300)}`,
      );
    }
  }

  const output = data.output;
  if (!output) return Buffer.alloc(0);
  const url = Array.isArray(output) ? output[0] : output;
  if (typeof url !== 'string') return Buffer.alloc(0);

  const imgRes = await fetch(url);
  if (imgRes.status !== 200) {
    throw new Error(`Image download HTTP ${imgRes.status}`);
  }
  return Buffer.from(await imgRes.arrayBuffer());
}

module.exports = { generateIllustration };
