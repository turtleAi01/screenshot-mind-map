import { useEffect, useRef, useState } from 'react';
import * as db from './db.js';

function Thumb({ imageId }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let made;
    let alive = true;
    if (imageId) {
      db.get('images', imageId).then((rec) => {
        if (rec && alive) {
          made = URL.createObjectURL(rec.blob);
          setUrl(made);
        }
      });
    }
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [imageId]);
  return url ? <img src={url} alt="" className="thumb" /> : <div className="thumb empty" />;
}

export default function Library({ t, items, categories, progress, skipped, selected, onFiles, onSelect, onAddCategory }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');

  const statusLabel = (it) => {
    const p = progress[it.id];
    if (it.status === 'processing' || p) return p?.phase === 'loading' ? t.statusLoading : `${t.statusProcessing} ${p?.pct ?? 0}%`;
    if (it.status === 'done') return it.reviewed ? t.reviewed : it.confidence != null && it.confidence < 70 ? t.needsReview : t.statusDone;
    if (it.status === 'error') return t.statusError;
    return t.statusPending;
  };

  const submitCategory = (e) => {
    e.preventDefault();
    onAddCategory(name, parent);
    setName('');
  };

  return (
    <div className="library">
      <div className="privacy">
        <strong>{t.privacyTitle}</strong>
        <p>{t.privacyBody}</p>
      </div>

      <div
        className={`drop ${drag ? 'over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          onFiles(e.dataTransfer.files);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
      >
        <strong>{t.dropTitle}</strong>
        <span>{t.dropHint}</span>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {skipped && <p className="notice">{t.unsupported}</p>}

      <h2>{t.library}</h2>
      {items.length === 0 ? (
        <p className="muted">{t.emptyLibrary}</p>
      ) : (
        <ul className="items">
          {[...items].reverse().map((it) => {
            const p = progress[it.id];
            return (
              <li key={it.id}>
                <button className={`item-row ${selected === `item:${it.id}` ? 'on' : ''}`} onClick={() => onSelect(`item:${it.id}`)}>
                  <Thumb imageId={it.imageId} />
                  <span className="item-meta">
                    <span className="item-title" dir="auto">
                      {it.title || it.imageName}
                    </span>
                    <span className={`item-status ${it.status}`}>{statusLabel(it)}</span>
                    {p?.phase === 'processing' && (
                      <span className="bar">
                        <i style={{ width: `${p.pct}%` }} />
                      </span>
                    )}
                    {it.status === 'error' && <span className="muted small">{t.errorHint}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <h2>{t.categories}</h2>
      <form className="cat-form" onSubmit={submitCategory}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.newCategory} dir="auto" />
        <select value={parent} onChange={(e) => setParent(e.target.value)} aria-label={t.parentNone}>
          <option value="">{t.parentNone}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="submit" disabled={!name.trim()}>
          {t.addCategory}
        </button>
      </form>
      <ul className="cats">
        {categories.map((c) => (
          <li key={c.id}>
            <button className={`link ${selected === `cat:${c.id}` ? 'on' : ''}`} onClick={() => onSelect(`cat:${c.id}`)} dir="auto">
              {c.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
