'use client';

import { useEffect, useState } from 'react';

type Usage = {
  projectId: string;
  measuredAt: string;
  database: { documents: number; collections: number };
  storage: { files: number; bytes: number };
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
    { label: 'المستندات', value: usage.database.documents.toLocaleString('ar'), detail: usage.database.collections.toLocaleString('ar') + ' مجموعة' },
    { label: 'التخزين المستخدم', value: formatBytes(usage.storage.bytes), detail: usage.storage.files.toLocaleString('ar') + ' ملف' },
    { label: 'أعضاء المشروع', value: usage.collaboration.members.toLocaleString('ar'), detail: 'لا يشمل مالك المشروع' },
    { label: 'مفاتيح API النشطة', value: usage.apiKeys.active.toLocaleString('ar'), detail: 'المفاتيح غير الملغاة وغير المنتهية' },
  ];

  return <section className="service-grid" aria-label="إحصائيات استخدام المشروع">
    {metrics.map(metric => <article className="service-card" key={metric.label}>
      <p className="muted">{metric.label}</p><h3>{metric.value}</h3><p>{metric.detail}</p>
    </article>)}
    <p className="muted">آخر قياس: {new Date(usage.measuredAt).toLocaleString('ar')}</p>
  </section>;
}
