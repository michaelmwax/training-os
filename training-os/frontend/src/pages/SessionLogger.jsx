import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Play, CheckCircle2, Plus, Flame } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHeader, Card, Section, Empty, Spinner, Flag, Divider } from '../components/ui.jsx';

export default function SessionLogger() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const sessionId = params.get('id') || params.get('resume');

  const [plans, setPlans] = useState([]);
  const [session, setSession] = useState(null);
  const [planDetail, setPlanDetail] = useState(null);
  const [sessionRPE, setSessionRPE] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    api.get('/plans').then((all) => setPlans(all.filter((p) => p.is_active)));
    if (sessionId) loadSession();
  }, [sessionId]);

  async function loadSession() {
    const s = await api.get(`/sessions/${sessionId}`);
    setSession(s);
    if (s.plan_id) {
      const p = await api.get(`/plans/${s.plan_id}`);
      setPlanDetail(p);
    }
    setSessionRPE(s.session_rpe || '');
    setNote(s.note || '');
  }

  async function startNew(plan_id) {
    const s = await api.post('/sessions/start', { plan_id });
    navigate(`/session?id=${s.id}`);
  }

  async function complete() {
    const result = await api.post(`/sessions/${session.id}/complete`, {
      session_rpe: sessionRPE ? Number(sessionRPE) : null,
      note
    });
    if (result.sessionsSinceCheckIn >= 3) {
      navigate('/checkin');
    } else {
      navigate('/');
    }
  }

  // ---- No session yet: pick a plan ----
  if (!session) {
    return (
      <div>
        <PageHeader title="Start a session" subtitle="Pick an active plan." />
        {plans.length === 0 ? (
          <Empty title="No active plans" description="Upload or create a plan first." />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {plans.map((p) => (
              <button
                key={p.id}
                onClick={() => startNew(p.id)}
                className="text-left card hover:border-zinc-700 transition-colors"
              >
                <div className="font-medium">{p.name}</div>
                <div className="text-xs text-zinc-500 mt-2 flex items-center gap-2">
                  <span className="chip">{p.source}</span>
                  {p.phase && <span className="chip-accent">Phase {p.phase}</span>}
                </div>
                <div className="mt-3 btn-primary w-fit"><Play className="w-4 h-4" /> Start</div>
              </button>
            ))}
            <button
              onClick={() => startNew(null)}
              className="text-left card hover:border-zinc-700 transition-colors border-dashed"
            >
              <div className="font-medium text-zinc-400">Ad-hoc session</div>
              <div className="text-xs text-zinc-500 mt-2">Log exercises without a plan.</div>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---- Session in progress ----
  const completed = !!session.completed_at;
  const setsByExercise = {};
  for (const set of session.sets) {
    const key = set.plan_exercise_id || set.exercise_name;
    (setsByExercise[key] ||= []).push(set);
  }

  return (
    <div>
      <PageHeader
        title={planDetail?.name || 'Ad-hoc session'}
        subtitle={session.session_date}
        actions={
          !completed && (
            <button onClick={complete} className="btn-primary" disabled={!session.sets.length}>
              <CheckCircle2 className="w-4 h-4" /> Complete session
            </button>
          )
        }
      />

      {completed && (
        <div className="mb-6">
          <Flag severity="ok" message={`Session completed. ${session.sets.length} sets logged. e1RMs refreshed.`} />
        </div>
      )}

      {planDetail ? (
        <div className="space-y-4">
          {planDetail.blocks.map((b) => (
            <Card key={b.id} padded={false}>
              <div className="bg-zinc-900/60 px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Block {b.letter}</span>
                  <span className="chip text-[10px]">{b.pairing}</span>
                </div>
              </div>
              <div className="p-5 space-y-5">
                {b.exercises.map((ex) => (
                  <ExerciseLogger
                    key={ex.id}
                    exercise={ex}
                    sessionId={session.id}
                    existingSets={setsByExercise[ex.id] || []}
                    onChange={loadSession}
                    disabled={completed}
                  />
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <AdHocExercises sessionId={session.id} existingSets={session.sets} onChange={loadSession} disabled={completed} />
      )}

      {!completed && (
        <Card className="mt-6">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label block mb-1">Session RPE</label>
              <input
                type="number" min="1" max="10" step="0.5"
                value={sessionRPE} onChange={(e) => setSessionRPE(e.target.value)}
                className="input w-full" placeholder="1–10"
              />
            </div>
            <div className="col-span-2">
              <label className="label block mb-1">Note</label>
              <input
                value={note} onChange={(e) => setNote(e.target.value)}
                className="input w-full" placeholder="felt strong / cable frayed / etc."
              />
            </div>
          </div>
          <Divider />
          <button onClick={complete} className="btn-primary w-full justify-center">
            <CheckCircle2 className="w-4 h-4" /> Complete session
          </button>
        </Card>
      )}
    </div>
  );
}

function ExerciseLogger({ exercise, sessionId, existingSets, onChange, disabled }) {
  const prescribedN = exercise.prescribed_sets;
  // Build the displayed rows: one per prescribed set, filled from existing if present
  const rows = useMemo(() => {
    const out = [];
    for (let i = 1; i <= prescribedN; i++) {
      const existing = existingSets.find((s) => s.set_number === i);
      out.push(existing || { set_number: i, actual_reps: '', actual_kg: '', rpe: '', is_top_set: i === prescribedN - 1 });
    }
    // Add any extra sets logged beyond prescribed (e.g., back-off)
    for (const s of existingSets) {
      if (s.set_number > prescribedN) out.push(s);
    }
    return out;
  }, [prescribedN, existingSets]);

  async function saveSet(row, patch) {
    await api.post(`/sessions/${sessionId}/sets`, {
      plan_exercise_id: exercise.id,
      exercise_name: exercise.name,
      set_number: row.set_number,
      target_reps: Number(exercise.prescribed_reps) || null,
      target_kg: null,
      actual_reps: patch.reps !== undefined ? (patch.reps === '' ? null : Number(patch.reps)) : row.actual_reps,
      actual_kg: patch.kg !== undefined ? (patch.kg === '' ? null : Number(patch.kg)) : row.actual_kg,
      rpe: patch.rpe !== undefined ? (patch.rpe === '' ? null : Number(patch.rpe)) : row.rpe,
      is_top_set: patch.is_top_set !== undefined ? patch.is_top_set : row.is_top_set
    });
    onChange();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="font-medium">
            <span className="mono text-zinc-500 mr-2">{exercise.slot_label}</span>
            {exercise.name}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5 mono">
            {exercise.prescribed_sets} × {exercise.prescribed_reps}
            {exercise.tempo && ` @ ${exercise.tempo}`}
            {exercise.rest_seconds && ` · ${exercise.rest_seconds}s rest`}
            {exercise.target_rpe && ` · RPE ${exercise.target_rpe}`}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-900">
              <th className="text-left py-2 w-10">Set</th>
              <th className="text-center py-2 w-24">Reps</th>
              <th className="text-center py-2 w-24">Weight</th>
              <th className="text-center py-2 w-20">RPE</th>
              <th className="text-center py-2 w-12">Top</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.set_number} className="border-b border-zinc-900/60">
                <td className="py-2 mono text-zinc-400">{row.set_number}</td>
                <td className="text-center py-2">
                  <input
                    type="number" step="1" disabled={disabled}
                    defaultValue={row.actual_reps ?? ''}
                    onBlur={(e) => saveSet(row, { reps: e.target.value })}
                    className="input w-20 text-center"
                  />
                </td>
                <td className="text-center py-2">
                  <input
                    type="number" step="0.5" disabled={disabled}
                    defaultValue={row.actual_kg ?? ''}
                    onBlur={(e) => saveSet(row, { kg: e.target.value })}
                    className="input w-24 text-center"
                  />
                </td>
                <td className="text-center py-2">
                  <input
                    type="number" step="0.5" min="1" max="10" disabled={disabled}
                    defaultValue={row.rpe ?? ''}
                    onBlur={(e) => saveSet(row, { rpe: e.target.value })}
                    className="input w-16 text-center"
                  />
                </td>
                <td className="text-center py-2">
                  <button
                    disabled={disabled}
                    onClick={() => saveSet(row, { is_top_set: !row.is_top_set })}
                    className={`w-7 h-7 rounded border flex items-center justify-center ${
                      row.is_top_set
                        ? 'bg-accent/20 border-accent/50 text-accent'
                        : 'border-zinc-800 text-zinc-600 hover:text-zinc-400'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AdHocExercises({ sessionId, existingSets, onChange, disabled }) {
  const [newName, setNewName] = useState('');

  const grouped = {};
  for (const s of existingSets) {
    (grouped[s.exercise_name] ||= []).push(s);
  }

  async function addSet(name, set_number, patch = {}) {
    await api.post(`/sessions/${sessionId}/sets`, {
      exercise_name: name,
      set_number,
      ...patch
    });
    onChange();
  }

  return (
    <Card>
      {Object.entries(grouped).map(([name, sets]) => (
        <div key={name} className="mb-4">
          <div className="font-medium mb-2">{name}</div>
          <table className="w-full text-sm">
            <tbody>
              {sets.map((s) => (
                <tr key={s.id}>
                  <td className="mono text-zinc-500 py-1 w-8">{s.set_number}</td>
                  <td className="mono">{s.actual_reps || '—'} × {s.actual_kg || '—'} kg {s.rpe && `@ RPE ${s.rpe}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!disabled && (
            <button
              onClick={() => addSet(name, sets.length + 1, { actual_reps: 5, actual_kg: 0 })}
              className="btn-ghost mt-2 text-xs"
            >
              <Plus className="w-3 h-3" /> Add set
            </button>
          )}
        </div>
      ))}
      {!disabled && (
        <div className="flex gap-2 mt-4">
          <input
            value={newName} onChange={(e) => setNewName(e.target.value)}
            placeholder="Exercise name"
            className="input flex-1"
          />
          <button
            disabled={!newName}
            onClick={() => { addSet(newName, 1, { actual_reps: 0, actual_kg: 0 }); setNewName(''); }}
            className="btn-secondary"
          >
            <Plus className="w-4 h-4" /> Add exercise
          </button>
        </div>
      )}
    </Card>
  );
}
