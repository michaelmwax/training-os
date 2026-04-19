import { useEffect, useState } from 'react';
import {
  Sparkles, Send, Check, X, Target, TrendingUp, AlertCircle,
  FileJson, ChevronDown, ChevronUp, Clock, Zap
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatKg, formatDate, confidenceColor } from '../lib/utils.js';
import { PageHeader, Card, Section, Empty, Spinner, Flag, Divider } from '../components/ui.jsx';

const TEMPLATES = [
  { value: '5/3/1 for masters', label: "5/3/1 for masters (Wendler 5's PRO)" },
  { value: 'Block-periodized upper/lower', label: 'Block-periodized upper/lower (Issurin)' },
  { value: 'Full-body 3×/week', label: 'Full-body 3×/week (Rippetoe-Starr)' },
  { value: 'Trigonum-style', label: 'Trigonum-style (A1/A2 tempo blocks)' },
  { value: 'Minimum effective dose', label: 'Minimum effective dose (2×/week, 30 min)' }
];

export default function Coach() {
  const [mode, setMode] = useState('progression');
  const [templateName, setTemplateName] = useState(TEMPLATES[3].value);
  const [goalText, setGoalText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showContext, setShowContext] = useState(false);
  const [context, setContext] = useState(null);

  async function loadContext() {
    try {
      const ctx = await api.get('/coach/context');
      setContext(ctx);
      setShowContext(true);
    } catch (e) {
      setError(e.message);
    }
  }

  async function call() {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const body = { mode };
      if (mode === 'template') body.templateName = templateName;
      if (mode === 'generate') body.goalText = goalText;
      const res = await api.post('/coach/call', body);
      if (res.error) {
        setError(`${res.error}${res.raw ? ` — raw: ${res.raw.slice(0, 300)}…` : ''}`);
      } else {
        setResult(res);
      }
    } catch (e) {
      setError(e.body?.error || e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="AI Coach"
        subtitle="Progression suggestions, templates, and block generation — grounded in the v2 prompt."
        actions={
          <button onClick={loadContext} className="btn-ghost text-xs">
            <FileJson className="w-3.5 h-3.5" /> View context
          </button>
        }
      />

      {showContext && context && <ContextViewer context={context} onClose={() => setShowContext(false)} />}

      {/* Mode selector */}
      <Card className="mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-4 h-4 text-accent" />
          <h3 className="font-medium">Coach mode</h3>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4">
          <ModeButton
            active={mode === 'progression'}
            onClick={() => setMode('progression')}
            title="Progression"
            desc="Next session's numbers based on recent performance."
          />
          <ModeButton
            active={mode === 'template'}
            onClick={() => setMode('template')}
            title="Template"
            desc="Start a new block from a proven program."
          />
          <ModeButton
            active={mode === 'generate'}
            onClick={() => setMode('generate')}
            title="Generate"
            desc="Custom 4-week mesocycle from goals + constraints."
          />
        </div>

        {mode === 'template' && (
          <div>
            <label className="label block mb-1">Template</label>
            <select
              className="input w-full"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
            >
              {TEMPLATES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
        )}

        {mode === 'generate' && (
          <div>
            <label className="label block mb-1">Goal / constraints</label>
            <textarea
              className="input w-full" rows={3}
              placeholder="Upper body hypertrophy block, 4 weeks, 3× per week, focus on paddle endurance for Biarritz in 3 weeks"
              value={goalText}
              onChange={(e) => setGoalText(e.target.value)}
            />
          </div>
        )}

        <Divider />

        <button
          onClick={call}
          disabled={loading || (mode === 'generate' && !goalText)}
          className="btn-primary w-full justify-center"
        >
          {loading ? (
            <><Spinner /> Coach is thinking…</>
          ) : (
            <><Send className="w-4 h-4" /> Call the coach</>
          )}
        </button>
      </Card>

      {error && <div className="mb-4"><Flag severity="stop" message={error} /></div>}

      {result && <CoachResponse result={result} mode={mode} onChange={() => call()} />}
    </div>
  );
}

function ModeButton({ active, onClick, title, desc }) {
  return (
    <button
      onClick={onClick}
      className={`text-left p-3 rounded-md border transition-colors ${
        active
          ? 'bg-accent/10 border-accent/50 text-accent'
          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
      }`}
    >
      <div className="font-medium text-sm">{title}</div>
      <div className={`text-xs mt-1 ${active ? 'text-accent/70' : 'text-zinc-500'}`}>{desc}</div>
    </button>
  );
}

function ContextViewer({ context, onClose }) {
  return (
    <Card className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="label flex items-center gap-2"><FileJson className="w-4 h-4" /> Coaching context sent to Claude</h3>
        <button onClick={onClose} className="btn-ghost"><X className="w-4 h-4" /></button>
      </div>
      <pre className="text-[11px] mono bg-zinc-950 border border-zinc-900 rounded p-4 overflow-auto max-h-96 text-zinc-400">
        {JSON.stringify(context, null, 2)}
      </pre>
    </Card>
  );
}

function CoachResponse({ result, mode, onChange }) {
  return (
    <div className="space-y-4">
      {/* Summary */}
      <Card>
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-md bg-accent/15 border border-accent/40 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-4 h-4 text-accent" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium">Coach summary</h3>
              <div className="flex items-center gap-3 text-xs text-zinc-500">
                {result.confidence && (
                  <span className={`flex items-center gap-1 ${confidenceColor(result.confidence)}`}>
                    <TrendingUp className="w-3 h-3" /> {result.confidence} confidence
                  </span>
                )}
                {result.elapsedMs && (
                  <span className="flex items-center gap-1 mono">
                    <Clock className="w-3 h-3" /> {(result.elapsedMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
            </div>
            <p className="text-sm text-zinc-300">{result.summary}</p>
            {result.notes?.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-zinc-500">
                {result.notes.map((n, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-zinc-600 mt-0.5">•</span>{n}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>

      {/* Flags */}
      {result.flags?.length > 0 && (
        <div className="space-y-2">
          {result.flags.map((f, i) => (
            <Flag key={i} severity={f.severity} message={f.message} context={f.context} />
          ))}
        </div>
      )}

      {/* Progression suggestions */}
      {result.progressionSuggestions?.length > 0 && (
        <Section title={`Progression suggestions (${result.progressionSuggestions.length})`}>
          <div className="space-y-3">
            {result.progressionSuggestions.map((s, i) => (
              <ProgressionCard key={i} suggestion={s} onChange={onChange} />
            ))}
          </div>
        </Section>
      )}

      {/* Suggested goals */}
      {result.suggestedGoals?.length > 0 && (
        <Section title="Suggested goals">
          <div className="grid grid-cols-2 gap-3">
            {result.suggestedGoals.map((g, i) => <GoalCard key={i} goal={g} />)}
          </div>
        </Section>
      )}

      {/* Plan (template/generate modes) */}
      {result.plan && <PlanPreview plan={result.plan} />}
    </div>
  );
}

function ProgressionCard({ suggestion, onChange }) {
  const [expanded, setExpanded] = useState(false);
  const [deciding, setDeciding] = useState(false);

  async function decide(decision, reason = null) {
    setDeciding(true);
    try {
      // Suggestion persisted by backend — need to find its ID from /coach/suggestions.
      const pending = await api.get('/coach/suggestions');
      const match = pending.find((p) => p.exercise_name === suggestion.exerciseName);
      if (match) {
        await api.post(`/coach/suggestions/${match.id}/decide`, { decision, reason });
      }
      onChange?.();
    } finally {
      setDeciding(false);
    }
  }

  return (
    <Card padded={false}>
      <div className="px-5 py-3 flex items-center justify-between border-b border-zinc-900">
        <div>
          <div className="font-medium">{suggestion.exerciseName}</div>
          <div className="text-xs text-zinc-500 mt-0.5">
            Target RPE {suggestion.nextSession?.targetRPE ?? '—'}
          </div>
        </div>
        <button
          onClick={() => setExpanded((e) => !e)}
          className="btn-ghost text-xs"
        >
          {expanded ? 'Hide' : 'Show'} {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      <div className="p-5">
        <table className="w-full text-sm mb-3">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-900">
              <th className="text-left pb-2 w-10">Set</th>
              <th className="text-center pb-2">Reps × kg</th>
              <th className="text-left pb-2">Note</th>
            </tr>
          </thead>
          <tbody>
            {suggestion.nextSession?.sets?.map((s, i) => (
              <tr key={i} className="border-b border-zinc-900/60 last:border-0">
                <td className="py-1.5 mono text-zinc-400">{i + 1}</td>
                <td className="text-center mono">
                  {s.targetReps} × {formatKg(s.targetKg)}
                  {s.originalKg && s.originalKg !== s.targetKg && (
                    <span className="text-[10px] text-amber-400 ml-2">
                      (from {formatKg(s.originalKg)})
                    </span>
                  )}
                </td>
                <td className="py-1.5 text-xs text-zinc-500">
                  {s.note}
                  {s.snapNote && <div className="text-amber-500 text-[10px]">{s.snapNote}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {expanded && suggestion.nextSession?.rationale && (
          <div className="mt-3 p-3 bg-zinc-950/60 border border-zinc-900 rounded text-xs text-zinc-400">
            <div className="label mb-1">Rationale</div>
            {suggestion.nextSession.rationale}
          </div>
        )}

        <div className="flex items-center gap-2 mt-4">
          <button
            disabled={deciding}
            onClick={() => decide('accepted')}
            className="btn-primary text-xs"
          >
            <Check className="w-3.5 h-3.5" /> Accept
          </button>
          <button
            disabled={deciding}
            onClick={() => decide('rejected', prompt('Why reject? (optional)') || null)}
            className="btn-secondary text-xs"
          >
            <X className="w-3.5 h-3.5" /> Reject
          </button>
        </div>
      </div>
    </Card>
  );
}

function GoalCard({ goal }) {
  const [added, setAdded] = useState(false);

  async function accept() {
    await api.post('/goals', {
      text: `${goal.exerciseName}: ${goal.target}`,
      exercise_name: goal.exerciseName,
      target_value: goal.target,
      target_date: goal.targetDate,
      type: goal.type,
      status: 'active',
      rationale: goal.rationale,
      source: 'ai_coach'
    });
    setAdded(true);
  }

  return (
    <Card>
      <div className="flex items-start gap-3">
        <Target className="w-4 h-4 text-accent mt-1 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm">{goal.exerciseName}</div>
          <div className="text-xs mono text-zinc-400 mt-0.5">→ {goal.target}</div>
          {goal.targetDate && (
            <div className="text-[11px] text-zinc-500 mt-1">by {formatDate(goal.targetDate)}</div>
          )}
          {goal.rationale && (
            <p className="text-xs text-zinc-500 mt-2 leading-relaxed">{goal.rationale}</p>
          )}
          <div className="mt-3">
            {added ? (
              <span className="chip-accent"><Check className="w-3 h-3" /> Added</span>
            ) : (
              <button onClick={accept} className="btn-secondary text-xs">
                <Check className="w-3.5 h-3.5" /> Add to active goals
              </button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

function PlanPreview({ plan }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await api.post('/plans/confirm-parsed', {
        parsed: {
          name: plan.name,
          phase: plan.phase,
          source: 'ai_generated',
          weeks: plan.weeks,
          deloadWeek: plan.deloadWeek,
          confidence: 'medium',
          notes: [],
          blocks: plan.blocks
        },
        fileId: null
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padded={false}>
      <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
        <div>
          <h3 className="font-medium">{plan.name}</h3>
          <div className="text-xs text-zinc-500 mt-0.5">
            {plan.weeks} weeks · Deload week {plan.deloadWeek ?? '—'} · Phase {plan.phase ?? '—'}
          </div>
        </div>
        <button
          onClick={save} disabled={saving || saved}
          className={saved ? 'btn-secondary' : 'btn-primary'}
        >
          {saved ? <><Check className="w-4 h-4" /> Saved</> : saving ? <><Spinner /> Saving…</> : <><Zap className="w-4 h-4" /> Save as plan</>}
        </button>
      </div>

      <div className="p-5 space-y-4">
        {plan.blocks?.map((b, i) => (
          <div key={i} className="border border-zinc-900 rounded">
            <div className="bg-zinc-900/40 px-4 py-2 border-b border-zinc-900 flex items-center gap-2">
              <span className="font-semibold text-sm">Block {b.letter}</span>
              <span className="chip text-[10px]">{b.pairing}</span>
            </div>
            <table className="w-full text-sm">
              <tbody>
                {b.exercises?.map((ex, j) => (
                  <tr key={j} className="border-t border-zinc-900/60 first:border-0">
                    <td className="px-4 py-2 mono text-zinc-400 w-12">{ex.slotLabel}</td>
                    <td className="px-4 py-2">{ex.name}</td>
                    <td className="px-4 py-2 mono text-zinc-400 text-right">
                      {ex.prescribedSets} × {ex.prescribedReps} @ {ex.tempo || '—'} · RPE {ex.targetRPE ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </Card>
  );
}
