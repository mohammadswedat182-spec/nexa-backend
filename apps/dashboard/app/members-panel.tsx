'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

type Member = { id: string; email: string; role: 'OWNER' | 'ADMIN' | 'MEMBER'; membershipId?: string; createdAt?: string };

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/backend/${path}`, {
    ...init, credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? 'تعذر تنفيذ العملية');
  return data;
}

export default function MembersPanel({ projectId, userEmail }: { projectId: string; userEmail: string }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'MEMBER'>('MEMBER');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!projectId) { setMembers([]); return; }
    setLoading(true); setError('');
    try {
      const result: Member[] = await request(`projects/${encodeURIComponent(projectId)}/members`);
      setMembers(result);
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر تحميل أعضاء المشروع'); }
    finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const currentMember = members.find(member => member.email.toLowerCase() === userEmail.toLowerCase());
  const canManage = currentMember?.role === 'OWNER' || currentMember?.role === 'ADMIN';

  async function add(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await request(`projects/${encodeURIComponent(projectId)}/members`, {
        method: 'POST', body: JSON.stringify({ email: email.trim(), role }),
      });
      setEmail(''); setNotice('تمت إضافة العضو أو تحديث دوره.'); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذرت إضافة العضو'); }
    finally { setSaving(false); }
  }

  async function remove(member: Member) {
    if (!member.membershipId || !window.confirm(`هل تريد إزالة ${member.email} من المشروع؟`)) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request(`projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(member.id)}`, { method: 'DELETE' });
      setNotice('تمت إزالة العضو.'); await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذرت إزالة العضو'); }
    finally { setSaving(false); }
  }

  return <section className="members-panel">
    <div className="members-head"><div><p className="eyebrow">التعاون والصلاحيات</p><h3>أعضاء المشروع</h3><p className="muted">أضف حسابات Nexa المسجلة وحدد مستوى وصولها.</p></div><span className="tag">{members.length} أعضاء</span></div>
    {canManage && <form className="member-add" onSubmit={add}>
      <input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="البريد الإلكتروني لحساب Nexa" aria-label="البريد الإلكتروني للعضو" />
      <select value={role} onChange={event => setRole(event.target.value as 'ADMIN' | 'MEMBER')} aria-label="دور العضو"><option value="MEMBER">عضو</option><option value="ADMIN">مسؤول</option></select>
      <button disabled={saving || !email.trim()}>{saving ? 'جارٍ التنفيذ…' : 'إضافة عضو'}</button>
    </form>}
    {loading && <p className="muted">جارٍ تحميل الأعضاء…</p>}
    <div className="member-list">{members.map(member => <article className="member-row" key={member.id}>
      <div><strong>{member.email}</strong><p>{member.role === 'OWNER' ? 'مالك المشروع' : member.role === 'ADMIN' ? 'مسؤول' : 'عضو'}</p></div>
      {member.membershipId && <button className="revoke-button" disabled={saving} onClick={() => void remove(member)}>إزالة</button>}
    </article>)}</div>
    {error && <p className="error">{error}</p>}{notice && <p className="success">{notice}</p>}
    <p className="database-note">يجب أن يكون الحساب مسجلاً في Nexa مسبقاً. المالك وحده يستطيع إزالة مسؤول أو تعديل إعدادات المشروع ومفاتيح API.</p>
  </section>;
}
