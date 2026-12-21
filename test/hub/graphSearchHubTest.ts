/*
 * Copyright 2026 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Software license Agreement ("Agreement")
 * carefully.
 *
 * This Agreement is a legally binding contract between
 * the Licensee (as defined below) and SpinalCom that
 * sets forth the terms and conditions that govern your
 * use of the Program. By installing and/or using the
 * Program, you agree to abide by all the terms and
 * conditions stated or referenced herein.
 *
 * If you do not agree to abide by these terms and
 * conditions, do not demonstrate your acceptance and do
 * not install or use the Program.
 * You should have received a copy of the license along
 * with this file. If not, see
 * <http://resources.spinalcom.com/licenses.pdf>.
 */


// The ...OnHub methods against real hubs: the twin of scripts/twin.ts built through the library and stored by one
// program, searched by another started with nothing in memory (scripts/hubSearchCheck.ts): each OnHub method must
// give the nodes of the method it stands for, in the same order, through a hub search. Then the client walk when
// the hub stops at its budget, and against a hub without graph search. Skipped without the binaries:
//
//   SPINALHUB_BIN=/path/to/spinalhub (4.6.0 with graph-search) [SPINALHUB_OLD_BIN=/path/to/spinalhub_4.5.0] \
//     npx vitest run test/hub
//
// spinal-core-connectorjs must have find_nodes (2.8.0): else every search is the client walk and the test says so.

import { execFile, spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import { afterAll, describe, expect, it } from 'vitest';

const BIN = process.env.SPINALHUB_BIN;
const OLD_BIN = process.env.SPINALHUB_OLD_BIN;
const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(__dirname, 'scripts', 'hubSearchCheck.ts');
const VITE_NODE = path.join(ROOT, 'node_modules', '.bin', 'vite-node');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const freePort = (): Promise<number> =>
  new Promise((resolve) => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
const canConnect = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });
const get = (port: number, target: string): Promise<string> =>
  new Promise((resolve, reject) =>
    http
      .get({ host: '127.0.0.1', port, path: target, agent: false }, (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve(data));
      })
      .on('error', reject)
  );

class Hub {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'smg-graph-search-'));
  password = Math.random().toString(36).slice(2, 14);
  port = 0;
  proc: ChildProcess | null = null;
  constructor(private binary: string, private options: string[] = []) {}
  async start() {
    this.port = await freePort();
    fs.mkdirSync(path.join(this.dir, 'memory'), { recursive: true });
    fs.mkdirSync(path.join(this.dir, 'html'), { recursive: true });
    this.proc = spawn(
      this.binary,
      ['-b', 'html', '--db-file', 'memory/dump.db', '--db-dir', 'memory/data.db', '-p', String(this.port),
        '-q', String(await freePort()), '-t', '2', '-x', this.password, '-d', '*/2 * * * * *', ...this.options],
      { cwd: this.dir, stdio: 'ignore' }
    );
    const started = Date.now();
    while (!(await canConnect(this.port))) {
      if (this.proc.exitCode !== null) throw new Error('the hub exited at start');
      if (Date.now() - started > 20000) throw new Error('the hub did not start');
      await sleep(50);
    }
  }
  async stop() {
    const proc = this.proc;
    this.proc = null;
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const exited = new Promise((r) => proc.once('exit', r));
      proc.kill('SIGTERM');
      const killer = setTimeout(() => proc.kill('SIGKILL'), 20000);
      await exited;
      clearTimeout(killer);
    }
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

function run(hub: Hub, mode: string, env: NodeJS.ProcessEnv = {}, password = hub.password, arg?: string): Promise<any> {
  const args = [SCRIPT, mode, String(hub.port), password, ...(arg ? [arg] : [])];
  return new Promise((resolve, reject) =>
    execFile(VITE_NODE, args, { cwd: ROOT, timeout: 120000, maxBuffer: 64 << 20, env: { ...process.env, ...env } },
      (error, stdout, stderr) => {
        const line = stdout.split('\n').find((l) => l.startsWith('RESULT '));
        if (error || !line) return reject(new Error(`${mode}: ${error?.message}\n${stderr}`));
        resolve(JSON.parse(line.slice(7)));
      })
  );
}

const connectorHasSearch = (() => {
  try {
    const { FileSystem } = require('spinal-core-connectorjs');
    return typeof FileSystem.prototype.find_nodes === 'function';
  } catch {
    return false;
  }
})();

/** every query gave the same server ids both ways */
function expectSame(out: any, queries = 16) {
  expect(out.results.length).toBeGreaterThanOrEqual(queries);
  for (const r of out.results) {
    expect(r.hub, r.name).toEqual(r.client);
  }
}

const hubs: Hub[] = [];
afterAll(async () => {
  for (const hub of hubs) await hub.stop();
});

describe.skipIf(!BIN || !fs.existsSync(BIN))('graph search through the library, with a hub with graph search', () => {
  it('the connector has find_nodes', () => {
    expect(connectorHasSearch, 'spinal-core-connectorjs >= 2.8.0 (graph-search) needed').toBe(true);
  });

  it('gives the nodes of the client walk, in the same order, searched on the hub (admin)', { timeout: 300000 }, async () => {
    const hub = new Hub(BIN!);
    hubs.push(hub);
    await hub.start();
    const stored = await run(hub, 'store');
    expect(stored.nodes).toBeGreaterThan(200);
    const out = await run(hub, 'compare');
    // SpinalHub 4.6.6 alpha or later
    expect(out.version[0] * 1e6 + out.version[1] * 1e3 + out.version[2]).toBeGreaterThanOrEqual(4006006);
    expectSame(out);
    for (const r of out.results) {
      if (r.name === 'regexp') expect(r.hubSearches, r.name).toEqual([]);
      else if (r.name === 'limit' || r.name === 'oneInContext') expect(r.hubSearches, r.name).toEqual(['truncated']);
      else expect(r.hubSearches, r.name).toEqual(['ok']);
      expect(Array.isArray(r.hub) ? r.hub.length : 0, r.name).toBeGreaterThanOrEqual(r.name === 'networkFromGraph' ? 0 : 1);
    }
    // the first search loads only the rooms (with what each holds), not the walk to them
    const rooms = out.results[0];
    expect(rooms.name).toBe('roomsInSpatial');
    expect(rooms.modelsAfterHub - rooms.modelsBefore).toBeLessThan(rooms.modelsAfterClient - rooms.modelsBefore);

    // a user who is not an admin, on a twin of their own
    // since SpinalHub 4.3 an account is made with an admin's id and password
    await get(hub.port, `/get_new_account?e=smg@test&p=smg_pw123&cp=smg_pw123&a=168&ap=${encodeURIComponent(hub.password)}`);
    const user = (await get(hub.port, '/get_user_id?u=smg@test&p=smg_pw123')).split(' ')[0];
    const env = { HUB_USER: user, TWIN_PATH: '/__users__/smg@test/twin' };
    await run(hub, 'store', env, 'smg_pw123');
    const mine = await run(hub, 'compare', env, 'smg_pw123');
    expectSame(mine);
    expect(mine.results.filter((r: any) => r.hubSearches[0] === 'ok').length).toBeGreaterThan(15);
  });

  it('walks on the client when the hub stops at its budget', { timeout: 300000 }, async () => {
    const hub = new Hub(BIN!, ['--search-max-nodes', '100']);
    hubs.push(hub);
    await hub.start();
    await run(hub, 'store');
    const out = await run(hub, 'compare', {}, hub.password, 'wholeGraph,roomsInSpatial,fromARoom');
    expectSame(out, 3);
    expect(out.results[0].hub.length).toBeGreaterThan(100);
    expect(out.results[0].hubSearches).toEqual(['truncated']); // then the client walk
    expect(out.results[2].hubSearches).toEqual(['ok']);
  });
});

describe.skipIf(!OLD_BIN || !fs.existsSync(OLD_BIN))('graph search through the library, with a hub without it', () => {
  it('walks on the client: the same nodes as the methods without OnHub', { timeout: 300000 }, async () => {
    const hub = new Hub(OLD_BIN!);
    hubs.push(hub);
    await hub.start();
    await run(hub, 'store');
    const out = await run(hub, 'compare');
    expectSame(out);
    for (const r of out.results) {
      expect(r.hubSearches, r.name).toEqual(r.name === 'regexp' || !connectorHasSearch ? [] : ['unsupported']);
    }
  });
});
