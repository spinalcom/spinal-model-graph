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

import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    fileParallelism: false, // run test files one after another
    maxWorkers: 1, // single worker
    include: ['test/**/*.ts'],
    // programs the hub tests start (test/hub), and what a run starts with (test/setup)
    exclude: [...configDefaults.exclude, 'test/hub/scripts/**', 'test/setup/**'],
    // the layout of the nodes of the run and, when asked, a real hub that stores them: see test/setup/hub.ts
    globalSetup: ['test/setup/hub.ts'],
    setupFiles: ['test/setup/layout.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['**/*.d.ts', 'node_modules/'],
    },
  },
});
