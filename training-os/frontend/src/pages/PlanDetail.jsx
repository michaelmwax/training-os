import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Archive, ChevronRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { phaseLabel } from '../lib/utils.js';
import { PageHeader, Card, Spinner } from '../components/ui.jsx';

export default function PlanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);

  useEffect(() => {
    api.get(`/plans/${id}`).then(setPlan);
  }, [id]);

  async function startSession() {
    const s = await api.post('/sessions/start', { plan_id: id });
    navigate(`/session?id=${s.id}`);
  }

  async function archive() {
    await api.post(`/plans/${id}/archive`, {});
    navigate('/plans');
  }

  if (!plan) return <div className="flex items-center gap-2 text-zinc-500"><Spinner /> Loading…</div>;

  return (
    <div>
      <Link to="/plans" className="btn-ghost mb-4 inline-flex">
        <ArrowLeft className="w-4 h-4" /> Back to plans
      </Link>

      <PageHeader
        title={plan.name}
        subtitle={
          <span className="flex items-center gap-2 text-sm">
            <span className="chip">{plan.source}</span>
            {plan.phase && <span className="chip-accent">Phase {plan.phase} · {phaseLabel(plan.phase)}</span>}
            {plan.weeks && <span className="text-zinc-500">{plan.weeks} weeks</span>}
          </span>
        }
        actions={
          <>
            {plan.is_active && (
              <button onClick={archive} className="btn-secondary">
                <Archive className="w-4 h-4" /> Archive
              </button>
            )}
            <button onClick={startSession} className="btn-primary">
              <Play className="w-4 h-4" /> Start session
            </button>
          </>
        }
      />

      <div className="space-y-4">
        {plan.blocks?.map((b) => (
          <Card key={b.id} padded={false}>
            <div className="bg-zinc-900/60 px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold">Block {b.letter}</span>
                <span className="chip text-[10px]">{b.pairing}</span>
              </div>
              <span className="text-xs text-zinc-500 mono">{b.exercises.length} exercises</span>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-zinc-950/50">
                <tr className="text-[10px] uppercase tracking-wider text-zinc-500">
                  <th className="text-left px-5 py-2 font-medium w-12">Slot</th>
                  <th className="text-left px-4 py-2 font-medium">Exercise</th>
                  <th className="text-center px-3 py-2 font-medium w-14">Sets</th>
                  <th className="text-center px-3 py-2 font-medium w-16">Reps</th>
                  <th className="text-center px-3 py-2 font-medium w-16">Tempo</th>
                  <th className="text-center px-3 py-2 font-medium w-14">Rest</th>
                  <th className="text-center px-3 py-2 font-medium w-14">RPE</th>
                  <th className="text-center px-3 py-2 font-medium w-20">Equip</th>
                </tr>
              </thead>
              <tbody>
                {b.exercises.map((ex) => (
                  <tr key={ex.id} className="border-t border-zinc-900">
                    <td className="px-5 py-3 mono text-zinc-400">{ex.slot_label}</td>
                    <td className="px-4 py-3">
                      <div>{ex.name}</div>
                      {ex.cues && <div className="text-[11px] text-zinc-500 mt-0.5">{ex.cues}</div>}
                    </td>
                    <td className="text-center mono text-zinc-300">{ex.prescribed_sets}</td>
                    <td className="text-center mono text-zinc-300">{ex.prescribed_reps}</td>
                    <td className="text-center mono text-zinc-300">{ex.tempo || '—'}</td>
                    <td className="text-center mono text-zinc-300">{ex.rest_seconds ? `${ex.rest_seconds}s` : '—'}</td>
                    <td className="text-center mono text-zinc-300">{ex.target_rpe || '—'}</td>
                    <td className="text-center"><span className="chip text-[10px]">{ex.equipment || '—'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ))}
      </div>
    </div>
  );
}
