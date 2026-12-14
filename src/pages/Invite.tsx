import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { useAuth } from '../contexts/AuthContext';
import { systemAuthService } from '../services/systemAuthService';
import { Spinner } from '@/components/dashboard';

type InviteInfo = { name: string | null; email: string | null; role: string };

const apiMessage = (err: unknown) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(message) ? message.join(' — ') : message || '';
};

/**
 * A new team member opens their invite link here, picks a password and is
 * signed in. The link works once and for 7 days.
 */
const Invite = () => {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { signInWithTokens } = useAuth();
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [linkError, setLinkError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    systemAuthService
      .inviteInfo(token)
      .then((data) => !cancelled && setInfo(data))
      .catch((err) => !cancelled && setLinkError(apiMessage(err) || 'رابط الدعوة غير صالح.'));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 6) return setError('كلمة المرور 6 أحرف على الأقل.');
    if (password !== confirm) return setError('كلمة المرور وتأكيدها غير متطابقتين.');
    setSaving(true);
    try {
      const response = await systemAuthService.acceptInvite(token, password);
      if (!response.token || !signInWithTokens(response.token, response.refreshToken)) {
        navigate('/login', { replace: true });
        return;
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(apiMessage(err) || 'تعذّر حفظ كلمة المرور. حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'h-10 w-full rounded-xl border border-zinc-200 bg-white pr-11 pl-4 text-sm text-zinc-900 outline-none transition focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100';

  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 p-4" dir="rtl">
      <div className="page-enter relative w-full max-w-sm rounded-3xl border border-zinc-200/80 bg-white p-8 shadow-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-ink p-3">
            <BrandLogo variant="mark" imageClassName="h-full w-full brightness-0 invert" />
          </div>
          {linkError ? (
            <>
              <h1 className="text-xl font-semibold tracking-tight text-ink">الرابط لا يعمل</h1>
              <p className="mt-2 text-sm leading-6 text-zinc-500">{linkError}</p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                {info?.name ? `أهلاً ${info.name}` : 'أهلاً بك في فريق ميل'}
              </h1>
              <p className="mt-1 text-sm text-zinc-500">اختر كلمة مرور للدخول إلى لوحة إدارة ميل</p>
            </>
          )}
        </div>

        {linkError ? (
          <Link
            to="/login"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-zinc-200 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
          >
            تسجيل الدخول
          </Link>
        ) : !info ? (
          <div className="flex justify-center py-6 text-zinc-400">
            <Spinner className="h-5 w-5" />
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-right">
              <span className="mb-1.5 block text-xs font-medium text-zinc-600">البريد الإلكتروني (للدخول)</span>
              <div className="relative">
                <Mail className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input value={info.email ?? ''} readOnly dir="ltr" className={`${inputClass} bg-zinc-50 text-left text-zinc-600`} />
              </div>
            </label>

            <label className="block text-right">
              <span className="mb-1.5 block text-xs font-medium text-zinc-600">كلمة المرور</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="6 أحرف على الأقل"
                  className={`${inputClass} pl-12`}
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

            <label className="block text-right">
              <span className="mb-1.5 block text-xs font-medium text-zinc-600">تأكيد كلمة المرور</span>
              <div className="relative">
                <Lock className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  className={inputClass}
                />
              </div>
            </label>

            {error && (
              <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-medium text-white transition hover:bg-ink/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && <Spinner />}
              حفظ والدخول
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default Invite;
