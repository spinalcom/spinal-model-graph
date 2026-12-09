"use strict";
/*
 * Copyright 2018 SpinalCom - www.spinalcom.com
 *
 * This file is part of SpinalCore.
 *
 * Please read all of the following terms and conditions
 * of the Free Software license Agreement ("Agreement")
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.guid = guid;
exports.loadParentRelation = loadParentRelation;
exports.consumeBatch = consumeBatch;
exports.toRegex = toRegex;
/**
 * Generates a random number and returns in a string.
 * @returns {String} Random number in a string
 */
function s4() {
    return Math.floor((1 + Math.random()) * 0x10000)
        .toString(16)
        .substring(1);
}
/**
 * Creates a unique id based on a name.
 * @param {string} name Name from wich the id is generated
 * @returns {string} Generated id
 */
function guid() {
    return `${s4()}-${s4()}-${s4()}-${Date.now().toString(16)}`;
}
async function loadParentRelation(spinalNodePointer, context) {
    try {
        const relation = await spinalNodePointer.load();
        if (relation && context && relation.belongsToContext(context) === false) {
            return undefined;
        }
        try {
            const parent = await relation.getParent();
            if (context && parent.belongsToContext(context) === false)
                return undefined;
            return parent;
        }
        catch (e) {
            relation.removeFromGraph();
            return undefined;
        }
    }
    catch (e) {
        return undefined;
    }
}
async function consumeBatch(promises, batchSize = 10) {
    let index = 0;
    const result = [];
    while (index < promises.length) {
        let endIndex = index + batchSize;
        if (promises.length <= endIndex)
            endIndex = promises.length;
        const slice = promises.slice(index, endIndex);
        const resProm = await Promise.all(slice.map((e) => e()));
        result.push(...resProm);
        index = endIndex;
    }
    return result;
}
/**
 * Converts a string, regex or an array of strings/regex to a single regex ( big Regex joining array elements with OR ).
 *
 * @param {(string | RegExp | (string | RegExp)[])} relationNames
 * @return {*}  {RegExp}
 */
function toRegex(relationNames) {
    const arr = Array.isArray(relationNames) ? relationNames : [relationNames];
    const sources = arr.map(item => {
        if (item instanceof RegExp) {
            return item.source;
        }
        // Escape regex special characters in strings
        return item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    });
    // Combine into one big regex
    return new RegExp(`^(?:${sources.join('|')})$`);
}
// export function sendEventFunc(eventName: string, parentNode: SpinalNode<any>, childNode: SpinalNode<any>, contextNode: SpinalContext<any>) {
//   spinalEventEmitter.emit(eventName,);
// }
//# sourceMappingURL=Utilities.js.map