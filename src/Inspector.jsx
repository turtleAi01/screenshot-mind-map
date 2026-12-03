import { useEffect, useState } from 'react';
import * as db from './db.js';

function Preview({ imageId, label }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let made;
    let alive = true;
    setUrl(null);
    if (imageId)
      db.get('images', imageId).then((rec) => {
        if (rec && alive) {
          made = URL.createObjectURL(rec.blob);
          setUrl(made);
        }
      });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [imageId]);
  if (!url) return null;
  return (
    <figure className="preview">
      <img src={url} alt={label} />
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function ItemForm({ t, item, categories, links, items, onSave, onDelete, onRemoveLink, onSelect }) {
  const [draft, setDraft] = useState(item);
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    setDraft(item);
    setJustSaved(false);
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = links.filter((l) => l.source === item.id || l.target === item.id);
  const lowConf = item.confidence != null && item.confidence < 70 && !item.reviewed;

  const save = async () => {
    await onSave({ ...draft, reviewed: true });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1600);
  };

  return (
    <div className="inspector">
      {lowConf && <p className="warn">{t.lowConfidence}</p>}
      <label>
        <span>{t.title}</span>
        <input value={draft.title} dir="auto" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </label>
      <label>
        <span>{t.category}</span>
        <select value={draft.categoryId || ''} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value || null })}>
          <option value="">{t.uncategorized}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{t.text}</span>
        <textarea className="ocr-text" rows={12} dir="auto" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
      </label>
      {item.confidence != null && (
        <p className="muted small">
          {t.confidence}: {item.confidence}%
        </p>
      )}
      <div className="row">
        <button onClick={save}>{justSaved ? t.saved : t.save}</button>
        <button
          className="danger"
          onClick={() => window.confirm(t.confirmDelete) && onDelete(item.id)}
        >
          {t.deleteItem}
        </button>
      </div>
      {mine.length > 0 && (
        <ul className="links">
          {mine.map((l) => {
            const otherId = l.source === item.id ? l.target : l.source;
            const other = items.find((x) => x.id === otherId);
            return (
              <li key={l.id}>
                <button className="link" onClick={() => onSelect(`item:${otherId}`)} dir="auto">
                  {other?.title || '…'}
                </button>
                <button className="ghost small" onClick={() => onRemoveLink(l.id)}>
                  {t.removeLink}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Preview imageId={item.imageId} label={t.preview} />
    </div>
  );
}

function CategoryForm({ t, cat, categories, items, onRename, onDelete, onAdd }) {
  const [name, setName] = useState(cat.name);
  const [sub, setSub] = useState('');
  useEffect(() => setName(cat.name), [cat.id, cat.name]);
  return (
    <div className="inspector">
      <label>
        <span>{t.categoryName}</span>
        <input value={name} dir="auto" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row">
        <button onClick={() => onRename(cat.id, name)}>{t.rename}</button>
        <button className="danger" onClick={() => window.confirm(t.confirmDeleteCat) && onDelete(cat.id)}>
          {t.delete}
        </button>
      </div>
      <form
        className="cat-form"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(sub, cat.id);
          setSub('');
        }}
      >
        <input value={sub} dir="auto" placeholder={t.subcategory} onChange={(e) => setSub(e.target.value)} />
        <button type="submit" disabled={!sub.trim()}>
          {t.addCategory}
        </button>
      </form>
      <p className="muted small">
        {items.filter((i) => i.categoryId === cat.id && i.status === 'done').length} {t.notesIn}
      </p>
    </div>
  );
}

export default function Inspector(props) {
  const { t, selected, items, categories } = props;
  if (!selected) return <p className="muted pad">{t.selectHint}</p>;
  const [kind, id] = selected.split(':');
  if (kind === 'item') {
    const item = items.find((x) => x.id === id);
    return item ? (
      <ItemForm
        t={t}
        item={item}
        categories={categories}
        links={props.links}
        items={items}
        onSave={props.onSaveItem}
        onDelete={props.onDeleteItem}
        onRemoveLink={props.onRemoveLink}
        onSelect={props.onSelect}
      />
    ) : null;
  }
  const cat = categories.find((c) => c.id === id);
  return cat ? (
    <CategoryForm t={t} cat={cat} categories={categories} items={items} onRename={props.onRenameCategory} onDelete={props.onDeleteCategory} onAdd={props.onAddCategory} />
  ) : null;
}
