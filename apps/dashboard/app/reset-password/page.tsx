'use client';

import { FormEvent, useEffect, useState } from 'react';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get('token') || ''); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(false); setMessage('');
    if (password !== confirm) { setError(true); setMessage('كلمتا المرور غير متطابقتين.'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/backend/auth/reset-password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, newPassword: password }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'تعذر تغيير كلمة المرور');
      setMessage('تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.'); setPassword(''); setConfirm('');
    } catch (err) { setError(true); setMessage(err instanceof Error ? err.message : 'تعذر تغيير كلمة المرور'); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell"><section className="auth-card"><div className="brand auth-brand"><span className="brand-mark">N</span>Nexa</div><h1>إعادة تعيين كلمة المرور</h1><form className="auth-form" onSubmit={submit}><label>كلمة المرور الجديدة<input type="password" minLength={8} maxLength={72} required value={password} onChange={e => setPassword(e.target.value)} /></label><label>تأكيد كلمة المرور<input type="password" minLength={8} maxLength={72} required value={confirm} onChange={e => setConfirm(e.target.value)} /></label><button disabled={busy || !token}>{busy ? 'جارٍ الحفظ…' : 'تغيير كلمة المرور'}</button></form>{message && <p className={error ? 'error' : 'success'}>{message}</p>}<a className="text-button" href="/">العودة لتسجيل الدخول</a></section></main>;
}
