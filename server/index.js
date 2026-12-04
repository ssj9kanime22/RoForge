import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { router } from './api.js';
import { db } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const clientDist = path.join(root, 'client', 'dist');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(express.json({ limit: '80mb' }));
app.use(express.urlencoded({ extended: false, limit: '2mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use('/api', router);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Unknown API endpoint.' });
});

if (fs.existsSync(clientDist)) {
  app.use(
    express.static(clientDist, {
      index: false,
      setHeaders: (res, filePath) => {
        if (filePath.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('*', (req, res) => {
    res
      .status(503)
      .type('text/plain')
      .send('RoForge client bundle is missing. Run `npm run build` before starting the server.');
  });
}

app.use((err, req, res, next) => {
  console.error('[roforge]', err?.stack || err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.message || 'Unexpected server error.' });
});

const port = Number(process.env.PORT) || 3000;

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`[roforge] listening on http://0.0.0.0:${port}`);
  console.log(`[roforge] data file: ${path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), 'db.json')}`);
  db.save();
});

server.headersTimeout = 0;
server.requestTimeout = 0;
server.keepAliveTimeout = 65000;

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    db.saveSync();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
