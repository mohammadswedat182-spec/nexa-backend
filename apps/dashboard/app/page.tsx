'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

type User = { id: string; email: string };
type Project = { id: string; name: string; slug: string; description?: string | null; createdAt: string };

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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [projectName, setProjectName] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProjects = useCallback(async () => {
    const items = await api('projects');
    setProjects(items);
  }, []);

  useEffect(() => {
    api('auth/me').then(async (account) => { setUser(account); await loadProjects(); }).catch(() => setUser(null));
  }, [loadProjects]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api(`auth/${mode}`, { method: 'POST', body: JSON.stringify({ email, password }) });
      setUser(result.user); setPassword(''); await loadProjects();
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول'); }
    finally { setBusy(false); }
  }

  async function createProject(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const slug = projectName.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    if (slug.length < 2) { setError('اكتب اسماً يحتوي على حرفين إنجليزيين أو رقمين على الأقل.'); setBusy(false); return; }
    try {
      await api('projects', { method: 'POST', body: JSON.stringify({ name: projectName.trim(), slug }) });
      setProjectName(''); await loadProjects(); setNotice('تم إنشاء المشروع.');
    } catch (err) { setError(err instanceof Error ? err.message : 'تعذر إنشاء المشروع'); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await api('auth/logout', { method: 'POST', body: '{}' }); } finally { setUser(null); setProjects([]); setBusy(false); }
  }

  if (!user) return <main className="auth-shell"><section className="auth-card">
    <div className="brand auth-brand"><span className="brand-mark">N</span>Nexa</div>
    <p className="eyebrow">NEXA BACKEND CONSOLE</p><h1>{mode === 'register' ? 'أنشئ حسابك' : 'مرحباً بعودتك'}</h1>
    <p className="muted">سجّل الدخول لإدارة مشاريع تطبيقاتك.</p>
    <form onSubmit={submitAuth} className="auth-form">
      <label>البريد الإلكتروني<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>كلمة المرور<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="error">{error}</p>}
      <button disabled={busy}>{busy ? 'جارٍ التنفيذ…' : mode === 'register' ? 'إنشاء حساب' : 'تسجيل الدخول'}</button>
    </form>
    <button className="text-button" onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError(''); }}>
      {mode === 'register' ? 'لديك حساب؟ تسجيل الدخول' : 'ليس لديك حساب؟ أنشئ حساباً'}
    </button>
    <p className="auth-foot">لا تشارك كلمة مرورك مع أي شخص.</p>
  </section></main>;

  return <main className="shell" dir="rtl"><aside className="sidebar"><div className="brand"><span className="brand-mark">N</span>Nexa</div>
    <p className="nav-label">مساحة العمل</p><a className="nav-item active" href="#overview">نظرة عامة</a><a className="nav-item" href="#projects">المشاريع</a>
    <div className="sidebar-bottom">Nexa Backend · v0.2.0</div></aside>
    <section className="content"><header className="topbar"><span>مساحة العمل / الرئيسية</span><div className="account"><span>{user.email}</span><button className="logout" disabled={busy} onClick={logout}>تسجيل الخروج</button></div></header>
      <div className="intro" id="overview"><p className="eyebrow">لوحة تحكم Nexa</p><h1>أهلاً بك في مساحة عملك.</h1><p className="subheading">أنشئ مشاريعك وابدأ بإعداد خدمات الـ Backend.</p></div>
      <section className="project-card"><div><p className="eyebrow">حسابك</p><h2>{user.email}</h2><p className="muted">المشاريع المعروضة هنا مرتبطة بحسابك فقط.</p></div><span className="tag">حساب نشط</span></section>
      <div className="section-heading" id="projects"><div><p className="eyebrow">مساحة العمل</p><h2>مشاريعك</h2></div><span className="muted">{projects.length} مشروع</span></div>
      <form className="create-project" onSubmit={createProject}><input aria-label="اسم المشروع" placeholder="اسم المشروع الجديد" minLength={2} maxLength={80} required value={projectName} onChange={e => setProjectName(e.target.value)} /><button disabled={busy}>إنشاء مشروع</button></form>
      {error && <p className="error">{error}</p>}{notice && <p className="success">{notice}</p>}
      <div className="project-list">{projects.map(project => <article className="service-card project-item" key={project.id}><div className="project-icon">P</div><div><h3>{project.name}</h3><p>{project.slug} · أُنشئ {new Date(project.createdAt).toLocaleDateString('ar')}</p></div><span className="coming">جاهز</span></article>)}
        {projects.length === 0 && <div className="empty-state">لا توجد مشاريع بعد. أنشئ مشروعك الأول من الأعلى.</div>}</div>
      <div className="section-heading"><div><p className="eyebrow">خدمات المنصة</p><h2>قريباً</h2></div></div>
      <div className="service-grid">{[{name:'Database',detail:'واجهات البيانات والمخططات'},{name:'Storage',detail:'تخزين الملفات والوسائط'},{name:'Realtime',detail:'الأحداث والاشتراكات المباشرة'},{name:'API Keys',detail:'مفاتيح وصول خاصة بكل مشروع'}].map(item => <article className="service-card" key={item.name}><div className="service-icon">{item.name[0]}</div><h3>{item.name}</h3><p>{item.detail}</p><span className="coming">قيد التطوير</span></article>)}</div>
      <footer>Nexa Backend · لوحة ويب تجريبية</footer>
    </section></main>;
}
