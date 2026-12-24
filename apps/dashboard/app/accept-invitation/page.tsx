'use client';

import { useEffect, useState } from 'react';

export default function AcceptInvitationPage() {
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('تحقق من تسجيل الدخول لقبول الدعوة.');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get('token') || ''); }, []);
  async function accept() {
    if (!token) { setError(true); setMessage('رابط الدعوة غير مكتمل.'); return; }
    setBusy(true); setError(false);
    try {
      const response = await fetch('/api/backend/projects/invitations/accept', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(response.status === 401 ? 'سجّل الدخول أولاً بالحساب الذي استلم الدعوة.' : data.message || 'تعذر قبول الدعوة');
      setMessage('تم قبول الدعوة وإضافة المشروع إلى حسابك.');
    } catch (err) { setError(true); setMessage(err instanceof Error ? err.message : 'تعذر قبول الدعوة'); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell"><section className="auth-card"><div className="brand auth-brand"><span className="brand-mark">N</span>Nexa</div><h1>قبول دعوة المشروع</h1><p className={error ? 'error' : 'muted'}>{message}</p><button disabled={busy || !token} onClick={() => void accept()}>{busy ? 'جارٍ القبول…' : 'قبول الدعوة'}</button><a className="text-button" href="/">العودة إلى Nexa</a></section></main>;
}
