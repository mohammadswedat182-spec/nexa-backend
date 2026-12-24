'use client';

import { useEffect, useState } from 'react';

type Plan = { id: 'FREE' | 'PRO' | 'BUSINESS'; name: string; limits: { documents: number; storageBytes: number; storageFiles: number }; purchasable: boolean };
type ProjectPlan = { projectId: string; currentPlan: string; limits: { documents: number; storageBytes: number; storageFiles: number }; billingStatus: string; canUpgrade: boolean };
type Subscription = { projectId: string; currentPlan: string; billingEnabled: boolean; canManageBilling: boolean; subscription: { status: string; plan: string; provider: string | null; currentPeriodStart: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; canceledAt: string | null; endedAt: string | null }; notice: string };

function bytes(value: number) {
  if (value < 1024 ** 3) return (value / 1024 ** 2).toFixed(0) + ' MB';
  return (value / 1024 ** 3).toFixed(0) + ' GB';
}

export default function PlansPanel({ projectId, userEmail }: { projectId: string; userEmail: string }) {
  const [catalog, setCatalog] = useState<Plan[]>([]);
  const [current, setCurrent] = useState<ProjectPlan | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(''); setCurrent(null); setSubscription(null); setCatalog([]);
    Promise.all([
      fetch('/api/backend/projects/plans/catalog', { credentials: 'same-origin' }),
      fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/plan', { credentials: 'same-origin' }),
      fetch('/api/backend/projects/' + encodeURIComponent(projectId) + '/subscription', { credentials: 'same-origin' }),
    ]).then(async ([catalogResponse, planResponse, subscriptionResponse]) => {
      const catalogData = await catalogResponse.json().catch(() => ({}));
      const planData = await planResponse.json().catch(() => ({}));
      const subscriptionData = await subscriptionResponse.json().catch(() => ({}));
      if (!catalogResponse.ok) throw new Error(catalogData.message || 'تعذر تحميل الخطط');
      if (!planResponse.ok) throw new Error(planData.message || 'تعذر تحميل خطة المشروع');
      if (!subscriptionResponse.ok) throw new Error(subscriptionData.message || 'تعذر تحميل حالة الاشتراك');
      if (active) { setCatalog(catalogData.plans ?? []); setCurrent(planData); setSubscription(subscriptionData); }
    }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'تعذر تحميل الخطط'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  if (loading) return <div className="empty-state">جارٍ تحميل الخطط…</div>;
  if (error) return <div className="empty-state">{error}</div>;
  if (!current || !subscription) return null;

  return <section className="keys-panel">
    <div className="keys-panel-head"><div><h3>الخطة والاشتراك</h3><p>الحساب الحالي: {userEmail}. الترقية والدفع غير مفعّلين حالياً.</p></div><span className="tag">{current.currentPlan}</span></div>
    <div className="service-grid">
      <article className="service-card">
        <p className="muted">حالة الاشتراك</p><h3>{subscription.subscription.status === 'NOT_CONFIGURED' ? 'غير مُعدّ' : subscription.subscription.status}</h3>
        <p>الخطة المسجلة: {subscription.subscription.plan}</p>
        <p>{subscription.subscription.currentPeriodEnd ? 'نهاية الفترة: ' + new Date(subscription.subscription.currentPeriodEnd).toLocaleDateString('ar') : 'لا توجد فترة اشتراك محددة'}</p>
        <span className="coming">{subscription.billingEnabled ? 'الفوترة مفعّلة' : 'الفوترة غير مفعّلة'}</span>
      </article>
    </div>
    <p className="muted">{subscription.notice}</p>
    <div className="service-grid">
      {catalog.map(plan => <article className="service-card" key={plan.id}>
        <p className="muted">{plan.name}</p><h3>{plan.id === current.currentPlan ? 'الخطة الحالية' : 'خطة متاحة مستقبلاً'}</h3>
        <p>{plan.limits.documents.toLocaleString('ar')} مستند</p>
        <p>{bytes(plan.limits.storageBytes)} تخزين</p>
        <p>{plan.limits.storageFiles.toLocaleString('ar')} ملف</p>
        <span className="coming">{plan.purchasable ? 'متاحة للشراء' : 'غير متاحة للشراء'}</span>
      </article>)}
    </div>
    <p className="muted" style={{ marginTop: 14 }}>الحدود الفعلية لهذا المشروع: {current.limits.documents.toLocaleString('ar')} مستند، {bytes(current.limits.storageBytes)}، {current.limits.storageFiles.toLocaleString('ar')} ملف. لا توجد فواتير أو مدفوعات مسجلة.</p>
  </section>;
}
