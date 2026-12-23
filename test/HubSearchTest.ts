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


// The ...OnHub methods without a hub: the client walk they fall back to, their checks, and the paths of a search
// with a stand-in for the connection (the real hub: test/hub).

import { FileSystem } from 'spinal-core-connectorjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { foldName, HUB_SEARCH_MAX_LIMIT, SpinalNode } from '../src';
import { hubQueryPredicate } from '../src/HubSearch';
import { buildTwin } from './hub/scripts/twin';
import { WITH_HUB } from './setup/layout';

const names = (nodes: (SpinalNode | undefined)[]) => nodes.map((n) => n && n.getName().get());

/** a connection whose hub answers with the nodes of the client walk, given numbers of their own */
function fakeHub(answer?: (ids: number[]) => { ids: number[]; truncated: boolean }, error?: any) {
  const table = new Map<number, SpinalNode>();
  const idOf = new Map<SpinalNode, number>();
  const id = (n: SpinalNode) => {
    if (!idOf.has(n)) {
      idOf.set(n, (idOf.size + 1) * 4);
      table.set(idOf.get(n)!, n);
    }
    return idOf.get(n)!;
  };
  const calls: any[] = [];
  const fs = {
    calls,
    async find_nodes(root: SpinalNode, query: any) {
      calls.push(query);
      if (error) throw error;
      // the hub's walk: the client walk of the library
      const found = query.context
        ? await root.findInContext(query.context, hubQueryPredicate(query))
        : await root.find(query.relations || [], hubQueryPredicate(query));
      const ids = found.map(id);
      const res = answer ? answer(ids) : { ids: ids.slice(0, query.limit), truncated: ids.length > query.limit };
      return { ...res, visited: 99 };
    },
    async load_ptrs(ids: number[]) {
      return ids.map((i) => table.get(i));
    },
  };
  vi.spyOn(FileSystem, 'get_inst').mockReturnValue(fs as any);
  return fs;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('graph search on the hub: foldName', () => {
  it('folds the capitals the hub folds, and only those', () => {
    expect(foldName('TEMPÉRATURE ambiante')).toBe('température ambiante');
    expect(foldName('ŒIL-DE-BŒUF Ÿ Ł Ž')).toBe('œil-de-bœuf ÿ ł ž');
    expect(foldName('ΑΒΓ ДОМ Ё Ђ')).toBe('αβγ дом ё ђ');
    expect(foldName('İ × ß ǅ 😀 Ꭰ')).toBe('İ × ß ǅ 😀 Ꭰ');
  });
});

describe('graph search on the hub: the query', () => {
  it('matches as the hub does: === by kind of value, name equal, contains, folded', async () => {
    const node = new SpinalNode('Salle TECHNIQUE', 'geographicRoom');
    node.info.add_attr({ dbid: 3, code: '3', active: false });
    const match = (q: any) => hubQueryPredicate(q)(node);
    expect(match({})).toBe(true);
    expect(match({ types: ['x', 'geographicRoom'] })).toBe(true);
    expect(match({ types: 'x' })).toBe(false);
    expect(match({ id: node.getId().get() })).toBe(true);
    expect(match({ name: 'Salle TECHNIQUE' })).toBe(true);
    expect(match({ name: 'salle technique' })).toBe(false);
    expect(match({ name: { equals: 'salle technique', caseInsensitive: true } })).toBe(true);
    expect(match({ name: { contains: 'TECH' } })).toBe(true);
    expect(match({ name: { contains: 'tech' } })).toBe(false);
    expect(match({ name: { contains: 'tech', caseInsensitive: true } })).toBe(true);
    expect(match({ info: { dbid: 3, code: '3', active: false } })).toBe(true);
    expect(match({ info: { dbid: '3' } })).toBe(false);
    expect(match({ info: { code: 3 } })).toBe(false);
    expect(match({ info: { active: 0 } })).toBe(false);
    expect(match({ info: { missing: 1 } })).toBe(false);
  });

  it('refuses malformed searches', async () => {
    const node = new SpinalNode();
    const context = (await buildTwin({ buildings: 1, floors: 1, rooms: 1, bims: 1, devices: 1, endpoints: 1 })).spatial;
    await expect(node.searchOnHub({ name: {} as any })).rejects.toThrow(TypeError);
    await expect(node.searchOnHub({ name: { equals: 'a', contains: 'b' } })).rejects.toThrow(TypeError);
    await expect(node.searchOnHub({ types: [1 as any] })).rejects.toThrow(TypeError);
    await expect(node.searchOnHub({ info: { a: null as any } })).rejects.toThrow(TypeError);
    await expect(node.searchOnHub({ limit: 0 })).rejects.toThrow(TypeError);
    await expect(node.searchOnHub({ context: node as any })).rejects.toThrow(TypeError);
    await expect(node.searchOnHub({ context, relations: 'a' })).rejects.toThrow(TypeError);
    await expect(node.findInContextOnHub(node as any)).rejects.toThrow(TypeError);
    await expect(node.findByIdOnHub(3 as any)).rejects.toThrow(TypeError);
  });
});

describe('graph search on the hub: the client walk when there is no hub', () => {
  // (these two assume there is no connection: a run with a hub has one)
  it.skipIf(WITH_HUB)('gives what the methods without OnHub give', async () => {
    const { graph, spatial, network } = await buildTwin();
    const res = await spatial.searchOnHub({ context: spatial, types: 'geographicRoom' });
    expect(res.onHub).toBe(false);
    expect(res.why).toBe('no-connection');
    expect(res.nodes).toEqual(await spatial.findInContextByType(spatial, 'geographicRoom'));
    expect(await graph.findOnHub()).toEqual(await graph.find([]));
    expect(await graph.findByTypeOnHub(['hasContext', 'hasBmsDevice'], 'BmsDevice')).toEqual(
      await graph.findByType(['hasContext', 'hasBmsDevice'], 'BmsDevice')
    );
    expect(await network.findInContextOnHub(network, { name: { contains: 'température', caseInsensitive: true } })).toEqual(
      await network.findInContext(network, (n) => n.getName().get().toLowerCase().includes('température'))
    );
    expect(await graph.findOnHub([], {}, { limit: 5 })).toEqual((await graph.find([])).slice(0, 5));
    const rooms = await spatial.findInContextByType(spatial, 'geographicRoom');
    expect(await graph.findByIdOnHub(rooms[3].getId().get())).toBe(rooms[3]);
    expect(await graph.findByIdOnHub('nope')).toBeUndefined();
    expect(await spatial.findOneInContextOnHub(spatial, { types: 'BIMObject' })).toBe(
      await spatial.findOneInContext(spatial, (n) => n.getType().get() === 'BIMObject')
    );
    expect(await spatial.browseAndClassifyByTypeInContextOnHub(spatial)).toEqual(
      await spatial.browseAndClassifyByTypeInContext(spatial)
    );
    expect(await graph.browseAndClassifyByTypeOnHub(['hasContext', 'hasGeographicBuilding'])).toEqual(
      await graph.browseAndClassifyByType(['hasContext', 'hasGeographicBuilding'])
    );
  });

  it.skipIf(WITH_HUB)('rejects instead with fallback false', async () => {
    const { graph } = await buildTwin();
    await expect(graph.findOnHub([], {}, { fallback: false })).rejects.toMatchObject({
      name: 'GraphSearchError',
      code: 'unsupported',
    });
    await expect(graph.findOnHub(/has/, {}, { fallback: false })).rejects.toMatchObject({ code: 'bad-query' });
  });
});

describe('graph search on the hub: the search, with a stand-in for the connection', () => {
  it('asks the hub, loads what it found, in its order', async () => {
    const { graph, spatial } = await buildTwin();
    const fs = fakeHub();
    const res = await spatial.searchOnHub({ context: spatial, types: 'geographicRoom', name: { contains: 'Bureau' } });
    expect(res.onHub).toBe(true);
    expect(res.visited).toBe(99);
    expect(names(res.nodes)).toEqual(
      names(await spatial.findInContext(spatial, (n) => n.getType().get() === 'geographicRoom' && n.getName().get().includes('Bureau')))
    );
    expect(fs.calls[0]).toEqual({
      limit: HUB_SEARCH_MAX_LIMIT,
      types: 'geographicRoom',
      name: { contains: 'Bureau' },
      context: spatial,
    });
    await graph.findOnHub(['hasContext'], { info: { dbid: 1 } }, { limit: 3 });
    expect(fs.calls[1]).toEqual({ limit: 3, relations: ['hasContext'], info: { dbid: 1 } });
    // regular expressions and more than 4 info keys: never sent
    const regexp = await graph.searchOnHub({ relations: [/^has/] });
    expect([regexp.onHub, regexp.why]).toEqual([false, 'regexp']);
    const query = await graph.searchOnHub({ info: { a: 1, b: 1, c: 1, d: 1, e: 1 } });
    expect([query.onHub, query.why]).toEqual([false, 'query']);
    expect(fs.calls.length).toBe(2);
  });

  it('walks when the hub stopped before the end, unless the limit stopped it', async () => {
    const { graph } = await buildTwin();
    const all = await graph.find([]);
    fakeHub((ids) => ({ ids: ids.slice(0, 10), truncated: true }));
    const res = await graph.searchOnHub({});
    expect([res.onHub, res.why, res.nodes]).toEqual([false, 'budget', all]);
    const limited = await graph.searchOnHub({ limit: 10 });
    expect([limited.onHub, limited.truncated, limited.nodes]).toEqual([true, false, all.slice(0, 10)]);
    const partial = await graph.searchOnHub({ fallback: false });
    expect([partial.onHub, partial.truncated, partial.nodes]).toEqual([true, true, all.slice(0, 10)]);
  });

  it('leaves out a node freed before its load', async () => {
    const { graph } = await buildTwin();
    const fs = fakeHub((ids) => ({ ids: [ids[0], 4000000, ids[1]], truncated: false }));
    const all = await graph.find([]);
    expect(await graph.findOnHub()).toEqual(all.slice(0, 2));
    expect(fs.calls.length).toBe(1);
  });

  it('walks after the errors the walk can answer, rethrows the others', async () => {
    const { graph } = await buildTwin();
    const all = await graph.find([]);
    for (const code of ['unsupported', 'unknown', 'refused']) {
      vi.restoreAllMocks();
      fakeHub(undefined, Object.assign(new Error(code), { name: 'GraphSearchError', code }));
      const res = await graph.searchOnHub({});
      expect([res.onHub, res.why, res.nodes]).toEqual([false, code, all]);
      await expect(graph.findOnHub([], {}, { fallback: false })).rejects.toMatchObject({ code });
    }
    vi.restoreAllMocks();
    fakeHub(undefined, Object.assign(new Error('bad'), { name: 'GraphSearchError', code: 'bad-query' }));
    await expect(graph.findOnHub()).rejects.toMatchObject({ code: 'bad-query' });
  });

  it('walks with a connector without graph search', async () => {
    const { graph } = await buildTwin();
    vi.spyOn(FileSystem, 'get_inst').mockReturnValue({} as any);
    const res = await graph.searchOnHub({});
    expect([res.onHub, res.why, res.nodes]).toEqual([false, 'connector', await graph.find([])]);
  });
});
