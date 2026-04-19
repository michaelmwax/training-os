// Coach plan parser.
// Accepts Excel (xlsx), PDF, Word (docx), and images. Routes each to the
// appropriate text-extraction path, then hands the extracted content to
// Claude with a parsing prompt that outputs our internal plan schema.
//
// Why route through Claude instead of writing per-format parsers?
// Trigonum Excel files in particular have varying layouts — merged cells,
// phase tabs, tempo in header rows, rep ranges as "5 / 8 / 10". A hand-rolled
// parser would break on the next template variant. Claude handles variance.

import Anthropic from '@anthropic-ai/sdk';
import * as xlsx from 'xlsx';
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const PARSER_SYSTEM_PROMPT = `You are a parsing assistant that extracts structured training plan data from coach-provided documents (Trigonum Excel templates, MTM PDFs, Word docs, or photos of printed plans).

Your output is parsed by software. Return valid JSON matching exactly this schema:

{
  "name": "Plan name — use the coach's title if present, otherwise infer from content",
  "source": "trigonum | mtm | other",
  "phase": 1 | 2 | 3 | null,
  "weeks": integer | null,
  "deloadWeek": integer | null,
  "confidence": "high | medium | low",
  "notes": ["anything ambiguous, missing, or inferred"],
  "blocks": [
    {
      "letter": "A",
      "pairing": "single | superset | triset",
      "exercises": [
        {
          "slotLabel": "A1",
          "name": "Exercise name in the original language — keep German abbreviations like KH, LH, SZ, KB if present",
          "cues": "Technique cue if the coach provided one, else null",
          "prescribedSets": integer,
          "prescribedReps": "string — preserve ranges like '6-8' or '5/8/10' for multi-week progressions",
          "tempo": "4-digit tempo code like 4010, or null if not specified",
          "restSeconds": integer | null,
          "equipment": "KH | LH | SZ | KB | BW | Cable | Machine | other",
          "targetRPE": number | null,
          "rationale": null
        }
      ]
    }
  ]
}

CONVENTIONS:
- Trigonum plans use A1/A2 supersets with shared rest. If you see exercises paired (A1/A2), pairing = "superset".
- Tempo is a 4-digit code: eccentric/pause-bottom/concentric/pause-top. "X" or "explosive" = 0.
- Equipment abbreviations (German): KH = Kurzhantel (dumbbell), LH = Langhantel (barbell), SZ = SZ-Stange (EZ-bar), KB = Kettlebell, BW = Bodyweight.
- Phase 1/2/3 in Trigonum maps to accumulation/transmutation/realization.
- If the document shows multi-week progressions (e.g., "Week 1: 8 reps, Week 2: 6 reps, Week 3: 4 reps"), put the week-by-week rep scheme in prescribedReps as "8/6/4" and note it.
- If a field is genuinely missing, use null. Do not invent values.
- Set "confidence" to "low" if the document is partially illegible, highly ambiguous, or missing critical structure.

Return the JSON only. No markdown fences. No prose.`;

/**
 * Extract raw text/content from an uploaded file for Claude to parse.
 * Returns either { text: "..." } or { imageBase64: "...", mediaType: "..." }.
 */
export async function extractContent(buffer, mimeType, filename) {
  // Excel / XLSX / XLS
  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel' ||
    filename?.toLowerCase().endsWith('.xlsx') ||
    filename?.toLowerCase().endsWith('.xls')
  ) {
    const wb = xlsx.read(buffer, { type: 'buffer' });
    const sheets = wb.SheetNames.map((name) => {
      const sheet = wb.Sheets[name];
      const csv = xlsx.utils.sheet_to_csv(sheet, { blankrows: false });
      return `=== Sheet: ${name} ===\n${csv}`;
    });
    return { text: sheets.join('\n\n') };
  }

  // PDF
  if (mimeType === 'application/pdf' || filename?.toLowerCase().endsWith('.pdf')) {
    const parsed = await pdfParse(buffer);
    return { text: parsed.text };
  }

  // Word / DOCX
  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    filename?.toLowerCase().endsWith('.docx')
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value };
  }

  // Image — send directly to Claude as base64 (vision)
  if (mimeType?.startsWith('image/')) {
    return {
      imageBase64: buffer.toString('base64'),
      mediaType: mimeType
    };
  }

  throw new Error(`Unsupported file type: ${mimeType} (${filename})`);
}

/**
 * Parse a coach-provided plan file into the internal plan schema.
 * Returns the parsed JSON (or { error } on failure).
 */
export async function parseCoachPlan(buffer, mimeType, filename) {
  const extracted = await extractContent(buffer, mimeType, filename);

  const userContent = extracted.text
    ? [{
        type: 'text',
        text: `Parse this coach-provided training plan. Filename: ${filename}\n\n---\n\n${extracted.text}`
      }]
    : [
        {
          type: 'image',
          source: {
            type: 'base64',
            media_type: extracted.mediaType,
            data: extracted.imageBase64
          }
        },
        {
          type: 'text',
          text: `Parse this photo/image of a coach's training plan. Filename: ${filename}`
        }
      ];

  const response = await client.messages.create({
    model: 'claude-opus-4-7',
    max_tokens: 4096,
    system: PARSER_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userContent }]
  });

  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();

  try {
    const cleaned = text.replace(/^```(?:json)?\n?|\n?```$/g, '').trim();
    return { parsed: JSON.parse(cleaned), rawText: text };
  } catch (e) {
    return { error: `Parser returned invalid JSON: ${e.message}`, rawText: text };
  }
}
