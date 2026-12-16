import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createApp } from './app.js';

const app = createApp();
const dist = path.join(process.cwd(), 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}
const port = Number(process.env.PORT || 3001);
app.listen(port, () => console.log(`Ajaia Docs API on http://localhost:${port}`));
