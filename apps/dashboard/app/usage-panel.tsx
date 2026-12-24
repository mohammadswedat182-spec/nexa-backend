'use client';

import { FormEvent, useEffect, useState } from 'react';

type Usage = {
  projectId: string;
  measuredAt: string;
  database: { documents: number; collections: number; limit: number };
  storage: { files: number; bytes: number; maxFiles: number; maxBytes: number };
  collaboration: { members: number };
  apiKeys: { active: number };
};

type Member = { email: string; role: string };

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + ' بايت';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' كيلوبايت';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' ميجابايت';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' جيجابايت';
}

export default function UsagePanel({ projectId, userEmail }: { projectId: string; userEmail: string }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [canEditLimits, setCanEditLimits] = useState(false);
  const [canViewUsage, setCanViewUsage] = useState(false);
  const [maxDocuments, setMaxDocuments] = useState('');
  const [maxStorageBytes, setMaxStorageBytes] = useState('');
  const [maxStorageFiles, setMaxStorageFiles] = useState('');

  async function loadUsage() {
    const response = await fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/usage', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'تعذر تحميل إحصائيات الاستخدام');
    setUsage(data as Usage);
    setMaxDocuments(String(data.database.limit));
    setMaxStorageBytes(String(data.storage.maxBytes));
    setMaxStorageFiles(String(data.storage.maxFiles));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setUsage(null);
    setCanViewUsage(false);
    setCanEditLimits(false);
    setMaxDocuments('');
    setMaxStorageBytes('');
    setMaxStorageFiles('');
    fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/members', { credentials: 'same-origin' })
      .then(async response => {
        const members = await response.json().catch(() => []);
        if (!response.ok) throw new Error(members.message || 'تعذر تحميل أعضاء المشروع');
        const current = Array.isArray(members) ? members.find((member: Member) => member.email?.toLowerCase() === userEmail.toLowerCase()) : null;
        if (!active) return;
        const manager = current?.role === 'OWNER' || current?.role === 'ADMIN';
        setCanViewUsage(manager);
        setCanEditLimits(current?.role === 'OWNER');
        if (!manager) return;
        const usageResponse = await fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/usage', { credentials: 'same-origin' });
        const usageData = await usageResponse.json().catch(() => ({}));
        if (!usageResponse.ok) throw new Error(usageData.message || 'تعذر تحميل إحصائيات الاستخدام');
        if (active) {
          setUsage(usageData as Usage);
          setMaxDocuments(String(usageData.database.limit));
          setMaxStorageBytes(String(usageData.storage.maxBytes));
          setMaxStorageFiles(String(usageData.storage.maxFiles));
        }
      }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'تعذر تحميل الإحصائيات'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId, userEmail]);

  async function saveLimits(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = {
        maxDocuments: Number(maxDocuments),
        maxStorageBytes: Number(maxStorageBytes),
        maxStorageFiles: Number(maxStorageFiles),
      };
      if (!Number.isSafeInteger(body.maxDocuments) || body.maxDocuments < 1 ||
          !Number.isSafeInteger(body.maxStorageBytes) || body.maxStorageBytes < 1 ||
          !Number.isSafeInteger(body.maxStorageFiles) || body.maxStorageFiles < 1) {
        throw new Error('أدخل حدوداً صحيحة أكبر من صفر.');
      }
      const response = await fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/limits', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'تعذر حفظ حدود الاستخدام');
      await loadUsage();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ حدود الاستخدام');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="empty-state">جارٍ تحميل إحصائيات الاستخدام…</div>;
  if (error && !usage) return <div className="empty-state">{error}</div>;
  if (!canViewUsage) return <div className="empty-state">إحصائيات الاستخدام متاحة لمالك المشروع والمسؤولين فقط.</div>;
  if (!usage) return null;

  const metrics = [
    { label: 'المستندات', value: usage.database.documents.toLocaleString('ar'), detail: usage.database.collections.toLocaleString('ar') + ' مجموعة', used: usage.database.documents, limit: usage.database.limit },
    { label: 'مساحة التخزين', value: formatBytes(usage.storage.bytes), detail: usage.storage.files.toLocaleString('ar') + ' من ' + usage.storage.maxFiles.toLocaleString('ar') + ' ملف', used: usage.storage.bytes, limit: usage.storage.maxBytes },
    { label: 'أعضاء المشروع', value: usage.collaboration.members.toLocaleString('ar'), detail: 'لا يشمل مالك المشروع' },
    { label: 'مفاتيح API النشطة', value: usage.apiKeys.active.toLocaleString('ar'), detail: 'المفاتيح غير الملغاة وغير المنتهية' },
  ];

  return <div>
    <section className="service-grid" aria-label="إحصائيات استخدام المشروع">
      {metrics.map(metric => <article className="service-card" key={metric.label}>
        <p className="muted">{metric.label}</p><h3>{metric.value}</h3><p>{metric.detail}</p>
        {metric.limit !== undefined && <>
          <p className="muted">الحد: {metric.label === 'مساحة التخزين' ? formatBytes(metric.limit) : metric.limit.toLocaleString('ar')}</p>
          <div role="progressbar" aria-label={'استهلاك ' + metric.label} aria-valuemin={0} aria-valuemax={metric.limit} aria-valuenow={metric.used} style={{ height: 8, background: 'var(--border, #e5e7eb)', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: Math.min(100, metric.limit > 0 ? metric.used / metric.limit * 100 : 0) + '%', background: '#16a34a' }} />
          </div>
        </>}
      </article>)}
    </section>
    {canEditLimits && <form className="keys-panel" onSubmit={saveLimits} style={{ marginTop: 16 }}>
      <h3>إعداد حدود المشروع</h3>
      <p className="muted">تغيير الحدود متاح لمالك المشروع. خفض الحد إلى أقل من الاستهلاك الحالي يمنع عمليات الكتابة الجديدة حتى ينخفض الاستهلاك.</p>
      <label>الحد الأقصى للمستندات<input type="number" min="1" max="1000000" required value={maxDocuments} onChange={event => setMaxDocuments(event.target.value)} /></label>
      <label>حد التخزين بالبايت<input type="number" min="1" max="2147483647" required value={maxStorageBytes} onChange={event => setMaxStorageBytes(event.target.value)} /></label>
      <label>الحد الأقصى لعدد الملفات<input type="number" min="1" max="100000" required value={maxStorageFiles} onChange={event => setMaxStorageFiles(event.target.value)} /></label>
      <button disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ حدود الاستخدام'}</button>
    </form>}
    {error && <p className="error">{error}</p>}
    <p className="muted">آخر قياس: {new Date(usage.measuredAt).toLocaleString('ar')}</p>
  </div>;
}
