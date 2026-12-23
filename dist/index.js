"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
// spinal-model-graph, alpha line: a thin package. The classes (SpinalNode, SpinalContext, SpinalGraph, the relations,
// SpinalMap, SpinalSet, SpinalNodePointer...) live in spinal-core-connectorjs behind its entry point model-graph,
// where they work on both layouts of a hub: a hub that keeps a node as a model with attributes (every hub before
// SpinalHub 4.7.0, and a 4.7.0 hub that was not converted), and a converted hub that keeps a node as one model of
// its own. This package gives them under the names programs import today.
const model_graph_1 = require("spinal-core-connectorjs/model-graph");
const spinal_env_viewer_plugin_event_emitter_1 = require("spinal-env-viewer-plugin-event-emitter");
// the events of the nodes (info.activeEventSender) go to the emitter they always went to
(0, model_graph_1.setEventEmitter)(spinal_env_viewer_plugin_event_emitter_1.spinalEventEmitter);
__exportStar(require("spinal-core-connectorjs/model-graph"), exports);
//# sourceMappingURL=index.js.map