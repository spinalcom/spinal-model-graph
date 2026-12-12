import type { SpinalNode } from './Nodes/SpinalNode';
/** what a node must match: every field given must match (all optional) */
export interface SpinalHubQuery {
    /** info.type in this list */
    types?: string | string[];
    /** info.id equal; the search stops at the first node found */
    id?: string;
    /**
     * info.name: a text (equal) or { equals | contains, caseInsensitive }. The case folding takes the capitals of
     * ASCII, Latin-1, Latin Extended-A, Greek and Cyrillic ("température" finds "TEMPÉRATURE"), on the hub and in the
     * client walk alike
     */
    name?: string | {
        equals?: string;
        contains?: string;
        caseInsensitive?: boolean;
    };
    /**
     * up to 4 info keys and their exact values, compared as ===: a string matches a Str, a number a Val, a boolean a
     * Bool, e.g. { dbid: 1234, bimFileId: '...' }. More than 4 keys: the client walk
     */
    info?: {
        [key: string]: string | number | boolean;
    };
}
export interface SpinalHubSearchOptions {
    /**
     * at most this many nodes: the first ones of the walk. Default: all of them (the hub gives at most 100,000 per
     * search: past that, the client walk)
     */
    limit?: number;
    /**
     * true (default): when the hub cannot answer (a hub or a connector without graph search, the root not on the hub
     * yet, the root not loaded by this connection, the hub's budget reached), walk the graph on the client as the
     * methods without OnHub do. false: reject with the error of the connector (a GraphSearchError) instead, or give
     * what the hub found with truncated true (searchOnHub)
     */
    fallback?: boolean;
}
export interface SpinalHubSearch extends SpinalHubQuery, SpinalHubSearchOptions {
    /**
     * follow only the relations and the children in this context (as findInContext). Not with relations: the client
     * walk ignores relation names at the contexts it meets, the hub does not
     */
    context?: import('./Nodes/SpinalContext').SpinalContext<any>;
    /**
     * relation names to follow, exact (as find); none or []: all. A RegExp: the client walk (the hub has no regular
     * expressions)
     */
    relations?: string | RegExp | (string | RegExp)[];
}
export interface SpinalHubSearchResult {
    /** the nodes found, in the order of the walk (breadth first, the root first) */
    nodes: SpinalNode<any>[];
    /** true: the hub searched; false: the client walked the graph (why says why) */
    onHub: boolean;
    /** the hub stopped before the end (only with fallback false: else the client walk completes the search) */
    truncated: boolean;
    /** the nodes the hub walked (onHub only) */
    visited?: number;
    /** why the client walked: 'regexp', 'query', 'no-connection', 'connector', 'unsupported', 'unknown', 'refused', 'budget' */
    why?: string;
}
/** the most nodes one search of the hub gives */
export declare const HUB_SEARCH_MAX_LIMIT = 100000;
/** the folding of the hub (GraphSearch.cpp fold): capitals of ASCII, Latin-1, Latin Extended-A, Greek, Cyrillic */
export declare function foldName(s: string): string;
/** checks the query; throws a TypeError for a query neither the hub nor the walk can run */
export declare function checkHubQuery(q: SpinalHubQuery): void;
/** the predicate of the client walk for a query: the same matches as the hub's */
export declare function hubQueryPredicate(q: SpinalHubQuery): (node: SpinalNode<any>) => boolean;
/** the connection the loads of pointers go through (as Ptr.load), when its connector has graph search */
export declare function hubSearchConnection(): any | undefined;
/** the codes of a GraphSearchError (spinal-core-connectorjs) after which the client walk can answer */
export declare function isHubSearchFallback(e: any): string | undefined;
/**
 * the error of searchOnHub with fallback false when the hub cannot search: named GraphSearchError as the
 * connector's, code 'unsupported' (no hub search here) or 'bad-query' (a search only the client walk can run)
 */
export declare function hubSearchError(why: string): Error;
/** the nodes by type, as browseAndClassifyByType gives them */
export declare function classifyByType(nodes: SpinalNode<any>[]): {
    types: string[];
    data: {
        [type: string]: SpinalNode<any>[];
    };
};
