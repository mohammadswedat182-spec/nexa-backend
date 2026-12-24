'use client';

import { useEffect, useState } from 'react';

export default function VerifyEmailPage() {
  const [message, setMessage] = useState('جارٍ التحقق من الرابط…');
  const [error, setError] = useState(false);
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) { setMessage('رابط التحقق غير مكتمل.'); setError(true); return; }
    fetch('/api/backend/auth/verify-email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async response => { const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.message || 'تعذر التحقق من البريد'); setMessage('تم تأكيد بريدك الإلكتروني. يمكنك الآن تسجيل الدخول.'); })
      .catch(err => { setMessage(err instanceof Error ? err.message : 'انتهت صلاحية الرابط أو أنه غير صالح.'); setError(true); });
  }, []);
  return <main className="auth-shell"><section className="auth-card"><div className="brand auth-brand"><span className="brand-mark">N</span>Nexa</div><h1>تأكيد البريد الإلكتروني</h1><p className={error ? 'error' : 'muted'}>{message}</p><a className="text-button" href="/">العودة لتسجيل الدخول</a></section></main>;
}
