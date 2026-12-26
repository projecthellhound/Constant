import React, { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { AlarmClock, Copy, Download, ExternalLink, Link2, Lock, Plus, Star, Trash2, Unlock, X, FolderInput } from 'lucide-react';
import { db, NoteItem } from '../db/schema';
import { addTag, contentToText, normalizeUrl } from './noteUtils';

interface Props { note: NoteItem; onDuplicate: (n: NoteItem) => void; onDelete: (n: NoteItem) => void }

const slug = (s: string) => (s || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';

/** Right-hand inspector: metadata, tags, related items and lifecycle actions for the selected note. */
export const NoteInspector: React.FC<Props> = ({ note, onDuplicate, onDelete }) => {
  const [tagDraft, setTagDraft] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const [moving, setMoving] = useState(false);
  const patch = (p: Partial<NoteItem>) => db.notes.update(note.id, { ...p, updatedAt: new Date().toISOString() });
  const touchless = (p: Partial<NoteItem>) => db.notes.update(note.id, p); // metadata toggles do not count as an edit
  const locked = !!note.locked;
  const tags = note.tags ?? [];

  const exportMd = () => {
    const body = `# ${note.title || 'Untitled'}\n\n${tags.length ? tags.map((t) => `#${t}`).join(' ') + '\n\n' : ''}${contentToText(note)}\n`;
    const url = URL.createObjectURL(new Blob([body], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `${slug(note.title)}.md`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };
  const addLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = normalizeUrl(linkUrl);
    if (!url || url.startsWith('mailto:')) return setLinkError('Enter a valid http(s) link.');
    await patch({ related: [...(note.related ?? []), { id: `rel-${Date.now()}`, title: linkTitle.trim() || new URL(url).hostname, url }] });
    setLinkTitle(''); setLinkUrl(''); setLinkError('');
  };

  const Row: React.FC<{ label: React.ReactNode; children: React.ReactNode }> = ({ label, children }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '0.28rem 0', fontSize: '0.82rem', minWidth: 0 }}>
      <span className="subtitle" style={{ flex: 'none' }}>{label}</span>
      <span style={{ minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>{children}</span>
    </div>
  );
  const Switch: React.FC<{ label: string; on: boolean; onChange: (v: boolean) => void }> = ({ label, on, onChange }) => (
    <input type="checkbox" role="switch" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} style={{ width: 34, height: 18 }} />
  );

  return (
    <aside className="np-inspector" aria-label="Note details" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', minWidth: 0, height: '100%' }}>
      <section className="liquid-panel" style={{ padding: '0.85rem 0.95rem', flex: 'none' }}>
        <h3 className="panel-title" style={{ marginBottom: 6, fontSize: '0.94rem' }}>Note Details</h3>
        <Row label="Created"><span className="num" style={{ fontSize: '0.78rem' }}>{format(parseISO(note.createdAt), 'MMM d, yyyy · h:mm a')}</span></Row>
        <Row label="Updated"><span className="num" style={{ fontSize: '0.78rem' }}>{format(parseISO(note.updatedAt), 'MMM d, yyyy · h:mm a')}</span></Row>
        <Row label="Category">
          <input aria-label="Category" className="form-input" style={{ minHeight: 28, height: 28, padding: '0.15rem 0.5rem', width: 128, minWidth: 0, fontSize: '0.8rem', boxSizing: 'border-box' }} defaultValue={note.category ?? ''} key={`${note.id}-${note.category ?? ''}`} placeholder="e.g. Security" disabled={locked} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (note.category ?? '')) void touchless({ category: v || undefined }); }} />
        </Row>
        <Row label="Status"><span className="chip chip-success" style={{ fontSize: '0.74rem', padding: '2px 8px' }}>{note.kind === 'wishlist' ? (note.wishlist?.status ?? 'saved') : 'Active'}</span></Row>
        <Row label="Pinned"><Switch label="Pinned" on={!!note.pinned} onChange={(v) => void touchless({ pinned: v })} /></Row>
        <Row label="Favorite"><span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Star size={14} fill={note.favorite ? 'currentColor' : 'none'} aria-hidden="true" /><Switch label="Favorite" on={!!note.favorite} onChange={(v) => void touchless({ favorite: v })} /></span></Row>
        <Row label={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><AlarmClock size={13} /> Reminder</span>}>
          <input
            aria-label="Remind me at"
            type="datetime-local"
            className="form-input"
            style={{ minHeight: 28, height: 28, padding: '0.15rem 0.4rem', fontSize: '0.74rem', width: 164, maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}
            value={note.reminderAt ? format(parseISO(note.reminderAt), "yyyy-MM-dd'T'HH:mm") : ''}
            onChange={(e) => void touchless({ reminderAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
          />
        </Row>
      </section>

      <section className="liquid-panel" style={{ padding: '0.8rem 0.95rem', flex: 'none' }}>
        <h3 className="panel-title" style={{ marginBottom: 6, fontSize: '0.94rem' }}>Tags</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {tags.map((t) => <span key={t} className="chip chip-neutral" style={{ fontSize: '0.76rem' }}>#{t}{!locked && <button type="button" className="link-action" style={{ padding: 0 }} aria-label={`Remove ${t} from details`} onClick={() => void patch({ tags: tags.filter((x) => x !== t) })}><X size={11} /></button>}</span>)}
          {!locked && <input aria-label="Add tag from details" className="form-input" placeholder="Add tag" value={tagDraft} style={{ width: 96, minWidth: 0, minHeight: 28, height: 28, padding: '0.15rem 0.5rem', fontSize: '0.78rem' }} onChange={(e) => setTagDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const next = addTag(tags, tagDraft); if (next !== tags) void patch({ tags: next }); setTagDraft(''); } }} />}
          {tags.length === 0 && locked && <span className="subtitle" style={{ fontSize: '0.78rem' }}>No tags</span>}
        </div>
      </section>

      <section className="liquid-panel" style={{ padding: '0.8rem 0.95rem', minWidth: 0, flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div style={{ overflowY: 'auto', minHeight: 0, scrollbarWidth: 'none' }}>
          <h3 className="panel-title" style={{ marginBottom: 6, fontSize: '0.94rem' }}>Related Items</h3>
          {(note.related ?? []).length === 0 && <p className="subtitle" style={{ fontSize: '0.78rem', margin: '0 0 6px' }}>No linked resources.</p>}
          {(note.related ?? []).map((r) => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0.3rem 0', borderTop: '1px solid var(--divider)', minWidth: 0 }}>
              <Link2 size={14} aria-hidden="true" style={{ color: 'var(--text-muted)', flex: 'none' }} />
              <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: '0.8rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</div></div>
              <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Open ${r.title}`} className="link-action"><ExternalLink size={14} /></a>
              {!locked && <button type="button" className="link-action" aria-label={`Remove ${r.title}`} onClick={() => void patch({ related: (note.related ?? []).filter((x) => x.id !== r.id) })}><X size={13} /></button>}
            </div>))}
        </div>
        {!locked && (
          <form onSubmit={addLink} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6, width: '100%', flex: 'none' }}>
            <input aria-label="Related link title" className="form-input" placeholder="Title (optional)" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} style={{ minHeight: 30, height: 30, width: '100%', minWidth: 0, fontSize: '0.8rem', boxSizing: 'border-box' }} />
            <div style={{ display: 'flex', gap: 6, width: '100%', minWidth: 0 }}>
              <input aria-label="Related link URL" className="form-input" placeholder="https://…" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} style={{ minHeight: 30, height: 30, flex: 1, minWidth: 0, fontSize: '0.8rem', boxSizing: 'border-box' }} />
              <button type="submit" className="btn btn-secondary btn-icon btn-xs" style={{ flex: 'none', width: 30, height: 30 }} aria-label="Add related link"><Plus size={13} /></button>
            </div>
            {linkError && <span role="alert" className="chip chip-danger" style={{ alignSelf: 'flex-start', fontSize: '0.72rem' }}>{linkError}</span>}
          </form>)}
      </section>

      <section className="liquid-panel" style={{ padding: '0.8rem 0.95rem', flex: 'none' }}>
        <h3 className="panel-title" style={{ marginBottom: 8, fontSize: '0.94rem' }}>Actions</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <button type="button" className="btn btn-secondary btn-xs" onClick={() => onDuplicate(note)}><Copy size={13} /> Duplicate</button>
          <button type="button" className="btn btn-secondary btn-xs" aria-expanded={moving} disabled={locked} onClick={() => setMoving(!moving)}><FolderInput size={13} /> Move</button>
          <button type="button" className="btn btn-secondary btn-xs" onClick={exportMd}><Download size={13} /> Export</button>
          <button type="button" className="btn btn-secondary btn-xs" aria-pressed={locked} onClick={() => void touchless({ locked: !locked })}>{locked ? <Unlock size={13} /> : <Lock size={13} />} {locked ? 'Unlock' : 'Lock'}</button>
          <button type="button" className="btn btn-danger btn-xs" style={{ gridColumn: '1 / -1' }} disabled={locked} onClick={() => onDelete(note)}><Trash2 size={13} /> Delete</button>
        </div>
        {moving && <div style={{ marginTop: 6 }}><label className="form-label" htmlFor="np-move">Move to category</label><input id="np-move" className="form-input" style={{ minHeight: 28, width: '100%', minWidth: 0, boxSizing: 'border-box' }} autoFocus placeholder="Category name" onKeyDown={(e) => { if (e.key === 'Enter') { void touchless({ category: (e.target as HTMLInputElement).value.trim() || undefined }); setMoving(false); } }} /></div>}
        {locked && <p className="subtitle" style={{ fontSize: '0.72rem', marginTop: 6 }}>Locked: editing, tag changes and deletion are disabled.</p>}
      </section>
    </aside>
  );
};
