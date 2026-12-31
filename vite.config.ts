import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createServer, defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';

function hydrateServerEnv(mode: string) {
  const loaded = loadEnv(mode, process.cwd(), '');
  if (!process.env.SUPABASE_URL && loaded.SUPABASE_URL) {
    process.env.SUPABASE_URL = loaded.SUPABASE_URL;
  }
  if (!process.env.SUPABASE_PUBLISHABLE_KEY && loaded.SUPABASE_PUBLISHABLE_KEY) {
    process.env.SUPABASE_PUBLISHABLE_KEY = loaded.SUPABASE_PUBLISHABLE_KEY;
  }
}

async function readNodeBody(req: IncomingMessage): Promise<ArrayBuffer | undefined> {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return undefined;

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  if (chunks.length === 0) return undefined;
  const buf = Buffer.concat(chunks);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function resolveApiHandlerFile(pathname: string): string | null {
  const cleanPath = pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!cleanPath.startsWith('api/')) return null;

  const apiRoot = path.resolve(process.cwd(), 'api');
  const candidate = path.resolve(process.cwd(), `${cleanPath}.ts`);
  if (!candidate.startsWith(apiRoot + path.sep)) return null;
  if (!fs.existsSync(candidate)) return null;
  return candidate;
}

async function dispatchApiRequest(
  loadModule: (filePath: string) => Promise<Record<string, unknown>>,
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const rawUrl = req.url || '/';
  const host = req.headers.host || 'localhost';
  const fullUrl = new URL(rawUrl, `http://${host}`);

  if (!fullUrl.pathname.startsWith('/api/')) {
    return false;
  }

  const handlerFile = resolveApiHandlerFile(fullUrl.pathname);
  if (!handlerFile) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'API route not found.' }));
    return true;
  }

  try {
    const mod = await loadModule(handlerFile);
    const method = (req.method || 'GET').toUpperCase();
    const handler = mod[method];

    if (typeof handler !== 'function') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: `Method ${method} not allowed.` }));
      return true;
    }

    const headers = new Headers();
    for (const [key, val] of Object.entries(req.headers)) {
      if (val === undefined) continue;
      if (Array.isArray(val)) {
        for (const item of val) headers.append(key, item);
      } else {
        headers.set(key, val);
      }
    }

    const body = await readNodeBody(req);
    const webRequest = new Request(
      fullUrl.toString(),
      body === undefined ? { method, headers } : { method, headers, body }
    );

    const webResponse = await (handler as (request: Request) => Promise<Response>)(webRequest);

    res.statusCode = webResponse.status;
    const setCookies =
      typeof webResponse.headers.getSetCookie === 'function'
        ? webResponse.headers.getSetCookie()
        : [];

    webResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') return;
      res.setHeader(key, value);
    });
    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies);
    }

    const arrayBuf = await webResponse.arrayBuffer();
    res.end(Buffer.from(arrayBuf));
    return true;
  } catch (err) {
    console.error('Local API bridge error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Internal server error.',
      })
    );
    return true;
  }
}

function localVercelApiPlugin(): Plugin {
  return {
    name: 'local-vercel-api-bridge',
    configureServer(server) {
      hydrateServerEnv(server.config.mode);
      server.middlewares.use((req, res, next) => {
        void dispatchApiRequest((file) => server.ssrLoadModule(file), req, res).then((handled) => {
          if (!handled) next();
        });
      });
    },
    configurePreviewServer(server) {
      hydrateServerEnv('production');
      let loaderServerPromise: Promise<ViteDevServer> | null = null;
      const getLoader = () => {
        if (!loaderServerPromise) {
          loaderServerPromise = createServer({
            server: { middlewareMode: true },
            appType: 'custom',
            logLevel: 'silent',
            optimizeDeps: { noDiscovery: true },
          });
        }
        return loaderServerPromise;
      };

      server.httpServer?.once('close', () => {
        if (loaderServerPromise) {
          void loaderServerPromise.then((s) => s.close());
        }
      });

      server.middlewares.use((req, res, next) => {
        void dispatchApiRequest(
          async (file) => {
            const loader = await getLoader();
            return loader.ssrLoadModule(file);
          },
          req,
          res
        ).then((handled) => {
          if (!handled) next();
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localVercelApiPlugin()],
});
