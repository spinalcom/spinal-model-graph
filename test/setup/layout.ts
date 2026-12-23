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

// What each test file starts with (vitest setupFiles): the layout of the nodes of the run (GRAPH_LAYOUT: classic,
// native; without it the library chooses, classic with no hub) and, with GRAPH_HUB=1, a connection to the hub of
// test/setup/hub.ts where every node the tests make is stored: the changes of links the tests make then really run
// on the hub, and what the hub refuses fails the file (afterAll).

import { appendFileSync } from 'fs';
import { FileSystem, Lst, spinalCore } from 'spinal-core-connectorjs';
import { afterAll, expect } from 'vitest';
import { _testHooks, graphLayout, graphReady, graphSettled, setGraphLayout } from '../../src';

const wanted = process.env.GRAPH_LAYOUT;
const withHub = process.env.GRAPH_HUB === '1' && !!process.env.GRAPH_HUB_PORT;
/** this run is connected to a hub (GRAPH_HUB=1) */
export const WITH_HUB = withHub;
/** the layout of the nodes of this run */
export const LAYOUT: 'classic' | 'native' = wanted === 'native' ? 'native' : 'classic';

let conn: FileSystem | undefined;
/** what the hub refused although the test expected it (a file says so with expectRefusals) */
let expected = 0;
export function expectRefusals(count: number): void {
  expected += count;
}

if (!withHub) {
  if (wanted === 'native' || wanted === 'classic') setGraphLayout(wanted);
} else {
  // (before the test file is loaded: the nodes it makes as it loads are nodes of the run too)
  conn = spinalCore.connect(
    `http://168:${process.env.GRAPH_HUB_PASSWORD}@127.0.0.1:${process.env.GRAPH_HUB_PORT}/`
  );
  const layout = await graphReady(conn);
  if (layout !== LAYOUT) throw new Error(`the hub of the run gives the layout ${layout}, ${LAYOUT} was asked`);
  // every node made from here on is held by a list stored on the hub: it is sent with the next request
  const holder = new Lst();
  await new Promise<void>((resolve, reject) =>
    spinalCore.store(conn!, holder, `/__users__/admin/nodes-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      () => resolve(), () => reject(new Error('the list of the nodes of the tests was not stored')))
  );
  _testHooks.created = (node: any): void => {
    holder.push(node);
  };

  afterAll(async () => {
    _testHooks.created = undefined;
    // what the tests changed has left and was answered
    const startedAt = Date.now();
    let refused = await graphSettled();
    while ((FileSystem._objects_to_send.size > 0 || (FileSystem as any)._sending_data) && Date.now() - startedAt < 60000) {
      await new Promise((r) => setTimeout(r, 50));
    }
    refused = refused.concat(await graphSettled());
    expect(graphLayout(conn)).toBe(LAYOUT);
    // the nodes of the file are on the hub: each has the id the hub gave it
    let stored = 0;
    for (let i = 0; i < holder.length; i++) {
      const id = (holder[i] as any)._server_id;
      if (typeof id === 'number' && id > 0 && (id & 3) === 0) stored++;
    }
    // (GRAPH_HUB_STATS: a file that gets one line per test file)
    if (process.env.GRAPH_HUB_STATS) {
      appendFileSync(
        process.env.GRAPH_HUB_STATS,
        `${expect.getState().testPath?.split('/test/')[1]}: ${holder.length} nodes made, ${stored} on the hub, ` +
          `${refused.length} change(s) refused by the hub${refused.map((r) => `\n    ${r.what}: ${r.error?.message}`).join('')}\n`
      );
    }
    expect(stored).toBe(holder.length);
    if (refused.length !== expected) {
      throw new Error(
        `the hub refused ${refused.length} change(s) of links (${expected} expected): ` +
          refused.slice(0, 5).map((r) => `${r.what}: ${r.error?.message}`).join(' | ')
      );
    }
  }, 120000);
}
