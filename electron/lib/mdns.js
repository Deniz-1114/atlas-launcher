import { Bonjour } from 'bonjour-service';

/** Advertises the launcher's HTTP(S) + WebDAV endpoints on the LAN. */
export class AtlasMdns {
  constructor() {
    this.bonjour = null;
    this.services = [];
  }

  start({ name, port, tls = false }) {
    this.stop();
    try {
      this.bonjour = new Bonjour();
      const type = tls ? 'https' : 'http';
      const webdavType = tls ? 'webdavs' : 'webdav';
      const txt = { path: '/', vendor: 'Atlas', tls: tls ? '1' : '0' };
      this.services.push(
        this.bonjour.publish({ name: String(name || 'Atlas Server').slice(0, 63), type, port, txt }),
      );
      try {
        this.services.push(
          this.bonjour.publish({ name: `${name || 'Atlas Server'} WebDAV`, type: webdavType, port, txt }),
        );
      } catch {
        // Some mDNS stacks do not know the webdav service type; HTTP is enough.
      }
      return { active: true, name, type, port };
    } catch (error) {
      this.bonjour = null;
      return { active: false, error: error.message };
    }
  }

  stop() {
    for (const service of this.services) {
      try { service.stop?.(); } catch {}
    }
    this.services = [];
    try { this.bonjour?.destroy(); } catch {}
    this.bonjour = null;
  }
}
