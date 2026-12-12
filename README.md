# spinal-model-graph

The spinal graph is a data structure, using Spinalcom Model Definitions.

doc/api : https://spinalcom.github.io/spinal-model-graph/

## Searching on the hub (3.1.0)

The `find…` methods walk the graph from the client: every node on the way is loaded, level by level. On a hub with
graph search (SpinalHub 4.6.6 alpha or later, `graph-search` in `PowerBy`) and spinal-core-connectorjs 2.8.0 or later, the
`…OnHub` methods ask the hub to walk the graph in its memory and load only the nodes found. They give the same nodes,
in the same order, as the method they stand for:

| On the hub | Same result as |
|---|---|
| `findOnHub(relationNames, query?, options?)` | `find(relationNames, predicate)` |
| `findByTypeOnHub(relationNames, nodeType)` | `findByType(relationNames, nodeType)` |
| `findInContextOnHub(context, query?, options?)` | `findInContext(context, predicate)` |
| `findInContextByTypeOnHub(context, nodeType)` | `findInContextByType(context, nodeType)` |
| `findOneInContextOnHub(context, query)` | `findOneInContext(context, predicate)` |
| `findByIdOnHub(id, relationNames?)` | the first node of `find(relationNames)` with this `info.id` (a node not loaded yet) |
| `browseAndClassifyByTypeOnHub(relationNames)` | `browseAndClassifyByType(relationNames)` |
| `browseAndClassifyByTypeInContextOnHub(context)` | `browseAndClassifyByTypeInContext(context)` |
| `searchOnHub(search)` | all of the above: the nodes, plus whether the hub searched |

The predicate becomes a query, every field optional:

- `types`: `info.type` in this list
- `id`: `info.id` equal (the search stops at the first node found)
- `name`: `info.name` equal, or `{ equals | contains, caseInsensitive }` (`"température"` finds `"TEMPÉRATURE"`)
- `info`: up to 4 keys of `info` with an exact value: a string, a number or a boolean (`{ dbid: 1234, bimFileId: '…' }`)

Options: `limit` (the first nodes of the walk only) and `fallback`.

```ts
const rooms = await context.findInContextByTypeOnHub(context, 'geographicRoom');
const sensors = await network.findInContextOnHub(network, {
  types: 'BmsEndpoint',
  name: { contains: 'température', caseInsensitive: true },
});
const room = await graph.findByIdOnHub(roomId);
```

When the hub cannot answer, the methods walk the graph on the client as the `find…` methods do, and give the same
result: an older hub or connector, a node not sent to the hub yet, a relation name given as a `RegExp`, more than 4
`info` keys, or more nodes than one hub search gives (100,000, or the hub's time budget). `searchOnHub` says which
(`onHub`, `why`); with `fallback: false` the methods reject instead (`GraphSearchError`). The hub searches what it
has: changes not yet sent to the hub are not seen.

Tests against real hubs: `SPINALHUB_BIN=…/spinalhub_full_4.6.6 [SPINALHUB_OLD_BIN=…/spinalhub_full_4.5.0] npm run test:hub`
(needs spinal-core-connectorjs 2.8.0 in `node_modules`).
