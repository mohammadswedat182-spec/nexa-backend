'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

type DocumentItem = { id: string; collection: string; data: Record<string, unknown>; createdAt: string; updatedAt: string };

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`/api/backend/${path}`, {
    ...init, credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message ?? 'تعذر تنفيذ العملية');
  return result;
}

export default function DatabasePanel({ projectId }: { projectId: string }) {
  const [collection, setCollection] = useState('notes');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [json, setJson] = useState(`{
  "title": "مستند جديد",
  "active": true
}`);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!projectId || !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(collection)) {
      setDocuments([]);
      return;
    }
    setLoading(true); setError('');
    try {
      const rows: DocumentItem[] = await request(
        `projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(collection)}?limit=100`
      );
      setDocuments(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل المستندات');
    } finally { setLoading(false); }
  }, [projectId, collection]);

  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const data = JSON.parse(json);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('يجب أن تكون البيانات كائن JSON وليست قائمة أو قيمة منفردة.');
      }
      const path = `projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(collection)}`;
      if (editingId) {
        await request(`${path}/${encodeURIComponent(editingId)}`, {
          method: 'PATCH', body: JSON.stringify({ data }),
        });
        setNotice('تم تحديث المستند بنجاح.');
        setEditingId(null);
      } else {
        await request(path, { method: 'POST', body: JSON.stringify({ data }) });
        setNotice('تم إنشاء المستند بنجاح.');
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء المستند');
    } finally { setSaving(false); }
  }

  async function remove(id: string) {
    if (!window.confirm('هل تريد حذف هذا المستند نهائياً؟')) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await request(`projects/${encodeURIComponent(projectId)}/data/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setNotice('تم حذف المستند.'); await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف المستند');
    } finally { setSaving(false); }
  }

  const validCollection = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(collection);

  return <section className="database-panel" id="database">
    <div className="database-head">
      <div><p className="eyebrow">تخزين البيانات</p><h3>مستندات المشروع</h3>
        <p className="muted">أنشئ مجموعات واحفظ مستندات JSON واعرضها أو احذفها.</p></div>
      <span className="tag">PostgreSQL</span>
    </div>
    <div className="database-toolbar">
      <label>اسم المجموعة<input value={collection} maxLength={64} onChange={e => setCollection(e.target.value)} placeholder="مثال: users" /></label>
      <button type="button" className="select-project" disabled={!validCollection || loading} onClick={() => void load()}>{loading ? 'جارٍ التحميل…' : 'تحديث البيانات'}</button>
      <span className="muted">{documents.length} مستند</span>
    </div>
    {!validCollection && <p className="error">اسم المجموعة يجب أن يبدأ بحرف إنجليزي ويحتوي على أحرف وأرقام وشرطة أو شرطة سفلية فقط.</p>}
    <form className="document-form" onSubmit={create}>
      <label>بيانات المستند بصيغة JSON<textarea value={json} onChange={e => setJson(e.target.value)} rows={7} spellCheck={false} /></label>
      <div className="document-actions">
        <button disabled={saving || !validCollection}>{saving ? 'جارٍ الحفظ…' : editingId ? 'حفظ التعديلات' : 'إضافة مستند'}</button>
        {editingId && <button type="button" className="select-project" disabled={saving} onClick={() => { setEditingId(null); setJson(`{
  "title": "مستند جديد",
  "active": true
}`); }}>إلغاء التعديل</button>}
      </div>
    </form>
    {error && <p className="error">{error}</p>}{notice && <p className="success">{notice}</p>}
    <div className="document-list">
      {documents.map(doc => <article className="document-row" key={doc.id}>
        <div className="document-meta"><strong>{doc.id}</strong><span>{new Date(doc.createdAt).toLocaleString('ar')}</span></div>
        <pre>{JSON.stringify(doc.data, null, 2)}</pre>
        <div className="document-actions">
          <button className="select-project" disabled={saving} onClick={() => { setEditingId(doc.id); setJson(JSON.stringify(doc.data, null, 2)); setError(''); setNotice(`تعديل المستند ${doc.id}`); }}>تعديل</button>
          <button className="revoke-button" disabled={saving} onClick={() => void remove(doc.id)}>حذف المستند</button>
        </div>
      </article>)}
      {!loading && validCollection && documents.length === 0 && <div className="empty-state">لا توجد مستندات في هذه المجموعة حتى الآن.</div>}
    </div>
    <p className="database-note">الحد الأقصى للمستند 256 كيلوبايت، وتُعرض حتى 100 نتيجة في كل طلب. الوصول محمي بحسابك وملكية المشروع.</p>
  </section>;
}
