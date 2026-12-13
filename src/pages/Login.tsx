import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useAuth, type UserRole } from '../contexts/AuthContext';
import BrandLogo from '../components/BrandLogo';

const homeForRole = (role: UserRole) => {
  if (role === 'developer') return '/dashboard/developer';
  if (role === 'support') return '/dashboard/support';
  if (role === 'accountant') return '/dashboard/partners';
  return '/dashboard';
};

const Login = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('يرجى إدخال البريد الإلكتروني وكلمة المرور');
      return;
    }

    setLoading(true);
    try {
      const loggedInUser = await login(email, password);
      if (loggedInUser) {
        navigate(homeForRole(loggedInUser.role), { replace: true });
      } else {
        setError('بيانات الدخول غير صحيحة');
      }
    } catch (err) {
      setError(`حدث خطأ أثناء تسجيل الدخول: ${err}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 p-4" dir="rtl">

      <div className="page-enter relative w-full max-w-sm rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink p-3">
            <BrandLogo variant="mark" imageClassName="h-full w-full brightness-0 invert" />
          </div>
                    <h1 className="text-xl font-semibold tracking-tight text-ink">تسجيل الدخول</h1>
          <p className="mt-1 text-sm text-zinc-500">ادخل إلى لوحة إدارة mel.iq</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-right">
            <span className="mb-1.5 block text-xs font-medium text-zinc-600">البريد الإلكتروني</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@mel.com"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-white pr-11 pl-4 text-sm text-zinc-900 outline-none transition focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
              />
            </div>
          </label>

          <label className="block text-right">
            <span className="mb-1.5 block text-xs font-medium text-zinc-600">كلمة المرور</span>
            <div className="relative">
              <Lock className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-white pr-11 pl-12 text-sm text-zinc-900 outline-none transition focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600"
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {error && (
            <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-ink text-sm font-medium text-white transition hover:bg-ink/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
