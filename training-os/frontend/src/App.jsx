import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Plans from './pages/Plans.jsx';
import PlanDetail from './pages/PlanDetail.jsx';
import SessionLogger from './pages/SessionLogger.jsx';
import CheckIn from './pages/CheckIn.jsx';
import Coach from './pages/Coach.jsx';
import Settings from './pages/Settings.jsx';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/plans" element={<Plans />} />
        <Route path="/plans/:id" element={<PlanDetail />} />
        <Route path="/session" element={<SessionLogger />} />
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/coach" element={<Coach />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </Layout>
  );
}
