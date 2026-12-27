'use strict';

const { resolveDataDir, tryLoadDataset, createRequestHandler } = require('../server');

const dataDir = resolveDataDir();
const dataset = tryLoadDataset(dataDir);
const handler = createRequestHandler(dataset, { dataDir });

module.exports = (req, res) => handler(req, res);
