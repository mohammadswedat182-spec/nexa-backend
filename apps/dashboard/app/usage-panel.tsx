'use client';

import { useEffect, useState } from 'react';

type Usage = {
  projectId: string;
  measuredAt: string;
  database: { documents: number; collections: number; limit: number };
  storage: { files: number; bytes: number; maxFiles: number; maxBytes: number };
  collaboration: { members: number };
  apiKeys: { active: number };
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + ' بايت';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' كيلوبايت';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' ميجابايت';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' جيجابايت';
}

export default function UsagePanel({ projectId }: { projectId: string }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/usage', {
      credentials: 'same-origin',
    }).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'تعذر تحميل إحصائيات الاستخدام');
      return data as Usage;
    }).then(data => { if (active) setUsage(data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'تعذر تحميل الإحصائيات'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  if (loading) return <div className="empty-state">جارٍ تحميل إحصائيات الاستخدام…</div>;
  if (error) return <div className="empty-state">{error}</div>;
  if (!usage) return null;

  const metrics = [
    { label: 'المستندات', value: usage.database.documents.toLocaleString('ar'), detail: usage.database.collections.toLocaleString('ar') + ' مجموعة', used: usage.database.documents, limit: usage.database.limit },
    { label: 'مساحة التخزين', value: formatBytes(usage.storage.bytes), detail: usage.storage.files.toLocaleString('ar') + ' من ' + usage.storage.maxFiles.toLocaleString('ar') + ' ملف', used: usage.storage.bytes, limit: usage.storage.maxBytes },
    { label: 'أعضاء المشروع', value: usage.collaboration.members.toLocaleString('ar'), detail: 'لا يشمل مالك المشروع' },
    { label: 'مفاتيح API النشطة', value: usage.apiKeys.active.toLocaleString('ar'), detail: 'المفاتيح غير الملغاة وغير المنتهية' },
  ];

  return <section className="service-grid" aria-label="إحصائيات استخدام المشروع">
    {metrics.map(metric => <article className="service-card" key={metric.label}>
      <p className="muted">{metric.label}</p><h3>{metric.value}</h3><p>{metric.detail}</p>
      {metric.limit !== undefined && <>
        <p className="muted">الحد: {metric.label === 'مساحة التخزين' ? formatBytes(metric.limit) : metric.limit.toLocaleString('ar')}</p>
        <div role="progressbar" aria-label={'استهلاك ' + metric.label} aria-valuemin={0} aria-valuemax={metric.limit} aria-valuenow={metric.used} style={{ height: 8, background: 'var(--border, #e5e7eb)', borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: Math.min(100, metric.limit > 0 ? metric.used / metric.limit * 100 : 0) + '%', background: '#16a34a' }} />
        </div>
      </>}
    </article>)}
    <p className="muted">آخر قياس: {new Date(usage.measuredAt).toLocaleString('ar')}</p>
  </section>;
}
