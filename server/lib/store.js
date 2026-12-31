// A tiny client for a private Vercel Blob store: JSON files with safe concurrent
// updates. It speaks the same HTTP API as the official SDK (version 13), which keeps
// this service free of packages.
const API = 'https://vercel.com/api/blob/';

function auth(request) {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) return { token, id: token.split('_')[3] };
  const oidc = request.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN, id = (process.env.BLOB_STORE_ID || '').replace(/^store_/, '');
  if (oidc && id) return { token: oidc, id };
  throw new Error('No Blob store is connected to this project');
}

export function blobStore(request) {
  const a = auth(request), bearer = { authorization: `Bearer ${a.token}` };
  return {
    async read(name) {
      const r = await fetch(`https://${a.id}.private.blob.vercel-storage.com/${name}?cache=0`, { headers: bearer });
      if (r.status === 404) return { data: null, tag: null };
      if (!r.ok) throw new Error(`read ${name}: ${r.status}`);
      return { data: await r.json(), tag: r.headers.get('etag') };
    },
    // Returns false if someone else wrote first.
    async write(name, data, tag) {
      const headers = { ...bearer, 'x-api-version': '13', 'x-vercel-blob-store-id': a.id, 'x-vercel-blob-access': 'private', 'x-content-type': 'application/json', 'x-add-random-suffix': '0' };
      if (tag) { headers['x-if-match'] = tag; headers['x-allow-overwrite'] = '1'; }
      const r = await fetch(`${API}?${new URLSearchParams({ pathname: name })}`, { method: 'PUT', headers, body: JSON.stringify(data) });
      if (r.ok) return true;
      const text = await r.text();
      if (r.status === 412 || r.status === 409 || /precondition|already exists/i.test(text)) return false;
      throw new Error(`write ${name}: ${r.status} ${text.slice(0, 200)}`);
    },
  };
}
