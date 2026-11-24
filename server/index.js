// Local launcher. On Vercel the same app is served by api/index.js.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './app.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(dir, '..', 'client', 'dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get(/^\/(?!api).*/, (_q, res) => res.sendFile(path.join(dist, 'index.html'))); }
const PORT = process.env.PORT || 4000;
app.listen(PORT, '0.0.0.0', () => console.log(`Tracker prototype on http://localhost:${PORT}`));
