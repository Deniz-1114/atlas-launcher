import path from 'node:path';

/** All launcher-owned locations live under Electron's userData directory. */
export function resolvePaths({ userData, home }) {
  return {
    userData,
    binDir: path.join(userData, 'bin'),
    logsDir: path.join(userData, 'logs'),
    configFile: path.join(userData, 'config.json'),
    manifestFile: path.join(userData, 'bin', 'server.json'),
    serverLogFile: path.join(userData, 'logs', 'atlas-server.log'),
    defaultDataDir: path.join(home, 'Atlas'),
  };
}
