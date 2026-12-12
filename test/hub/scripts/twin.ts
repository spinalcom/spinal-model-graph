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


// A SpinalTwin built through the library for the graph search tests and bench: a spatial context (buildings,
// floors, rooms, BIM objects), a network context (devices, endpoints), a groups context sharing rooms, links out of
// the contexts and cycles, every relation type.

import {
  SpinalContext,
  SpinalGraph,
  SpinalNode,
  SPINAL_RELATION_LST_PTR_LST_TYPE,
  SPINAL_RELATION_LST_PTR_TYPE,
  SPINAL_RELATION_PTR_LST_TYPE,
  SPINAL_RELATION_TYPE,
} from '../../../src';

export interface TwinScale {
  buildings: number;
  floors: number;
  rooms: number;
  bims: number;
  devices: number;
  endpoints: number;
}

export const SMALL: TwinScale = { buildings: 2, floors: 3, rooms: 6, bims: 3, devices: 4, endpoints: 12 };

export interface Twin {
  graph: SpinalGraph;
  spatial: SpinalContext;
  network: SpinalContext;
  groups: SpinalContext;
  nodes: SpinalNode[];
}

const ROOMS = ['Salle de réunion', 'Bureau', 'Cafétéria', 'SALLE TECHNIQUE', 'Œil-de-bœuf'];
const ENDPOINTS = ['Température', 'TEMPÉRATURE ambiante', 'Humidité', 'Consigne', 'CO2', 'Présence'];

export async function buildTwin(s: TwinScale = SMALL): Promise<Twin> {
  // big twins: keep the relation types asked (no upgrade to LstPtrLst while adding)
  const nodes: SpinalNode[] = [];
  const node = <T extends SpinalNode>(n: T): T => (nodes.push(n), n);
  const graph = node(new SpinalGraph('Graphe'));
  const spatial = node(new SpinalContext('Spatial', 'geographicContext'));
  const network = node(new SpinalContext('Réseau', 'Network'));
  const groups = node(new SpinalContext('Groupes', 'roomGroupContext'));
  await graph.addContext(spatial);
  await graph.addContext(network);
  await graph.addContext(groups);

  const rooms: SpinalNode[] = [];
  let dbid = 0;
  for (let b = 0; b < s.buildings; b++) {
    const building = node(new SpinalNode(`Bâtiment ${b}`, 'geographicBuilding'));
    await spatial.addChildInContext(building, 'hasGeographicBuilding', SPINAL_RELATION_PTR_LST_TYPE, spatial);
    for (let f = 0; f < s.floors; f++) {
      const floor = node(new SpinalNode(`Étage ${b}-${f}`, 'geographicFloor'));
      await building.addChildInContext(floor, 'hasGeographicFloor', SPINAL_RELATION_PTR_LST_TYPE, spatial);
      for (let r = 0; r < s.rooms; r++) {
        const room = node(new SpinalNode(`${ROOMS[r % ROOMS.length]} ${b}-${f}-${r}`, 'geographicRoom'));
        room.info.add_attr('area', 10 + r + 0.5);
        await floor.addChildInContext(room, 'hasGeographicRoom', SPINAL_RELATION_LST_PTR_TYPE, spatial);
        rooms.push(room);
        for (let o = 0; o < s.bims; o++) {
          const bim = node(new SpinalNode(`Objet ${dbid}`, 'BIMObject'));
          bim.info.add_attr({ dbid: dbid++, bimFileId: `file-${(b + o) % 2}` });
          if (o < s.bims - 1 || s.bims === 1) {
            await room.addChildInContext(bim, 'hasBimObject', SPINAL_RELATION_LST_PTR_LST_TYPE, spatial);
          } else {
            // out of the context
            await room.addChild(bim, 'hasReferenceObject', SPINAL_RELATION_TYPE);
          }
        }
      }
    }
  }

  const endpoints: SpinalNode[] = [];
  for (let d = 0; d < s.devices; d++) {
    const device = node(new SpinalNode(`Automate ${d}`, 'BmsDevice'));
    await network.addChildInContext(device, 'hasBmsDevice', SPINAL_RELATION_LST_PTR_LST_TYPE, network);
    for (let e = 0; e < s.endpoints; e++) {
      const ep = node(new SpinalNode(`${ENDPOINTS[e % ENDPOINTS.length]} ${d}-${e}`, 'BmsEndpoint'));
      ep.info.add_attr({ dbid: e, active: e % 3 === 0 });
      await device.addChildInContext(
        ep,
        'hasBmsEndpoint',
        d % 2 ? SPINAL_RELATION_TYPE : SPINAL_RELATION_LST_PTR_TYPE,
        network
      );
      endpoints.push(ep);
    }
  }

  // links out of the contexts and cycles: a room points to endpoints, an endpoint back to its room
  for (let i = 0; i < endpoints.length && rooms.length; i += 3) {
    const room = rooms[(i * 7) % rooms.length];
    await room.addChild(endpoints[i], 'hasEndPoint', SPINAL_RELATION_LST_PTR_TYPE);
    await endpoints[i].addChild(room, 'isLocatedIn', SPINAL_RELATION_TYPE);
  }

  // a second context sharing rooms
  const nGroups = Math.max(1, Math.floor(rooms.length / 10));
  for (let g = 0; g < nGroups; g++) {
    const group = node(new SpinalNode(`Groupe ${g}`, 'roomGroup'));
    await groups.addChildInContext(group, 'hasGroup', SPINAL_RELATION_PTR_LST_TYPE, groups);
    for (let i = g; i < rooms.length; i += nGroups * 2) {
      await group.addChildInContext(rooms[i], 'groupHasRoom', SPINAL_RELATION_LST_PTR_TYPE, groups);
    }
  }
  return { graph, spatial, network, groups, nodes };
}
