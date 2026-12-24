'use client';

import { useCallback, useEffect, useState } from 'react';

type Entry = { id: string; actorId: string; action: string; targetType: string; targetId: string | null; createdAt: string };
const labels: Record<string, string> = { 'project.created': 'إنشاء المشروع', 'project.updated': 'تعديل المشروع', 'api_key.created': 'إصدار مفتاح API', 'api_key.revoked': 'إلغاء مفتاح API', 'member.added': 'إضافة عضو', 'member.removed': 'إزالة عضو', 'invitation.sent': 'إرسال دعوة', 'invitation.accepted': 'قبول دعوة' };
export default function AuditPanel({ projectId }: { projectId: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!projectId) { setEntries([]); return; }
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/audit-logs', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => []);
      if (!response.ok) throw new Error(data.message || 'تعذر تحميل سجل النشاط');
      setEntries(data);
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر تحميل سجل النشاط'); }
    finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { void load(); }, [load]);
  return <section className="members-panel"><div className="members-head"><div><p className="eyebrow">الأمان والشفافية</p><h3>سجل نشاط المشروع</h3><p className="muted">آخر 100 عملية إدارية مسجلة.</p></div><button className="select-project" onClick={() => void load()} disabled={loading}>تحديث</button></div>
    {loading && <p className="muted">جارٍ تحميل السجل…</p>}{error && <p className="error">{error}</p>}
    <div className="member-list">{entries.map(entry => <article className="member-row" key={entry.id}><div><strong>{labels[entry.action] || entry.action}</strong><p>{entry.targetType}{entry.targetId ? ' · ' + entry.targetId.slice(0, 10) : ''} · {new Date(entry.createdAt).toLocaleString('ar')}</p></div></article>)}</div>
    {!loading && !error && entries.length === 0 && <div className="empty-state">لا توجد عمليات مسجلة بعد.</div>}
  </section>;
}
