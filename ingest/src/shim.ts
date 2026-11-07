// The app's services call relative /api/* URLs (a dev/Vercel proxy). On a server there is no proxy,
// so send those straight to the public GeoServer. Import this module before any app service.
import { GS } from './wfs';

const realFetch = globalThis.fetch;
globalThis.fetch = ((u: any, o?: any) => {
  if (typeof u === 'string') {
    if (u.startsWith('/api/geoserver/')) u = GS + u.slice('/api/geoserver'.length);
    else if (u.startsWith('/api/eelis/')) u = GS + '/eelis' + u.slice('/api/eelis'.length);
    else if (u.startsWith('/api/metsaregister/')) u = GS + '/metsaregister' + u.slice('/api/metsaregister'.length);
  }
  return realFetch(u, o);
}) as typeof fetch;
