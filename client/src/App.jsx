import { Route, Routes } from 'react-router';
import Layout from './components/Layout';
import { GuestOnly, HomeRedirect, RequireAuth } from './components/Routing';
import Admin from './pages/Admin';
import Dashboard from './pages/Dashboard';
import History from './pages/History';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Result from './pages/Result';
import Signup from './pages/Signup';
import Test from './pages/Test';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />

      <Route element={<RequireAuth role="student"><Layout /></RequireAuth>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/test" element={<Test />} />
        <Route path="/result/:id" element={<Result />} />
        <Route path="/history" element={<History />} />
      </Route>

      <Route element={<RequireAuth role="admin"><Layout /></RequireAuth>}>
        <Route path="/admin" element={<Admin />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
