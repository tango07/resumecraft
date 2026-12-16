# ResumeCraft

A FlowCV-style resume builder that runs entirely in the browser. No build step, no server, no account.

**Run it:** double-click `index.html` (or `npm start` → http://localhost:5173).
Data is kept in the browser's localStorage — use *More → Export* to back it up.

## What's inside
- **Dashboard** – resume cards with live thumbnails, new/rename/duplicate/delete/export, Cover Letters, Job Tracker (kanban), More.
- **Editor** – Overview · Content · Customize · AI Tools, resume-name switcher, Download (PDF via print dialog, .txt, .json), live multi-page A4/Letter preview, floating undo/redo pill (also Ctrl/⌘+Z, Ctrl/⌘+Shift+Z).
- **Content** – personal details (+photo, links), collapsible sections with drag-reorder, show/hide, Edit Heading, Add Entry, delete, AI Skill Suggestions, add/reorder/hide sections.
- **Customize** – Document, Templates (7), Layout (One/Two/Mix + per-section Main/Side), Font Size, Spacing, Entries, Headings (8 styles), Font, Colors (target/mode/swatches/accent matrix), Header, Photo, Links, Footer, Sections. Every change goes through a snapshot history stack.
- **Assistant** – chat tab: say “I won a hackathon on GenAI” and it files it in the right section (awards, certificates, skills, a new job, a bullet under the right role, projects, education, contact details). One undo step per message.
- **AI Tools** – Translate, Improve writing, Draft cover letter, Generate summary, Spelling & grammar. Work offline with built-in heuristics; add an Anthropic API key in *More → AI settings* for full LLM results (key stays in your browser).

## Layout
```
index.html
css/app.css  css/resume.css      app UI / the rendered resume page
js/util.js defaults.js store.js  helpers, schemas+templates, persistence+History
js/render.js                     resume → paginated page HTML
js/ai.js                         LLM client + offline heuristics
js/views/*.js  js/app.js         screens + hash router
tests/run.js                     jsdom tests  (npm i && npm test)
```
PDF export uses the browser print dialog → choose "Save as PDF", margins "None", and tick "Background graphics" if your browser doesn't do it automatically.
