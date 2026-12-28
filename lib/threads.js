'use strict';
// Starts the two kinds of worker. From source each is a file; inside Strata.exe there are no
// files, so the worker is handed the program text it was built from.
const { Worker, workerData } = require('worker_threads'), path = require('path');
const text = () => globalThis.STRATA_TEXT || workerData?.strataText;
function start(role, data = {}, options = {}) {
  const t = text(); if (!t) return new Worker(path.join(__dirname, role + '.js'), { ...options, workerData: data });
  return new Worker(t, { ...options, eval: true, workerData: { ...data, strataRole: role, strataText: t } });
}
module.exports = { start };
