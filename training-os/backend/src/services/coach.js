// Claude coach service.
// Loads the v2 system prompt from docs/coach-prompt-v2.md at startup, then
// calls the Anthropic API with a structured coaching_context payload.

import Anthropic from '@anthropic-ai/sdk';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { query } from '../db/client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
// Prompt lives inside backend/prompts/ so the backend service is self-contained
// and Railway's per-service Root Directory setting works cleanly.
const PROMPT_PATH = join(__dirname, '../../prompts/coach-prompt-v2.md');

let systemPromptCache = null;

async function loadSystemPrompt() {
  if (systemPromptCache) return systemPromptCache;
  const raw = await readFile(PROMPT_PATH, 'utf-8');

  // Extract just the system prompt section (between "## System prompt" and "## User message template")
  const match = raw.match(/## System prompt\n([\s\S]+?)\n---\n\n## User message template/);
  if (!match) {
    throw new Error('Could not extract system prompt from coach-prompt-v2.md');
  }
  systemPromptCache = match[1].trim();
  return systemPromptCache;
}

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Call the AI coach.
 * @param {'progression'|'template'|'generate'} mode
 * @param {object} coachingContext - matches the coaching_context schema
 * @param {object} opts - { templateName?, goalText? }
 * @returns {object} parsed JSON response, or { error } on parse failure
 */
export async function callCoach(mode, coachingContext, opts = {}) {
  const systemPrompt = await loadSystemPrompt();

  const userMessage = buildUserMessage(mode, coachingContext, opts);

  const startedAt = Date.now();

  // Log the call before making it, so we can correlate failures.
  const { rows: [callRow] } = await query(
    `INSERT INTO coach_calls (mode, context_json) VALUES ($1, $2) RETURNING id`,
    [mode, JSON.stringify(coachingContext)]
  );

  try {
    const response = await client.messages.create({
      model: 'claude-opus-4-7',   // highest-judgment endpoint for coaching decisions
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }]
    });

    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();

    let parsed;
    try {
      // Strip accidental markdown fences if the model added them despite instructions.
      const cleaned = text.replace(/^```(?:json)?\n?|\n?```$/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      await query(
        `UPDATE coach_calls SET response_json = $1, error = $2, tokens_input = $3, tokens_output = $4 WHERE id = $5`,
        [JSON.stringify({ raw: text }), `JSON parse error: ${e.message}`, response.usage?.input_tokens, response.usage?.output_tokens, callRow.id]
      );
      return { error: 'Coach returned invalid JSON', raw: text, callId: callRow.id };
    }

    await query(
      `UPDATE coach_calls SET response_json = $1, tokens_input = $2, tokens_output = $3 WHERE id = $4`,
      [JSON.stringify(parsed), response.usage?.input_tokens, response.usage?.output_tokens, callRow.id]
    );

    // If there are progression suggestions, persist each as a pending coach_suggestion
    if (parsed.progressionSuggestions?.length) {
      for (const s of parsed.progressionSuggestions) {
        await query(
          `INSERT INTO coach_suggestions (coach_call_id, plan_exercise_id, exercise_name, suggestion_json, status)
           VALUES ($1, $2, $3, $4, 'pending')`,
          [callRow.id, s.planExerciseId ?? null, s.exerciseName, JSON.stringify(s)]
        );
      }
    }

    return { ...parsed, callId: callRow.id, elapsedMs: Date.now() - startedAt };
  } catch (err) {
    await query(
      `UPDATE coach_calls SET error = $1 WHERE id = $2`,
      [err.message, callRow.id]
    );
    throw err;
  }
}

function buildUserMessage(mode, coachingContext, { templateName, goalText } = {}) {
  const lines = [`Generate a response for the following coaching context.\n`, `Mode: ${mode}`];
  if (mode === 'template' && templateName) lines.push(`Template name: ${templateName}`);
  if (mode === 'generate' && goalText) lines.push(`Goal: ${goalText}`);
  lines.push(`\nCoaching context:\n${JSON.stringify(coachingContext, null, 2)}\n`);
  lines.push(`Return only the JSON response. No prose.`);
  return lines.join('\n');
}
