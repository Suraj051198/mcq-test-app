import { Card, Logo } from './ui';

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-linear-to-b from-indigo-50 to-slate-50 px-4 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <Logo className="size-11" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>
      <Card className="w-full max-w-sm p-6 sm:p-8">{children}</Card>
      {footer && <div className="mt-6 text-center text-sm text-slate-600">{footer}</div>}
    </div>
  );
}
