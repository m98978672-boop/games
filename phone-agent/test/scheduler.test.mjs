import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LOCAL_MODEL_BYTES, routeTask, scheduleReadyTasks } from '../core/scheduler.mjs';

const GB = 1024 ** 3;

function task(overrides = {}) {
  return {
    id: 'task-1',
    kind: 'model',
    capability: 'text-reasoning',
    dataClass: 'local-only',
    dependencies: [],
    state: 'pending',
    estimatedGpuSeconds: 10,
    cloudConsent: false,
    ...overrides,
  };
}

function device(overrides = {}) {
  return {
    id: 'phone',
    type: 'device',
    status: 'online',
    capabilities: ['text-reasoning', 'native-action'],
    availableSlots: 1,
    openWeightsVerified: true,
    openWeightsLicense: 'Apache-2.0',
    modelBytes: 2 * GB,
    estimatedTotalMs: 2_000,
    allowedActionIds: ['torch.toggle', 'wifi.open'],
    ...overrides,
  };
}

function gpu(id, overrides = {}) {
  return {
    id,
    type: 'gpu',
    status: 'online',
    capabilities: ['text-reasoning'],
    availableSlots: 1,
    openWeightsVerified: true,
    openWeightsLicense: 'Apache-2.0',
    freeTierVerified: true,
    quotaRemainingGpuSeconds: 120,
    estimatedTotalMs: 15_000,
    ...overrides,
  };
}

function cloud(id, overrides = {}) {
  return {
    id,
    type: 'cloud',
    status: 'online',
    capabilities: ['text-reasoning'],
    availableSlots: 1,
    openWeightsVerified: true,
    openWeightsLicense: 'Apache-2.0',
    freeTierVerified: true,
    quotaRemainingRequests: 20,
    estimatedTotalMs: 20_000,
    modelId: 'qwen/qwen3.8-27b:free',
    ...overrides,
  };
}

test('local-only tasks are routed to the device even if a cloud worker is faster', () => {
  const result = routeTask(task(), [device(), gpu('cloud-fast', { estimatedTotalMs: 1 })]);
  assert.equal(result.status, 'routed');
  assert.deepEqual(result.target, { workerId: 'phone', type: 'device' });
  assert.deepEqual(result.fallbacks, []);
});

test('local-only tasks never fall back to cloud when the device is unavailable', () => {
  const result = routeTask(task(), [device({ status: 'offline' }), gpu('cloud')]);
  assert.equal(result.status, 'queued');
  assert.equal(result.reason, 'no-eligible-local-open-model-worker');
  assert.equal(result.target, null);
});

test('cloud requires explicit consent; without it use local or ask, never upload', () => {
  const local = routeTask(task({ dataClass: 'cloud-allowed' }), [device(), gpu('cloud')]);
  assert.deepEqual(local.target, { workerId: 'phone', type: 'device' });
  assert.equal(local.reason, 'cloud-consent-not-granted-use-device');

  const needsConsent = routeTask(task({ dataClass: 'cloud-allowed' }), [gpu('cloud')]);
  assert.equal(needsConsent.status, 'needs-consent');

  const unavailable = routeTask(task({ dataClass: 'cloud-allowed' }), [gpu('offline', { status: 'offline' })]);
  assert.equal(unavailable.status, 'queued');
});

test('cloud candidates must have verified open weights, a free tier and enough known quota', () => {
  const result = routeTask(task({ dataClass: 'cloud-allowed', cloudConsent: true }), [
    gpu('good'),
    gpu('closed-model', { openWeightsVerified: false }),
    gpu('paid', { freeTierVerified: false }),
    gpu('unknown-quota', { quotaRemainingGpuSeconds: null }),
    gpu('too-little-quota', { quotaRemainingGpuSeconds: 1 }),
  ]);
  assert.deepEqual(result.target, { workerId: 'good', type: 'gpu' });
  assert.deepEqual(result.fallbacks, []);
});

test('a cloud task with unknown GPU cost is not submitted', () => {
  const result = routeTask(task({
    dataClass: 'cloud-allowed',
    cloudConsent: true,
    estimatedGpuSeconds: undefined,
  }), [gpu('cloud')]);
  assert.equal(result.status, 'queued');
  assert.equal(result.reason, 'no-eligible-free-open-model-worker');
});

test('explicit cloud and local route preferences cannot silently switch destinations', () => {
  const cloudTask = task({
    dataClass: 'cloud-allowed', cloudConsent: true, routePreference: 'cloud',
  });
  const routedCloud = routeTask(cloudTask, [device(), cloud('openrouter')]);
  assert.deepEqual(routedCloud.target, { workerId: 'openrouter', type: 'cloud' });

  const localTask = task({ dataClass: 'cloud-allowed', routePreference: 'local' });
  const routedLocal = routeTask(localTask, [device(), cloud('openrouter')]);
  assert.deepEqual(routedLocal.target, { workerId: 'phone', type: 'device' });
});

test('OpenRouter-style workers need a verified free open model and a known remaining request quota', () => {
  const cloudTask = task({ dataClass: 'cloud-allowed', cloudConsent: true, routePreference: 'cloud' });
  const result = routeTask(cloudTask, [
    cloud('good'),
    cloud('closed', { openWeightsVerified: false }),
    cloud('paid', { freeTierVerified: false }),
    cloud('unknown-quota', { quotaRemainingRequests: null }),
    cloud('exhausted', { quotaRemainingRequests: 0 }),
  ]);
  assert.deepEqual(result.target, { workerId: 'good', type: 'cloud' });

  const noQuota = routeTask(cloudTask, [cloud('empty', { quotaRemainingRequests: 0 })]);
  assert.equal(noQuota.status, 'queued');
  assert.equal(noQuota.reason, 'no-eligible-free-open-model-worker');
});

test('cloud request reservations cannot spend the same remaining request twice', () => {
  const tasks = [
    task({ id: 'cloud-a', dataClass: 'cloud-allowed', cloudConsent: true, routePreference: 'cloud' }),
    task({ id: 'cloud-b', dataClass: 'cloud-allowed', cloudConsent: true, routePreference: 'cloud' }),
  ];
  const result = scheduleReadyTasks(tasks, [cloud('one-request', { availableSlots: 2, quotaRemainingRequests: 1 })]);
  assert.equal(result.plans[0].status, 'routed');
  assert.equal(result.plans[1].status, 'queued');
});

test('local model files at or above 40 decimal GB are rejected', () => {
  assert.equal(MAX_LOCAL_MODEL_BYTES, 40_000_000_000);
  const result = routeTask(task(), [device({ modelBytes: MAX_LOCAL_MODEL_BYTES })]);
  assert.equal(result.status, 'queued');
  assert.equal(result.reason, 'no-eligible-local-open-model-worker');
});

test('eligible remote workers are ranked by observed end-to-end estimate and quota pressure', () => {
  const result = routeTask(task({ dataClass: 'cloud-allowed', cloudConsent: true }), [
    gpu('slow', { estimatedTotalMs: 30_000 }),
    gpu('fast', { estimatedTotalMs: 1_000 }),
  ]);
  assert.deepEqual(result.target, { workerId: 'fast', type: 'gpu' });
  assert.deepEqual(result.fallbacks, ['slow']);
});

test('sensitive native actions require confirmation and an allowlisted device adapter', () => {
  const action = task({
    kind: 'native-action',
    capability: 'native-action',
    actionId: 'email.send',
    risk: 'sensitive',
    dataClass: 'local-only',
  });
  assert.equal(routeTask(action, [device()]).status, 'needs-confirmation');

  const confirmed = routeTask({ ...action, userConfirmed: true }, [device()]);
  assert.equal(confirmed.status, 'queued');
  assert.equal(confirmed.reason, 'no-online-device-adapter-for-allowlisted-action');

  const allowlisted = routeTask({ ...action, actionId: 'torch.toggle', userConfirmed: true }, [device()]);
  assert.deepEqual(allowlisted.target, { workerId: 'phone', type: 'device' });
});

test('independent tasks use separate available GPU slots and each gets exactly one target', () => {
  const tasks = [
    task({ id: 'a', dataClass: 'cloud-allowed', cloudConsent: true }),
    task({ id: 'b', dataClass: 'cloud-allowed', cloudConsent: true }),
  ];
  const result = scheduleReadyTasks(tasks, [gpu('gpu-a'), gpu('gpu-b')]);
  assert.deepEqual(result.plans.map((plan) => plan.status), ['routed', 'routed']);
  assert.deepEqual(result.plans.map((plan) => plan.target.workerId), ['gpu-a', 'gpu-b']);
  assert.ok(result.plans.every((plan) => plan.target && plan.target.workerId));
});

test('batch reservations cannot spend the same remaining GPU quota twice', () => {
  const tasks = [
    task({ id: 'a', dataClass: 'cloud-allowed', cloudConsent: true, estimatedGpuSeconds: 10 }),
    task({ id: 'b', dataClass: 'cloud-allowed', cloudConsent: true, estimatedGpuSeconds: 10 }),
  ];
  const result = scheduleReadyTasks(tasks, [gpu('gpu-only', { availableSlots: 2, quotaRemainingGpuSeconds: 15 })]);
  assert.equal(result.plans[0].status, 'routed');
  assert.equal(result.plans[1].status, 'queued');
  assert.equal(result.plans[1].reason, 'no-eligible-free-open-model-worker');
});

test('dependent tasks wait until their prerequisite succeeds', () => {
  const tasks = [
    task({ id: 'first', dataClass: 'cloud-allowed', cloudConsent: true, state: 'pending' }),
    task({ id: 'second', dataClass: 'cloud-allowed', cloudConsent: true, dependencies: ['first'] }),
  ];
  const result = scheduleReadyTasks(tasks, [gpu('gpu-a'), gpu('gpu-b')]);
  assert.equal(result.plans.length, 1);
  assert.equal(result.plans[0].taskId, 'first');
  assert.deepEqual(result.deferred, [{ taskId: 'second', reason: 'dependency-incomplete:first' }]);
});

test('expired tasks are not dispatched', () => {
  const result = routeTask(task({ deadlineAt: 999 }), [device()], { now: 1_000 });
  assert.equal(result.status, 'expired');
  assert.equal(result.target, null);
});

test('expired tasks are not left deferred behind incomplete dependencies', () => {
  const result = scheduleReadyTasks([
    task({ id: 'expired', deadlineAt: 999, dependencies: ['not-finished'] }),
  ], [gpu('gpu-a')], { now: 1_000 });
  assert.equal(result.plans[0].status, 'expired');
  assert.deepEqual(result.deferred, []);
});
