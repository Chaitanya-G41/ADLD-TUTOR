import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, readApiError } from '../api/http';
import type { AuthSession } from '../types/domain';

interface Material {
  id: string;
  title: string;
  description: string;
  url?: string;
  uploader: string;
  date: string;
  status: 'pending' | 'approved';
}

export function UnitMaterials({ unit, session }: { unit: number; session: AuthSession }) {
  const [items, setItems] = useState<Material[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);
  const canReview = session.role === 'faculty' || (session.role === 'admin' && session.totpVerified);
  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/materials?unit=' + unit, { signal: controller.signal }).then(async r => {
      if (!r.ok) throw Error();
      const result = await r.json();
      if (!controller.signal.aborted) setItems(result.items);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Materials could not be loaded.');
    });
    return () => controller.abort();
  }, [unit, version]);

  async function save(path: string, init: RequestInit, form?: HTMLFormElement) {
    setBusy(true);
    setError('');
    try {
      const response = await apiFetch(path, init);
      if (!response.ok) throw Error(await readApiError(response, 'Could not update materials.'));
      form?.reset();
      refresh(v => v + 1);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save changes.'); }
    finally { setBusy(false); }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const file = fields.get('file') as File;
    const url = String(fields.get('url')).trim() || null;
    if (Boolean(file.size) === Boolean(url)) return setError('Choose one file or one HTTPS link.');
    if (file.size > 10 * 1024 * 1024) return setError('File exceeds 10 MiB.');
    const metadata = { title: fields.get('title'), description: fields.get('description'),
      unit, url, attested: fields.has('attested') };
    void save('/api/materials', { method: 'POST', body: url ? null : file,
      headers: { 'X-Material': encodeURIComponent(JSON.stringify(metadata)) } }, form);
  }

  return <section className="card">
    <h2>Unit {unit} materials</h2>
    {error && <p role="alert">{error}</p>}
    {!items && !error && <p role="status">Loading materials...</p>}
    {items?.length === 0 && <p>No materials available yet.</p>}
    {items?.map(item => <article key={item.id}>
      <h3><a rel="noreferrer" href={item.url || '/api/materials/' + item.id}>{item.title}</a></h3>
      <p>{item.description}</p>
      <p>{item.uploader} &middot; {new Date(item.date).toLocaleDateString()}
        {item.status === 'pending' && ' / Awaiting approval'}</p>
      {canReview && <div className="controls">
        {item.status === 'pending' && <button disabled={busy} onClick={() =>
          save('/api/materials/' + item.id + '/approve', { method: 'POST' })}>Approve</button>}
        <button disabled={busy} onClick={() => {
          if (window.confirm('Remove this material?')) void save('/api/materials/' + item.id, { method: 'DELETE' });
        }}>Remove</button>
      </div>}
    </article>)}
    {(canReview || session.role === 'ta') && <details>
      <summary>Add material</summary>
      <form className="table-list" onSubmit={upload}>
        <label className="field">Title<input name="title" required maxLength={180} /></label>
        <label className="field">Description<textarea name="description" required maxLength={1200} /></label>
        <label className="field">PDF, PNG or JPEG up to 10 MiB<input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg" /></label>
        <label className="field">Or HTTPS link<input type="url" name="url" pattern="https://.*" /></label>
        <label><input type="checkbox" name="attested" required /> I have permission to share this material with the course. I am not uploading a textbook.</label>
        <button disabled={busy}>{session.role === 'ta' ? 'Submit for approval' : 'Publish material'}</button>
      </form>
    </details>}
  </section>;
}
