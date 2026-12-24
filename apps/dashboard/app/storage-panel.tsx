'use client';

import { ChangeEvent, useCallback, useEffect, useState } from 'react';

type StoredFile = { id: string; filename: string; contentType: string; size: number; createdAt: string };

async function request(path: string, init?: RequestInit) {
  const multipart = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const response = await fetch(`/api/backend/${path}`, {
    ...init, credentials: 'same-origin',
    headers: { ...(multipart ? {} : { 'content-type': 'application/json' }), ...(init?.headers ?? {}) },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message ?? 'تعذر تنفيذ العملية');
  return result;
}

export default function StoragePanel({ projectId }: { projectId: string }) {
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!projectId) { setFiles([]); return; }
    setLoading(true); setError('');
    try {
      const rows: StoredFile[] = await request(`projects/${encodeURIComponent(projectId)}/storage`);
      setFiles(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل الملفات');
    } finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.target.files?.[0] ?? null);
    setError('');
    setNotice('');
  }

  async function upload() {
    if (!selectedFile) { setError('اختر ملفاً أولاً.'); return; }
    if (selectedFile.size > 10 * 1024 * 1024) { setError('الحد الأقصى لحجم الملف 10 ميغابايت.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const form = new FormData();
      form.append('file', selectedFile);
      await request(`projects/${encodeURIComponent(projectId)}/storage`, { method: 'POST', body: form });
      setSelectedFile(null);
      const picker = document.getElementById('nexa-storage-file') as HTMLInputElement | null;
      if (picker) picker.value = '';
      setNotice('تم رفع الملف بنجاح.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع الملف');
    } finally { setBusy(false); }
  }

  async function download(file: StoredFile) {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/backend/projects/${encodeURIComponent(projectId)}/storage/${encodeURIComponent(file.id)}/download`, { credentials: 'same-origin' });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message ?? 'تعذر تنزيل الملف');
      }
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تنزيل الملف');
    } finally { setBusy(false); }
  }

  async function remove(file: StoredFile) {
    if (!window.confirm(`هل تريد حذف الملف "${file.filename}" نهائياً؟`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await request(`projects/${encodeURIComponent(projectId)}/storage/${encodeURIComponent(file.id)}`, { method: 'DELETE' });
      setNotice('تم حذف الملف.'); await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الملف');
    } finally { setBusy(false); }
  }

  return <section className="database-panel storage-panel" id="storage">
    <div className="database-head">
      <div><p className="eyebrow">تخزين الملفات</p><h3>ملفات المشروع</h3>
        <p className="muted">ارفع الملفات ونزّلها أو احذفها. الحد الأقصى للملف الواحد 10 ميغابايت.</p></div>
      <span className="tag">MinIO</span>
    </div>
    <div className="storage-upload">
      <label htmlFor="nexa-storage-file">اختر ملفاً</label>
      <input id="nexa-storage-file" type="file" onChange={chooseFile} disabled={busy} />
      <button type="button" onClick={() => void upload()} disabled={busy || !selectedFile}>{busy ? 'جارٍ التنفيذ…' : 'رفع الملف'}</button>
      {selectedFile && <span className="muted">{selectedFile.name} · ${(selectedFile.size / 1024 / 1024).toFixed(2)} MB</span>}
    </div>
    {error && <p className="error">{error}</p>}{notice && <p className="success">{notice}</p>}
    <div className="storage-list">
      {files.map(file => <article className="key-row storage-row" key={file.id}>
        <div className="storage-file-info"><strong>{file.filename}</strong><p>{file.contentType} · ${(file.size / 1024).toFixed(1)} KB · {new Date(file.createdAt).toLocaleString('ar')}</p></div>
        <div className="document-actions">
          <button className="select-project" disabled={busy} onClick={() => void download(file)}>تنزيل</button>
          <button className="revoke-button" disabled={busy} onClick={() => void remove(file)}>حذف</button>
        </div>
      </article>)}
      {!loading && files.length === 0 && <div className="empty-state">لا توجد ملفات لهذا المشروع حتى الآن.</div>}
      {loading && <p className="muted">جارٍ تحميل الملفات…</p>}
    </div>
    <p className="database-note">الملفات تُحفظ بمفاتيح داخلية عشوائية ومقيدة بالمشروع. لا يتم كشف بيانات دخول MinIO أو روابط تخزين دائمة للمتصفح.</p>
  </section>;
}
