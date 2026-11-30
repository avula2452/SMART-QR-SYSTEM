import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parse } from 'node:url';

const dev = process.argv.includes('--dev');
if (!dev) {
  (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
}

const hostname = '0.0.0.0';
const nginxPort = process.env.NGINX_PORT;
const rawPort = process.env.PORT;
const port = Number.parseInt(
  rawPort && rawPort !== nginxPort
    ? rawPort
    : process.env.DEFAULT_APP_PORT || '3000',
  10
);

const { default: next } = await import('next');
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
  const parsedUrl = parse(req.url ?? '/', true);
  handle(req, res, parsedUrl).catch((err: unknown) => {
    console.error('Error occurred handling', req.url, err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Internal Server Error');
    } else {
      res.end();
    }
  });
});

server.listen(port, hostname, () => {
  console.log(`> Server ready on http://${hostname}:${port} (dev=${dev})`);
});

const shutdown = (signal: string) => {
  console.log(`Received ${signal}, shutting down server...`);
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
