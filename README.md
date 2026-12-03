# Screenshot Knowledge Mind Map – Version 1

Upload screenshots → read Arabic/English text locally (Tesseract.js) → save in IndexedDB →
edit → assign a category → see it as a node in a React Flow mind map.

## Run
```bash
npm install
npm run dev
```
Open the URL Vite prints (usually http://localhost:5173).

## Notes
- The first OCR run downloads Arabic/English language data (needs internet once; the browser caches it).
- Screenshots and extracted text never leave the browser. No AI is used in this version.
- Everything is stored in IndexedDB (`screenshot-knowledge`): `images` (temporary), `items`, `categories`, `links`.

## What's in v1
Upload, OCR (ara / eng / ara+eng), progress, edit text and title, categories and subcategories,
mind map (move, zoom, pan, minimap), click a node for details and a screenshot preview,
manual connections between notes (drag from the yellow dot), Arabic/English interface with RTL.

## Next steps (not built yet)
AI titles/summaries/tags → search → delete originals with confirmation → storage saved.
