'use client';

import { FormEvent, useState } from 'react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(false); setMessage('');
    try {
      const response = await fetch('/api/backend/auth/forgot-password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'تعذر إرسال الطلب');
      setMessage('إذا كان البريد مرتبطاً بحساب، فستصلك رسالة تتضمن رابط إعادة التعيين.');
    } catch (err) { setError(true); setMessage(err instanceof Error ? err.message : 'تعذر إرسال الطلب'); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell"><section className="auth-card"><div className="brand auth-brand"><span className="brand-mark">N</span>Nexa</div><h1>نسيت كلمة المرور؟</h1><p className="muted">أدخل بريد حسابك لإرسال رابط إعادة التعيين.</p><form className="auth-form" onSubmit={submit}><label>البريد الإلكتروني<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><button disabled={busy}>{busy ? 'جارٍ الإرسال…' : 'إرسال رابط الاستعادة'}</button></form>{message && <p className={error ? 'error' : 'success'}>{message}</p>}<a className="text-button" href="/">العودة لتسجيل الدخول</a></section></main>;
}
