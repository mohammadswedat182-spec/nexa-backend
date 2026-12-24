'use client';

import DatabasePanel from './database-panel';
import StoragePanel from './storage-panel';
import MembersPanel from './members-panel';
import AuditPanel from './audit-panel';
import UsagePanel from './usage-panel';
import PlansPanel from './plans-panel';

import { FormEvent, useCallback, useEffect, useState } from 'react';

type User = { id: string; email: string };
type Project = { id: string; name: string; slug: string; description?: string | null; createdAt: string };
type ApiKey = { id: string; name: string; prefix: string; lastUsedAt?: string | null; expiresAt?: string | null; revokedAt?: string | null; createdAt: string };
type IssuedKey = ApiKey & { secret: string; warning: string };

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`/api/backend/${path}`, { ...init, credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? 'حدث خطأ في الاتصال بالخادم');
  return data;
}

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [canManageKeys, setCanManageKeys] = useState(false);
  const [issuedKey, setIssuedKey] = useState<IssuedKey | null>(null);
  const [keyName, setKeyName] = useState('Default key');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [projectName, setProjectName] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [busy, setBusy] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [verificationPending, setVerificationPending] = useState(false);

  const loadProjects = useCallback(async () => {
    const items: Project[] = await api('projects');
    setProjects(items);
    setSelectedProjectId(current => current && items.some(p => p.id === current) ? current : (items[0]?.id ?? ''));
  }, []);

  const loadKeys = useCallback(async (projectId: string) => {
    if (!projectId) { setKeys([]); return; }
    const items = await api(`projects/${encodeURIComponent(projectId)}/keys`);
    setKeys(items);
  }, []);

  useEffect(() => {
    const requestedMode = new URLSearchParams(window.location.search).get('mode');
    if (requestedMode === 'register' || requestedMode === 'login') setMode(requestedMode);
  }, []);

  useEffect(() => {
    api('auth/me').then(async (account) => { setUser(account); await loadProjects(); }).catch(() => setUser(null));
  }, [loadProjects]);

  useEffect(() => {
    let active = true;
    setCanManageKeys(false);
    setKeys([]);
    if (user && selectedProjectId) {
      api(`projects/${encodeURIComponent(selectedProjectId)}/members`).then((members: { email: string; role: string }[]) => {
        if (!active) return;
        const own = members.find(member => member.email.toLowerCase() === user.email.toLowerCase());
        const owner = own?.role === 'OWNER';
        setCanManageKeys(owner);
        if (owner) loadKeys(selectedProjectId).catch(err => setError(err instanceof Error ? err.message : 'تعذر تحميل المفاتيح'));
      }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'تعذر التحقق من صلاحيات المشروع'); });
    }
    return () => { active = false; };
  }, [user, selectedProjectId, loadKeys]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api(`auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) });
      setPassword('');
      if (mode === 'register' && result.verificationRequired) { setVerificationPending(true); setNotice('تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتفعيل الحساب قبل تسجيل الدخول.'); return; }
      setUser(result.user); await loadProjects();
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول'); }
    finally { setBusy(false); }
  }

  async function resendVerification() {
    setBusy(true); setError(''); setNotice('');
    try {
      await api('auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) });
      setNotice('إذا كان الحساب يحتاج إلى تأكيد، فستصلك رسالة جديدة على بريدك.');
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر إرسال رسالة التأكيد'); }
    finally { setBusy(false); }
  }

  async function createProject(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const slug = projectName.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    if (slug.length < 2) { setError('اكتب اسماً يحتوي على حرفين إنجليزيين أو رقمين على الأقل.'); setBusy(false); return; }
    try {
      const created: Project = await api('projects', { method: 'POST', body: JSON.stringify({ name: projectName.trim(), slug }) });
      setProjectName(''); await loadProjects(); setSelectedProjectId(created.id); setNotice('تم إنشاء المشروع.');
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر إنشاء المشروع'); }
    finally { setBusy(false); }
  }

  async function createKey(event: FormEvent) {
    event.preventDefault(); if (!selectedProjectId) return;
    setKeyBusy(true); setError(''); setNotice(''); setIssuedKey(null);
    try {
      const created: IssuedKey = await api(`projects/${encodeURIComponent(selectedProjectId)}/keys`, {
        method: 'POST', body: JSON.stringify({ name: keyName.trim() || 'Default key' }),
      });
      setIssuedKey(created); setKeyName(''); await loadKeys(selectedProjectId);
      setNotice('تم إصدار المفتاح. انسخه الآن؛ لن يظهر مرة أخرى.');
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر إصدار المفتاح'); }
    finally { setKeyBusy(false); }
  }

  async function revokeKey(keyId: string) {
    if (!selectedProjectId || !window.confirm('هل تريد إلغاء هذا المفتاح؟ لن تتمكن التطبيقات التي تستخدمه من الاتصال بعد ذلك.')) return;
    setKeyBusy(true); setError(''); setNotice('');
    try {
      await api(`projects/${encodeURIComponent(selectedProjectId)}/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' });
      await loadKeys(selectedProjectId); setNotice('تم إلغاء المفتاح.');
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر إلغاء المفتاح'); }
    finally { setKeyBusy(false); }
  }

  async function copySecret() {
    if (!issuedKey) return;
    try { await navigator.clipboard.writeText(issuedKey.secret); setNotice('تم نسخ المفتاح. احتفظ به في مكان آمن.'); }
    catch { setNotice('تعذر النسخ تلقائياً؛ حدّد المفتاح وانسخه يدوياً.'); }
  }

  async function logout() {
    setBusy(true);
    try { await api('auth/logout', { method: 'POST', body: '{}' }); } finally {
      setUser(null); setProjects([]); setKeys([]); setSelectedProjectId(''); setIssuedKey(null); setBusy(false);
    }
  }

  if (!user) return <main className="auth-shell"><section className="auth-card">
    <div className="brand auth-brand"><span className="brand-mark">N</span>Nexa</div>
    <p className="eyebrow">NEXA BACKEND CONSOLE</p><h1>{mode === 'register' ? 'أنشئ حسابك' : 'مرحباً بعودتك'}</h1>
    <p className="muted">سجّل الدخول لإدارة مشاريع تطبيقاتك.</p>
    <form onSubmit={submitAuth} className="auth-form">
      <label>البريد الإلكتروني<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>كلمة المرور<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="error">{error}</p>}
      {notice && <p className="success">{notice}</p>}
      <button disabled={busy}>{busy ? 'جارٍ التنفيذ…' : mode === 'register' ? 'إنشاء حساب' : 'تسجيل الدخول'}</button>
    </form>
    {verificationPending && <button type="button" className="text-button" disabled={busy} onClick={resendVerification}>إعادة إرسال رسالة التأكيد</button>}
    {mode === 'login' && <a className="text-button" href="/forgot-password">نسيت كلمة المرور؟</a>}
    <button className="text-button" onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); window.history.replaceState({}, '', mode === 'register' ? '/?mode=login' : '/?mode=register'); setError(''); setNotice(''); }}>
      {mode === 'register' ? 'لديك حساب؟ تسجيل الدخول' : 'ليس لديك حساب؟ أنشئ حساباً'}
    </button>
    <p className="auth-foot">لا تشارك كلمة مرورك مع أي شخص.</p>
  </section></main>;

  return <main className="shell" dir="rtl"><aside className="sidebar"><div className="brand"><span className="brand-mark">N</span>Nexa</div>
    <p className="nav-label">مساحة العمل</p><a className="nav-item active" href="#overview">نظرة عامة</a><a className="nav-item" href="#projects">المشاريع</a><a className="nav-item" href="#api-keys">مفاتيح API</a>
    <div className="sidebar-bottom">Nexa Backend · v0.3.0</div></aside>
    <section className="content"><header className="topbar"><span>مساحة العمل / الرئيسية</span><div className="account"><span>{user.email}</span><button className="logout" disabled={busy} onClick={logout}>تسجيل الخروج</button></div></header>
      <div className="intro" id="overview"><p className="eyebrow">لوحة تحكم Nexa</p><h1>أهلاً بك في مساحة عملك.</h1><p className="subheading">أنشئ مشاريعك وأدر مفاتيح الاتصال بخدمات الـ Backend.</p></div>
      <section className="project-card"><div><p className="eyebrow">حسابك</p><h2>{user.email}</h2><p className="muted">المشاريع ومفاتيح API مرتبطة بحسابك فقط.</p></div><span className="tag">حساب نشط</span></section>
      <div className="section-heading" id="projects"><div><p className="eyebrow">مساحة العمل</p><h2>مشاريعك</h2></div><span className="muted">{projects.length} مشروع</span></div>
      <form className="create-project" onSubmit={createProject}><input aria-label="اسم المشروع" placeholder="اسم المشروع الجديد" minLength={2} maxLength={80} required value={projectName} onChange={e => setProjectName(e.target.value)} /><button disabled={busy}>إنشاء مشروع</button></form>
      <div className="project-list">{projects.map(project => <article className={`service-card project-item ${selectedProjectId === project.id ? 'selected-project' : ''}`} key={project.id}>
        <div className="project-icon">P</div><div className="project-info"><h3>{project.name}</h3><p>{project.slug} · أُنشئ {new Date(project.createdAt).toLocaleDateString('ar')}</p></div>
        <button className="select-project" onClick={() => { setSelectedProjectId(project.id); setIssuedKey(null); }}>إدارة المشروع</button>
      </article>)}
        {projects.length === 0 && <div className="empty-state">لا توجد مشاريع بعد. أنشئ مشروعك الأول من الأعلى.</div>}</div>

      <div className="section-heading" id="api-keys"><div><p className="eyebrow">الأمان والاتصال</p><h2>مفاتيح API</h2></div><span className="muted">{keys.length} مفتاح</span></div>
      {selectedProjectId && canManageKeys ? <section className="keys-panel">
        <div className="keys-panel-head"><div><h3>{projects.find(p => p.id === selectedProjectId)?.name ?? 'المشروع المحدد'}</h3><p>أنشئ مفاتيح وصول لهذا المشروع وألغِ المفاتيح غير المستخدمة.</p></div>
          <span className="tag">مشروع محدد</span></div>
        <form className="create-project key-create" onSubmit={createKey}><input aria-label="اسم المفتاح" placeholder="اسم المفتاح، مثلاً Android production" maxLength={80} value={keyName} onChange={e => setKeyName(e.target.value)} /><button disabled={keyBusy}>{keyBusy ? 'جارٍ التنفيذ…' : 'إصدار مفتاح'}</button></form>
        {issuedKey && <div className="issued-key"><strong>انسخ المفتاح الآن</strong><p>لن نعرض السر مرة أخرى بعد مغادرة هذه الصفحة.</p><code>{issuedKey.secret}</code><button onClick={copySecret}>نسخ المفتاح</button></div>}
        <div className="key-list">{keys.map(key => <article className="key-row" key={key.id}><div><strong>{key.name}</strong><p><code>{key.prefix}••••••••</code> · أُنشئ {new Date(key.createdAt).toLocaleDateString('ar')}</p></div>
          {key.revokedAt ? <span className="revoked">ملغى</span> : <button className="revoke-button" disabled={keyBusy} onClick={() => revokeKey(key.id)}>إلغاء المفتاح</button>}</article>)}
          {keys.length === 0 && <div className="empty-state">لا توجد مفاتيح لهذا المشروع بعد.</div>}</div>
      </section> : <div className="empty-state">{selectedProjectId ? 'إدارة مفاتيح API متاحة لمالك المشروع فقط.' : 'أنشئ مشروعاً أو اختر مشروعاً لعرض مفاتيح API الخاصة به.'}</div>}
      {error && <p className="error">{error}</p>}{notice && <p className="success">{notice}</p>}
      {selectedProjectId ? <><div className="section-heading"><div><p className="eyebrow">الخطط</p><h2>الخطة والاشتراك</h2></div></div><PlansPanel projectId={selectedProjectId} userEmail={user.email} /><div className="section-heading"><div><p className="eyebrow">الاستخدام</p><h2>استهلاك موارد المشروع</h2></div></div><UsagePanel projectId={selectedProjectId} userEmail={user.email} /><div className="section-heading"><div><p className="eyebrow">الفريق</p><h2>إدارة أعضاء المشروع</h2></div></div><MembersPanel projectId={selectedProjectId} userEmail={user.email} /><div className="section-heading"><div><p className="eyebrow">قاعدة البيانات</p><h2>إدارة البيانات</h2></div></div><DatabasePanel projectId={selectedProjectId} /><div className="section-heading"><div><p className="eyebrow">الملفات والوسائط</p><h2>Storage</h2></div></div><StoragePanel projectId={selectedProjectId} /><div className="section-heading"><div><p className="eyebrow">المراجعة والأمان</p><h2>سجل النشاط</h2></div></div><AuditPanel projectId={selectedProjectId} /></> : null}
      <div className="section-heading"><div><p className="eyebrow">خدمات المنصة</p><h2>قيد التطوير</h2></div></div>
      <div className="service-grid">{[{name:'Realtime',detail:'الأحداث والاشتراكات المباشرة'},{name:'Functions',detail:'وظائف الخادم المخصصة'},{name:'Analytics',detail:'إحصاءات استخدام المشاريع'}].map(item => <article className="service-card" key={item.name}><div className="service-icon">{item.name[0]}</div><h3>{item.name}</h3><p>{item.detail}</p><span className="coming">قيد التطوير</span></article>)}</div>
      <footer>Nexa Backend · لوحة ويب تجريبية</footer>
    </section></main>;
}
