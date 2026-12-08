import { Link } from 'react-router';
import { buttonClass } from '../components/ui';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-indigo-600">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600">The page you're looking for doesn't exist.</p>
      <Link to="/" className={buttonClass('primary', 'mt-6')}>
        Go home
      </Link>
    </div>
  );
}
