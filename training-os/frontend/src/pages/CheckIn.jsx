import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartPulse, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { PageHeader, Card, Flag } from '../components/ui.jsx';

const JOINT_OPTIONS = [
  'lower back', 'shoulder', 'knee', 'elbow', 'wrist', 'hip', 'ankle', 'neck'
];

export default function CheckIn() {
  const navigate = useNavigate();
  const [recovery, setRecovery] = useState(7);
  const [joints, setJoints] = useState([]);
  const [lifeLoad, setLifeLoad] = useState('medium');
  const [motivation, setMotivation] = useState(7);
  const [notes, setNotes] = useState('');
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    api.get('/checkins').then(setHistory).catch(() => {});
  }, []);

  async function submit() {
    await api.post('/checkins', {
      recovery_quality: recovery,
      joint_pain: joints,
      life_load_next_7_days: lifeLoad,
      motivation,
      notes
    });
    setSaved(true);
    setTimeout(() => navigate('/coach'), 800);
  }

  function toggleJoint(j) {
    setJoints((cur) => cur.includes(j) ? cur.filter((x) => x !== j) : [...cur, j]);
  }

  return (
    <div>
      <PageHeader
        title="Check-in"
        subtitle="Every 3rd session. ~30 seconds. Drives the coach's next recommendation."
      />

      {saved && (
        <div className="mb-6"><Flag severity="ok" message="Check-in saved. Opening the coach…" /></div>
      )}

      <Card>
        <div className="space-y-6">
          <Slider
            label="Recovery quality"
            description="How rested do you feel? 1 = wrecked, 10 = fully recovered."
            value={recovery}
            onChange={setRecovery}
          />

          <div>
            <label className="label block mb-2">Joint pain</label>
            <p className="text-xs text-zinc-500 mb-3">Select any joints that hurt. Empty = no issues.</p>
            <div className="flex flex-wrap gap-2">
              {JOINT_OPTIONS.map((j) => (
                <button
                  key={j}
                  onClick={() => toggleJoint(j)}
                  className={`px-3 py-1.5 rounded-md text-sm border transition-colors ${
                    joints.includes(j)
                      ? 'bg-amber-900/30 border-amber-700 text-amber-200'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {j}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label block mb-2">Life load next 7 days</label>
            <p className="text-xs text-zinc-500 mb-3">Travel, launch weeks, family, YPO events — anything taking energy.</p>
            <div className="grid grid-cols-3 gap-2">
              {['low', 'medium', 'high'].map((l) => (
                <button
                  key={l}
                  onClick={() => setLifeLoad(l)}
                  className={`px-4 py-3 rounded-md text-sm border transition-colors ${
                    lifeLoad === l
                      ? 'bg-accent/15 border-accent/50 text-accent'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <Slider
            label="Motivation"
            description="How much do you want to train right now? 1 = dreading it, 10 = can't wait."
            value={motivation}
            onChange={setMotivation}
          />

          <div>
            <label className="label block mb-2">Notes (optional)</label>
            <textarea
              value={notes} onChange={(e) => setNotes(e.target.value)}
              className="input w-full" rows={3}
              placeholder="Traveling to Biarritz 4/26, will likely miss 1-2 sessions"
            />
          </div>

          <button onClick={submit} className="btn-primary w-full justify-center">
            <CheckCircle2 className="w-4 h-4" /> Save check-in
          </button>
        </div>
      </Card>

      {history.length > 0 && (
        <Card className="mt-6">
          <h3 className="label mb-3">Recent check-ins</h3>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-zinc-900">
                <th className="text-left py-2">Date</th>
                <th className="text-center py-2">Recovery</th>
                <th className="text-center py-2">Joints</th>
                <th className="text-center py-2">Life load</th>
                <th className="text-center py-2">Motivation</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 5).map((h) => (
                <tr key={h.id} className="border-b border-zinc-900/60">
                  <td className="py-2 mono text-zinc-400">{new Date(h.collected_at).toLocaleDateString('en-GB')}</td>
                  <td className="text-center mono">{h.recovery_quality}/10</td>
                  <td className="text-center text-xs">{h.joint_pain?.length ? h.joint_pain.join(', ') : '—'}</td>
                  <td className="text-center">{h.life_load_next_7_days}</td>
                  <td className="text-center mono">{h.motivation}/10</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

function Slider({ label, description, value, onChange }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <label className="label">{label}</label>
        <span className="text-2xl font-semibold mono">{value}<span className="text-sm text-zinc-500">/10</span></span>
      </div>
      {description && <p className="text-xs text-zinc-500 mb-3">{description}</p>}
      <input
        type="range" min="1" max="10" value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-lime-500"
      />
      <div className="flex justify-between text-[10px] text-zinc-600 mt-1 mono">
        <span>1</span><span>5</span><span>10</span>
      </div>
    </div>
  );
}
