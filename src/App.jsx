import { useCallback, useEffect, useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import * as db from './db.js';
import { I18N } from './i18n.js';
import Library from './Library.jsx';
import MindMap from './MindMap.jsx';
import Inspector from './Inspector.jsx';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

export default function App() {
  const [uiLang, setUiLang] = useState(() => localStorage.getItem('uiLang') || 'en');
  const [ocrLang, setOcrLang] = useState('ara+eng');
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [links, setLinks] = useState([]);
  const [selected, setSelected] = useState(null); // 'item:<id>' | 'cat:<id>' | null
  const [progress, setProgress] = useState({}); // itemId -> { phase, pct }
  const [skipped, setSkipped] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState('map'); // mobile tab
  const queue = useRef(Promise.resolve());
  const t = I18N[uiLang];

  useEffect(() => {
    document.documentElement.lang = uiLang;
    document.documentElement.dir = uiLang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('uiLang', uiLang);
  }, [uiLang]);

  useEffect(() => {
    (async () => {
      const [i, c, l] = await Promise.all([db.getAll('items'), db.getAll('categories'), db.getAll('links')]);
      setItems(i.sort((a, b) => a.createdAt - b.createdAt));
      setCategories(c);
      setLinks(l);
      setLoaded(true);
      navigator.storage?.persist?.(); // ask the browser not to evict our data
    })();
  }, []);

  /* ---------- items ---------- */
  const saveItem = useCallback(async (item) => {
    await db.put('items', item);
    setItems((prev) => prev.map((x) => (x.id === item.id ? item : x)));
  }, []);

  const patchItem = useCallback(
    async (id, patch) => {
      const current = (await db.get('items', id)) || null;
      if (current) await saveItem({ ...current, ...patch });
    },
    [saveItem]
  );

  const deleteItem = async (id) => {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    if (item.imageId) await db.del('images', item.imageId);
    await db.del('items', id);
    for (const l of links) if (l.source === id || l.target === id) await db.del('links', l.id);
    setLinks((prev) => prev.filter((l) => l.source !== id && l.target !== id));
    setItems((prev) => prev.filter((x) => x.id !== id));
    setSelected(null);
  };

  /* ---------- OCR ---------- */
  const setProg = (id, value) => setProgress((p) => ({ ...p, [id]: value }));

  const processBatch = async (batch, langCode) => {
    let current = batch[0].id;
    let worker;
    try {
      worker = await createWorker(langCode.split('+'), 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') setProg(current, { phase: 'processing', pct: Math.round(m.progress * 100) });
          else setProg(current, { phase: 'loading', pct: 0 });
        },
      });
    } catch (err) {
      console.error(err);
      for (const it of batch) await patchItem(it.id, { status: 'error' });
      return;
    }
    for (const it of batch) {
      current = it.id;
      await patchItem(it.id, { status: 'processing' });
      try {
        const img = await db.get('images', it.imageId);
        const { data } = await worker.recognize(img.blob);
        const text = (data.text || '').trim();
        const firstLine = text.split('\n').map((s) => s.trim()).find(Boolean) || it.title;
        await patchItem(it.id, {
          text,
          title: firstLine.slice(0, 60),
          confidence: Math.round(data.confidence),
          status: 'done',
        });
      } catch (err) {
        console.error(err);
        await patchItem(it.id, { status: 'error' });
      }
      setProgress((p) => {
        const { [it.id]: _drop, ...rest } = p;
        return rest;
      });
    }
    await worker.terminate();
  };

  const runOcr = (batch, langCode) => {
    queue.current = queue.current.then(() => processBatch(batch, langCode));
  };

  const addFiles = async (fileList) => {
    const all = [...fileList];
    const valid = all.filter((f) => ACCEPT.includes(f.type));
    setSkipped(valid.length !== all.length);
    const created = [];
    for (const f of valid) {
      const imageId = db.uid();
      await db.put('images', { id: imageId, blob: f, name: f.name, size: f.size, type: f.type });
      const item = {
        id: db.uid(),
        title: f.name.replace(/\.[^.]+$/, ''),
        text: '',
        categoryId: null,
        imageId,
        imageName: f.name,
        imageSize: f.size,
        status: 'pending',
        confidence: null,
        reviewed: false,
        ocrLang,
        createdAt: Date.now(),
        pos: null,
      };
      await db.put('items', item);
      created.push(item);
    }
    if (!created.length) return;
    setItems((prev) => [...prev, ...created]);
    runOcr(created, ocrLang);
  };

  /* ---------- categories ---------- */
  const addCategory = async (name, parentId) => {
    const cat = { id: db.uid(), name: name.trim(), parentId: parentId || null, pos: null };
    if (!cat.name) return;
    await db.put('categories', cat);
    setCategories((prev) => [...prev, cat]);
  };

  const renameCategory = async (id, name) => {
    const cat = categories.find((c) => c.id === id);
    if (!cat || !name.trim()) return;
    const next = { ...cat, name: name.trim() };
    await db.put('categories', next);
    setCategories((prev) => prev.map((c) => (c.id === id ? next : c)));
  };

  const deleteCategory = async (id) => {
    const cat = categories.find((c) => c.id === id);
    if (!cat) return;
    const up = cat.parentId || null;
    const kids = categories.filter((c) => c.parentId === id).map((c) => ({ ...c, parentId: up }));
    for (const k of kids) await db.put('categories', k);
    await db.del('categories', id);
    setCategories((prev) => prev.filter((c) => c.id !== id).map((c) => kids.find((k) => k.id === c.id) || c));
    for (const it of items.filter((x) => x.categoryId === id)) await saveItem({ ...it, categoryId: up });
    setSelected(null);
  };

  /* ---------- map ---------- */
  const savePosition = async (nodeId, pos) => {
    const [kind, id] = nodeId.split(':');
    if (kind === 'item') await patchItem(id, { pos });
    if (kind === 'cat') {
      const cat = categories.find((c) => c.id === id);
      if (!cat) return;
      const next = { ...cat, pos };
      await db.put('categories', next);
      setCategories((prev) => prev.map((c) => (c.id === id ? next : c)));
    }
  };

  const addLink = async (source, target) => {
    if (source === target) return;
    if (links.some((l) => (l.source === source && l.target === target) || (l.source === target && l.target === source))) return;
    const link = { id: db.uid(), source, target };
    await db.put('links', link);
    setLinks((prev) => [...prev, link]);
  };

  const removeLink = async (id) => {
    await db.del('links', id);
    setLinks((prev) => prev.filter((l) => l.id !== id));
  };

  const select = (id) => {
    setSelected(id);
    if (id) setView('details');
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>{t.appName}</h1>
        <div className="topbar-tools">
          <label className="field-inline">
            <span>{t.ocrLanguage}</span>
            <select value={ocrLang} onChange={(e) => setOcrLang(e.target.value)}>
              <option value="ara+eng">{t.langBoth}</option>
              <option value="ara">{t.langAr}</option>
              <option value="eng">{t.langEn}</option>
            </select>
          </label>
          <button className="ghost" onClick={() => setUiLang(uiLang === 'en' ? 'ar' : 'en')} aria-label="Switch language">
            {uiLang === 'en' ? 'العربية' : 'English'}
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Sections">
        {['library', 'map', 'details'].map((k) => (
          <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
            {t[k]}
          </button>
        ))}
      </nav>

      <main className="layout">
        <section className={`pane pane-library ${view === 'library' ? 'show' : ''}`}>
          <Library
            t={t}
            items={items}
            categories={categories}
            progress={progress}
            skipped={skipped}
            selected={selected}
            onFiles={addFiles}
            onSelect={select}
            onAddCategory={addCategory}
          />
        </section>

        <section className={`pane pane-map ${view === 'map' ? 'show' : ''}`}>
          {loaded && (
            <MindMap
              t={t}
              items={items}
              categories={categories}
              links={links}
              selected={selected}
              onSelect={select}
              onPosition={savePosition}
              onConnect={addLink}
            />
          )}
        </section>

        <section className={`pane pane-details ${view === 'details' ? 'show' : ''}`}>
          <Inspector
            t={t}
            selected={selected}
            items={items}
            categories={categories}
            links={links}
            onSaveItem={(d) => patchItem(d.id, { title: d.title, text: d.text, categoryId: d.categoryId, reviewed: d.reviewed })}
            onDeleteItem={deleteItem}
            onRenameCategory={renameCategory}
            onDeleteCategory={deleteCategory}
            onAddCategory={addCategory}
            onRemoveLink={removeLink}
            onSelect={select}
          />
        </section>
      </main>
    </div>
  );
}
