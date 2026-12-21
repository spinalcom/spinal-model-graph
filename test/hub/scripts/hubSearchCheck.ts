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


// Graph search through the library against a real hub, in a program of its own (the models of a connector are per
// program). Run with vite-node:
//
//   vite-node test/hub/scripts/hubSearchCheck.ts store <port> <password> [scale json]
//     builds the twin through the library and stores it in /__users__/admin/twin; prints { nodes, buildMs, storeMs }
//   (HUB_USER: a user id other than the admin 168; TWIN_PATH: another place than /__users__/admin/twin; ONLY=hub or
//   ONLY=client: one side only, for timings)
//   vite-node test/hub/scripts/hubSearchCheck.ts compare <port> <password> [query names, comma separated]
//     starts with nothing in memory, loads the twin, then for each query runs the ...OnHub method first, then the
//     method without OnHub (the client walk); prints the server ids each gave, the times, the hub searches made

import http from 'http';
import { FileSystem, spinalCore } from 'spinal-core-connectorjs';
import { SpinalContext, SpinalGraph, SpinalNode } from '../../../src';
import { buildTwin, SMALL } from './twin';

const [mode, port, password, arg] = process.argv.slice(2);
const realExit = process.exit.bind(process);
const TWIN_PATH = process.env.TWIN_PATH || '/__users__/admin/twin';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ids = (nodes: (SpinalNode | undefined)[]) => nodes.map((n) => (n ? n._server_id : null));
const classified = (c: { types: string[]; data: { [t: string]: SpinalNode[] } }) =>
  c.types.map((t) => [t, ids(c.data[t])]);
const lower = (n: SpinalNode) => n.getName().get().toLowerCase();

interface Loaded {
  graph: SpinalGraph;
  spatial: SpinalContext;
  network: SpinalContext;
  groups: SpinalContext;
}
type Query = (t: Loaded) => Promise<{ hub: () => Promise<unknown>; client: () => Promise<unknown> }>;

// each: the OnHub call and the call it stands for, both giving server ids
const QUERIES: { [name: string]: Query } = {
  roomsInSpatial: async ({ spatial }) => ({
    hub: async () => ids(await spatial.findInContextByTypeOnHub(spatial, 'geographicRoom')),
    client: async () => ids(await spatial.findInContextByType(spatial, 'geographicRoom')),
  }),
  wholeGraph: async ({ graph }) => ({
    hub: async () => ids(await graph.findOnHub([])),
    client: async () => ids(await graph.find([])),
  }),
  floorsAndRooms: async ({ spatial }) => ({
    hub: async () => ids(await spatial.findInContextOnHub(spatial, { types: ['geographicFloor', 'geographicRoom'] })),
    client: async () =>
      ids(await spatial.findInContext(spatial, (n) => ['geographicFloor', 'geographicRoom'].includes(n.getType().get()))),
  }),
  bimsOfFile: async ({ graph }) => ({
    hub: async () => ids(await graph.findOnHub([], { types: 'BIMObject', info: { bimFileId: 'file-1' } })),
    client: async () =>
      ids(await graph.find([], (n) => n.getType().get() === 'BIMObject' && (n.info as any).bimFileId?.get() === 'file-1')),
  }),
  temperatures: async ({ network }) => ({
    hub: async () =>
      ids(
        await network.findInContextOnHub(network, {
          types: 'BmsEndpoint',
          name: { contains: 'température', caseInsensitive: true },
        })
      ),
    client: async () =>
      ids(await network.findInContext(network, (n) => n.getType().get() === 'BmsEndpoint' && lower(n).includes('température'))),
  }),
  networkFromGraph: async ({ graph, network }) => ({
    // the graph's relation to its contexts is in no context
    hub: async () => ids(await graph.findInContextByTypeOnHub(network, 'BmsEndpoint')),
    client: async () => ids(await graph.findInContextByType(network, 'BmsEndpoint')),
  }),
  nameEquals: async ({ spatial }) => ({
    hub: async () => ids(await spatial.findOnHub([], { name: 'Œil-de-bœuf 1-2-4' })),
    client: async () => ids(await spatial.find([], (n) => n.getName().get() === 'Œil-de-bœuf 1-2-4')),
  }),
  someRelations: async ({ graph }) => ({
    hub: async () => ids(await graph.findOnHub(['hasContext', 'hasGeographicBuilding'])),
    client: async () => ids(await graph.find(['hasContext', 'hasGeographicBuilding'])),
  }),
  infoNumberBool: async ({ network }) => ({
    hub: async () => ids(await network.findOnHub([], { info: { dbid: 3, active: true } })),
    client: async () =>
      ids(await network.find([], (n) => (n.info as any).dbid?.get() === 3 && (n.info as any).active?.get() === true)),
  }),
  infoDecimal: async ({ spatial }) => ({
    hub: async () => ids(await spatial.findInContextOnHub(spatial, { info: { area: 12.5 } })),
    client: async () => ids(await spatial.findInContext(spatial, (n) => (n.info as any).area?.get() === 12.5)),
  }),
  byId: async ({ graph, spatial }) => {
    const rooms = await spatial.findInContextByType(spatial, 'geographicRoom');
    const id = rooms[rooms.length - 1].getId().get();
    return {
      hub: async () => ids([await graph.findByIdOnHub(id)]),
      client: async () => ids([(await graph.find([], (n, stop) => n.getId().get() === id && (stop!(), true)))[0]]),
    };
  },
  oneInContext: async ({ spatial }) => ({
    hub: async () => ids([await spatial.findOneInContextOnHub(spatial, { types: 'BIMObject' })]),
    client: async () => ids([await spatial.findOneInContext(spatial, (n) => n.getType().get() === 'BIMObject')]),
  }),
  classifyInContext: async ({ spatial }) => ({
    hub: async () => classified(await spatial.browseAndClassifyByTypeInContextOnHub(spatial)),
    client: async () => classified(await spatial.browseAndClassifyByTypeInContext(spatial)),
  }),
  classify: async ({ graph }) => {
    const rels = ['hasContext', 'hasGeographicBuilding', 'hasGeographicFloor', 'hasBmsDevice'];
    return {
      hub: async () => classified(await graph.browseAndClassifyByTypeOnHub(rels)),
      client: async () => classified(await graph.browseAndClassifyByType(rels)),
    };
  },
  byType: async ({ spatial }) => {
    const rels = ['hasGeographicBuilding', 'hasGeographicFloor', 'hasGeographicRoom'];
    return {
      hub: async () => ids(await spatial.findByTypeOnHub(rels, 'geographicRoom')),
      client: async () => ids(await spatial.findByType(rels, 'geographicRoom')),
    };
  },
  limit: async ({ graph }) => ({
    hub: async () => ids(await graph.findOnHub([], {}, { limit: 7 })),
    client: async () => ids((await graph.find([])).slice(0, 7)),
  }),
  regexp: async ({ spatial }) => ({
    // the client walk (no regular expressions on the hub)
    hub: async () => ids(await spatial.findOnHub(/^hasGeographic/, { types: 'geographicRoom' })),
    client: async () => ids(await spatial.findByType(/^hasGeographic/ as any, 'geographicRoom')),
  }),
  groupRooms: async ({ groups }) => ({
    hub: async () => ids(await groups.findInContextByTypeOnHub(groups, 'geographicRoom')),
    client: async () => ids(await groups.findInContextByType(groups, 'geographicRoom')),
  }),
  // the bench (ROOM_ID: lastRoomId of store), nothing loaded before the timed call
  roomById: async ({ graph }) => ({
    hub: async () => ids([await graph.findByIdOnHub(process.env.ROOM_ID!)]),
    client: async () => {
      const id = process.env.ROOM_ID;
      return ids([(await graph.find([], (n, stop) => n.getId().get() === id && (stop!(), true)))[0]]);
    },
  }),
  fromARoom: async ({ spatial }) => {
    const room = (await spatial.findInContextByType(spatial, 'geographicRoom'))[0];
    return {
      hub: async () => ids(await room.findOnHub([])),
      client: async () => ids(await room.find([])),
    };
  },
  // the items of the rooms answered by the hub (node query, graph-search-data): their dynamicId, nothing loaded; on a
  // hub without it, the client walk (dataOnHub does not walk on the client itself)
  dataOnHub: async ({ spatial }) => ({
    hub: async () => {
      try {
        const res = await spatial.dataOnHub({ context: spatial, types: 'geographicRoom', data: { info: 'name' }, limit: 100000 });
        return res.items.map((item: any) => item.dynamicId);
      } catch (e: any) {
        if (e.code !== 'unsupported') throw e;
        return ids(await spatial.findInContextByType(spatial, 'geographicRoom'));
      }
    },
    client: async () => ids(await spatial.findInContextByType(spatial, 'geographicRoom')),
  }),
};

function connect() {
  (process as any).exit = (code?: number) => {
    if (code) console.error(`connector exit ${code}`);
  };
  return spinalCore.connect(`http://${process.env.HUB_USER || 168}:${password}@127.0.0.1:${port}/`);
}

async function store() {
  const conn = connect();
  const scale = arg ? JSON.parse(arg) : SMALL;
  let t = Date.now();
  SpinalNode.DISABLE_UPGRADE_TO_LST_PTR_LST = true;
  const twin = await buildTwin(scale);
  const buildMs = Date.now() - t;
  t = Date.now();
  await new Promise<void>((resolve, reject) =>
    spinalCore.store(conn, twin.graph, TWIN_PATH, () => resolve(), reject)
  );
  const fs: any = FileSystem;
  const synced = () =>
    twin.nodes.every((n) => n._server_id > 0 && n._server_id % 4 === 0) &&
    !(conn as any)._data_to_send.length &&
    !fs._objects_to_send.size &&
    !fs._sending_data;
  const started = Date.now();
  while (!synced()) {
    if (Date.now() - started > 1800000) throw new Error('the twin was not stored');
    await sleep(100);
  }
  // one more round trip so the last batch is applied
  await (conn as any).load_ptr(twin.graph._server_id);
  await sleep(500);
  const rooms = twin.nodes.filter((n) => n.getType().get() === 'geographicRoom');
  return { nodes: twin.nodes.length, buildMs, storeMs: Date.now() - t, lastRoomId: rooms[rooms.length - 1].getId().get() };
}

async function compare() {
  const conn: any = connect();
  const graph = await spinalCore.load<SpinalGraph>(conn, TWIN_PATH);
  const [spatial, network, groups] = await Promise.all(
    ['Spatial', 'Réseau', 'Groupes'].map((n) => graph.getContext(n))
  );
  const loaded = { graph, spatial, network, groups } as Loaded;
  // the searches the hub made, and how they ended
  const fs: any = FileSystem.get_inst();
  const searches: string[] = [];
  let searchMs = 0;
  // the requests to the hub (the round trips a remote hub would cost)
  let requests = 0;
  const request = http.request;
  (http as any).request = (...a: any[]) => (requests++, (request as any)(...a));
  if (typeof fs.find_nodes === 'function') {
    const find = fs.find_nodes.bind(fs);
    fs.find_nodes = async (...a: any[]) => {
      const t = Date.now();
      try {
        const res = await find(...a);
        searchMs += Date.now() - t;
        searches.push(res.truncated ? 'truncated' : 'ok');
        return res;
      } catch (e: any) {
        searches.push(e.code || e.message);
        throw e;
      }
    };
  }
  const models = () => {
    // a ModelTable since 2.7.0, FileSystem._objects (a plain object) before
    const fs: any = FileSystem;
    return fs._models ? fs._models.count() : Object.keys(fs._objects).length;
  };
  const names = arg ? arg.split(',') : Object.keys(QUERIES).filter((n) => n !== 'roomById' || process.env.ROOM_ID);
  const results: any[] = [];
  for (const name of names) {
    const q = await QUERIES[name](loaded);
    searches.length = 0;
    searchMs = 0;
    const requestsBefore = requests;
    const modelsBefore = models();
    // ONLY=hub or ONLY=client: one of the two (the bench, each in a program of its own)
    const only = process.env.ONLY;
    let t = Date.now();
    const hub = only === 'client' ? null : await q.hub();
    const hubMs = Date.now() - t;
    const modelsAfterHub = models();
    const hubSearches = [...searches];
    const hubRequests = requests - requestsBefore;
    t = Date.now();
    const client = only === 'hub' ? null : await q.client();
    const clientMs = Date.now() - t;
    const clientRequests = requests - requestsBefore - hubRequests;
    results.push({
      searchMs,
      hubRequests,
      clientRequests,
      name,
      hub,
      client,
      hubMs,
      clientMs,
      hubSearches,
      modelsBefore,
      modelsAfterHub,
      modelsAfterClient: models(),
    });
  }
  return { version: conn._hub_version, results };
}

(async () => {
  try {
    const out = mode === 'store' ? await store() : await compare();
    console.log(`RESULT ${JSON.stringify(out)}`);
    realExit(0);
  } catch (e: any) {
    console.error(e && e.stack ? e.stack : e);
    realExit(1);
  }
})();
