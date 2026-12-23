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

// The hub of a run of the suite (vitest globalSetup). With GRAPH_HUB=1 and SPINALHUB_BIN, one hub is started for the
// run, in a folder of its own, on 127.0.0.1; test/setup/layout.ts connects each test file to it. GRAPH_LAYOUT=native
// starts it with --graph-native (SpinalHub 4.7.0: it keeps the nodes as models of its own from its first start).
//
//   npx vitest run                                          the suite in memory, classic layout (as it always ran)
//   GRAPH_LAYOUT=native npx vitest run                      in memory, the nodes laid out as nodes of the hub
//   GRAPH_HUB=1 SPINALHUB_BIN=... npx vitest run            every node the tests make is stored on a real hub
//   GRAPH_HUB=1 GRAPH_LAYOUT=native SPINALHUB_BIN=... npx vitest run      ... on a hub that keeps its nodes

import { ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';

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

let proc: ChildProcess | null = null;
let dir = '';

export async function setup(): Promise<void> {
  if (process.env.GRAPH_HUB !== '1') return;
  const bin = process.env.SPINALHUB_BIN;
  if (!bin || !fs.existsSync(bin)) throw new Error('GRAPH_HUB=1 needs SPINALHUB_BIN, the path of a spinalhub binary');
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'model-graph-hub-'));
  fs.mkdirSync(path.join(dir, 'memory'));
  fs.mkdirSync(path.join(dir, 'html'));
  const port = await freePort();
  const password = Math.random().toString(36).slice(2, 14);
  const args = ['-b', 'html', '--db-file', 'memory/dump.db', '--db-dir', 'memory/data.db', '-p', String(port),
    '-q', String(await freePort()), '-t', '2', '-x', password, '-w', `${password}-root`, '-r', `${password}-user`];
  if (process.env.GRAPH_LAYOUT === 'native') args.push('--graph-native');
  if (process.env.GRAPH_HUB_ARGS) args.push(...process.env.GRAPH_HUB_ARGS.split(' ').filter(Boolean));
  const log = fs.openSync(path.join(dir, 'hub.log'), 'a');
  proc = spawn(bin, args, { cwd: dir, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  const startedAt = Date.now();
  while (!(await canConnect(port))) {
    if (proc.exitCode !== null) throw new Error(`the hub exited at start (${proc.exitCode})`);
    if (Date.now() - startedAt > 20000) throw new Error('the hub did not start');
    await sleep(50);
  }
  // (the test files run in workers started after this: they inherit the environment)
  process.env.GRAPH_HUB_PORT = String(port);
  process.env.GRAPH_HUB_PASSWORD = password;
}

export async function teardown(): Promise<void> {
  const p = proc;
  proc = null;
  if (p && p.exitCode === null && p.signalCode === null) {
    const exited = new Promise((resolve) => p.once('exit', resolve));
    p.kill('SIGTERM');
    const killer = setTimeout(() => p.kill('SIGKILL'), 20000);
    await exited;
    clearTimeout(killer);
  }
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
}
