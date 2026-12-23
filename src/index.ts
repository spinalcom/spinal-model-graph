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

// spinal-model-graph, alpha line: a thin package. The classes (SpinalNode, SpinalContext, SpinalGraph, the relations,
// SpinalMap, SpinalSet, SpinalNodePointer...) live in spinal-core-connectorjs behind its entry point model-graph,
// where they work on both layouts of a hub: a hub that keeps a node as a model with attributes (every hub before
// SpinalHub 4.7.0, and a 4.7.0 hub that was not converted), and a converted hub that keeps a node as one model of
// its own. This package gives them under the names programs import today.

import { setEventEmitter } from 'spinal-core-connectorjs/model-graph';
import { spinalEventEmitter } from 'spinal-env-viewer-plugin-event-emitter';

// the events of the nodes (info.activeEventSender) go to the emitter they always went to
setEventEmitter(spinalEventEmitter);

export * from 'spinal-core-connectorjs/model-graph';
