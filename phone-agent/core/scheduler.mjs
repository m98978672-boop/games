// Use decimal GB so the user’s 40 GB cutoff is not loosened by GiB conversion.
export const MAX_LOCAL_MODEL_BYTES = 40_000_000_000;

const TASK_KINDS = new Set(['model', 'native-action']);
const DATA_CLASSES = new Set(['local-only', 'cloud-allowed']);
const WORKER_TYPES = new Set(['device', 'gpu', 'cloud']);
const ROUTE_PREFERENCES = new Set(['local', 'cloud']);
const TASK_STATES = new Set([
  'pending', 'queued', 'awaiting-consent', 'awaiting-confirmation',
  'running', 'succeeded', 'failed', 'cancelled', 'expired', 'blocked',
]);
const RUNNABLE_STATES = new Set(['pending', 'queued']);
const PRIORITIES = new Set(['interactive', 'background']);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function finiteNonNegative(value) {
  return Number.isFinite(value) && value >= 0;
}

function parseDeadline(value) {
  if (value === undefined || value === null || value === '') return Number.POSITIVE_INFINITY;
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) throw new TypeError('deadlineAt must be a valid timestamp');
  return parsed;
}

export function validateTask(task) {
  if (!isObject(task)) throw new TypeError('task must be an object');
  if (typeof task.id !== 'string' || !task.id.trim()) throw new TypeError('task.id is required');
  if (!TASK_KINDS.has(task.kind)) throw new TypeError(`unsupported task kind: ${task.kind}`);
  if (typeof task.capability !== 'string' || !task.capability.trim()) {
    throw new TypeError('task.capability is required');
  }
  if (!DATA_CLASSES.has(task.dataClass)) throw new TypeError(`unsupported dataClass: ${task.dataClass}`);
  if (task.routePreference !== undefined && !ROUTE_PREFERENCES.has(task.routePreference)) {
    throw new TypeError('task.routePreference must be local or cloud');
  }
  if (task.routePreference !== undefined && task.kind !== 'model') {
    throw new TypeError('routePreference is only valid for model tasks');
  }
  if (task.routePreference === 'cloud' && task.dataClass !== 'cloud-allowed') {
    throw new TypeError('cloud-routed model tasks must be marked cloud-allowed');
  }
  if (task.dependencies !== undefined && (!Array.isArray(task.dependencies) || task.dependencies.some((id) => typeof id !== 'string'))) {
    throw new TypeError('task.dependencies must be an array of task ids');
  }
  if (task.estimatedGpuSeconds !== undefined && !finiteNonNegative(task.estimatedGpuSeconds)) {
    throw new TypeError('task.estimatedGpuSeconds must be a non-negative number');
  }
  if (task.cloudConsent !== undefined && typeof task.cloudConsent !== 'boolean') {
    throw new TypeError('task.cloudConsent must be a boolean');
  }
  if (task.kind === 'native-action') {
    if (typeof task.actionId !== 'string' || !task.actionId.trim()) {
      throw new TypeError('native-action tasks require an actionId');
    }
    if (task.risk !== undefined && !['low', 'sensitive'].includes(task.risk)) {
      throw new TypeError('native-action risk must be low or sensitive');
    }
    if (task.userConfirmed !== undefined && typeof task.userConfirmed !== 'boolean') {
      throw new TypeError('task.userConfirmed must be a boolean');
    }
  }
  parseDeadline(task.deadlineAt);
  return task;
}

function validateWorkers(workers) {
  if (!Array.isArray(workers)) throw new TypeError('workers must be an array');
  const ids = new Set();
  for (const worker of workers) {
    if (!isObject(worker)) throw new TypeError('each worker must be an object');
    if (typeof worker.id !== 'string' || !worker.id.trim()) throw new TypeError('worker.id is required');
    if (ids.has(worker.id)) throw new TypeError(`duplicate worker id: ${worker.id}`);
    ids.add(worker.id);
    if (!WORKER_TYPES.has(worker.type)) throw new TypeError(`unsupported worker type: ${worker.type}`);
    if (!Array.isArray(worker.capabilities) || worker.capabilities.some((item) => typeof item !== 'string')) {
      throw new TypeError(`worker ${worker.id} must declare capabilities`);
    }
    if (!Number.isInteger(worker.availableSlots) || worker.availableSlots < 0) {
      throw new TypeError(`worker ${worker.id} availableSlots must be a non-negative integer`);
    }
  }
}

function workerRejection(worker, task) {
  if (worker.status !== 'online') return 'worker-offline';
  if (worker.availableSlots < 1) return 'worker-at-capacity';
  if (!worker.capabilities.includes(task.capability)) return 'capability-mismatch';

  if (task.routePreference === 'local' && worker.type !== 'device') return 'explicit-local-route-required';
  if (task.routePreference === 'cloud' && worker.type === 'device') return 'explicit-cloud-route-required';

  if (task.kind === 'native-action') {
    if (worker.type !== 'device') return 'device-actions-never-run-in-cloud';
    if (!Array.isArray(worker.allowedActionIds) || !worker.allowedActionIds.includes(task.actionId)) {
      return 'action-not-allowlisted';
    }
    return null;
  }

  if (worker.openWeightsVerified !== true || typeof worker.openWeightsLicense !== 'string' || !worker.openWeightsLicense.trim()) {
    return 'open-model-license-not-verified';
  }

  if (worker.type === 'device') {
    if (!Number.isFinite(worker.modelBytes) || worker.modelBytes < 0 || worker.modelBytes >= MAX_LOCAL_MODEL_BYTES) {
      return 'local-model-size-not-verified-or-at-least-40gb';
    }
    return null;
  }

  if (task.dataClass !== 'cloud-allowed') return 'local-only-data';
  if (task.cloudConsent !== true) return 'cloud-consent-required';
  if (worker.freeTierVerified !== true) return 'free-tier-not-verified';

  if (worker.type === 'cloud') {
    if (!Number.isInteger(worker.quotaRemainingRequests) || worker.quotaRemainingRequests < 0) return 'free-quota-unknown';
    if (worker.quotaRemainingRequests < 1) return 'free-quota-insufficient';
    return null;
  }

  if (!Number.isFinite(task.estimatedGpuSeconds) || task.estimatedGpuSeconds <= 0) return 'gpu-cost-not-estimated';
  if (!Number.isFinite(worker.quotaRemainingGpuSeconds) || worker.quotaRemainingGpuSeconds < 0) return 'free-quota-unknown';
  if (worker.quotaRemainingGpuSeconds < task.estimatedGpuSeconds) return 'free-quota-insufficient';
  return null;
}

function estimatedRouteScore(worker, task, quotaPenaltyMs) {
  const fallbackEstimate = worker.type === 'gpu' ? 120_000 : worker.type === 'cloud' ? 30_000 : 5_000;
  const latency = finiteNonNegative(worker.estimatedTotalMs) ? worker.estimatedTotalMs : fallbackEstimate;
  if (worker.type === 'device') return latency;

  if (worker.type === 'cloud') {
    const quota = worker.quotaRemainingRequests;
    return latency + (1 / Math.max(quota, 1)) * quotaPenaltyMs;
  }

  const quota = worker.quotaRemainingGpuSeconds;
  const fractionConsumed = task.estimatedGpuSeconds / Math.max(quota, task.estimatedGpuSeconds);
  return latency + fractionConsumed * quotaPenaltyMs;
}

function routeResult(status, task, extra = {}) {
  return { status, taskId: task.id, target: null, fallbacks: [], ...extra };
}

/**
 * Makes one deterministic route decision. It never calls a worker or fans a
 * task out. `fallbacks` are candidates only; a caller must re-check live
 * capacity and quota before submitting a retry.
 */
export function routeTask(task, workers, options = {}) {
  validateTask(task);
  validateWorkers(workers);

  const now = options.now ?? Date.now();
  const quotaPenaltyMs = options.quotaPenaltyMs ?? 15_000;
  if (!Number.isFinite(now)) throw new TypeError('now must be a finite timestamp');
  if (!finiteNonNegative(quotaPenaltyMs)) throw new TypeError('quotaPenaltyMs must be non-negative');
  const deadline = parseDeadline(task.deadlineAt);
  if (deadline <= now) return routeResult('expired', task, { reason: 'deadline-expired' });

  if (task.kind === 'native-action' && (task.risk ?? 'sensitive') === 'sensitive' && task.userConfirmed !== true) {
    return routeResult('needs-confirmation', task, { reason: 'sensitive-action-requires-explicit-confirmation' });
  }

  const eligible = [];
  for (const worker of workers) {
    if (workerRejection(worker, task) === null) {
      eligible.push({ worker, scoreMs: estimatedRouteScore(worker, task, quotaPenaltyMs) });
    }
  }

  eligible.sort((a, b) => a.scoreMs - b.scoreMs || a.worker.id.localeCompare(b.worker.id));
  if (eligible.length === 0) {
    const hasEligibleCloudWorker = task.kind === 'model'
      && task.dataClass === 'cloud-allowed'
      && task.cloudConsent !== true
      && workers.some((worker) => ['gpu', 'cloud'].includes(worker.type)
        && workerRejection(worker, { ...task, cloudConsent: true }) === null);
    if (hasEligibleCloudWorker) {
      return routeResult('needs-consent', task, { reason: 'no-local-route-and-cloud-consent-not-granted' });
    }
    const reason = task.kind === 'native-action'
      ? 'no-online-device-adapter-for-allowlisted-action'
      : task.dataClass === 'local-only'
        ? 'no-eligible-local-open-model-worker'
        : 'no-eligible-free-open-model-worker';
    return routeResult('queued', task, { reason });
  }

  const [selected, ...fallbacks] = eligible;
  const reason = task.kind === 'native-action'
    ? 'allowlisted-device-action'
    : task.dataClass === 'local-only'
      ? 'local-only-data'
      : selected.worker.type === 'device' && task.cloudConsent !== true
        ? 'cloud-consent-not-granted-use-device'
        : 'lowest-estimated-latency-and-quota-cost';

  return routeResult('routed', task, {
    target: { workerId: selected.worker.id, type: selected.worker.type },
    fallbacks: fallbacks.map(({ worker }) => worker.id),
    estimatedScoreMs: Math.round(selected.scoreMs),
    reason,
  });
}

function priorityRank(task) {
  return task.priority === 'background' ? 1 : 0;
}

/**
 * Plans one dispatch per ready task while reserving worker slots and GPU quota
 * within this batch. Dependencies must already be marked `succeeded`.
 */
export function scheduleReadyTasks(tasks, workers, options = {}) {
  if (!Array.isArray(tasks)) throw new TypeError('tasks must be an array');
  validateWorkers(workers);
  const now = options.now ?? Date.now();
  if (!Number.isFinite(now)) throw new TypeError('now must be a finite timestamp');

  const taskIds = new Set();
  for (const task of tasks) {
    validateTask(task);
    if (taskIds.has(task.id)) throw new TypeError(`duplicate task id: ${task.id}`);
    taskIds.add(task.id);
    if (task.state !== undefined && !TASK_STATES.has(task.state)) {
      throw new TypeError(`unsupported task state: ${task.state}`);
    }
    if (task.priority !== undefined && !PRIORITIES.has(task.priority)) {
      throw new TypeError(`unsupported task priority: ${task.priority}`);
    }
  }

  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const candidates = tasks.filter((task) => RUNNABLE_STATES.has(task.state ?? 'pending'));
  candidates.sort((a, b) => {
    const priorityDelta = priorityRank(a) - priorityRank(b);
    if (priorityDelta !== 0) return priorityDelta;
    const deadlineA = parseDeadline(a.deadlineAt);
    const deadlineB = parseDeadline(b.deadlineAt);
    if (deadlineA !== deadlineB) return deadlineA < deadlineB ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  const reservations = new Map();
  const plans = [];
  const deferred = [];

  for (const task of candidates) {
    if (parseDeadline(task.deadlineAt) <= now) {
      plans.push(routeResult('expired', task, { reason: 'deadline-expired' }));
      continue;
    }

    const dependencies = task.dependencies ?? [];
    const missing = dependencies.find((id) => !taskById.has(id));
    if (missing) {
      deferred.push({ taskId: task.id, reason: `dependency-missing:${missing}` });
      continue;
    }
    const failedDependency = dependencies.find((id) => ['failed', 'cancelled', 'expired', 'blocked'].includes(taskById.get(id).state));
    if (failedDependency) {
      deferred.push({ taskId: task.id, reason: `dependency-failed:${failedDependency}` });
      continue;
    }
    const incompleteDependency = dependencies.find((id) => taskById.get(id).state !== 'succeeded');
    if (incompleteDependency) {
      deferred.push({ taskId: task.id, reason: `dependency-incomplete:${incompleteDependency}` });
      continue;
    }

    const availableWorkers = workers.map((worker) => {
      const reserved = reservations.get(worker.id) ?? { slots: 0, gpuSeconds: 0, cloudRequests: 0 };
      const clone = { ...worker, availableSlots: Math.max(0, worker.availableSlots - reserved.slots) };
      if (worker.type === 'gpu' && Number.isFinite(worker.quotaRemainingGpuSeconds)) {
        clone.quotaRemainingGpuSeconds = Math.max(0, worker.quotaRemainingGpuSeconds - reserved.gpuSeconds);
      }
      if (worker.type === 'cloud' && Number.isInteger(worker.quotaRemainingRequests)) {
        clone.quotaRemainingRequests = Math.max(0, worker.quotaRemainingRequests - reserved.cloudRequests);
      }
      return clone;
    });

    const plan = routeTask(task, availableWorkers, { ...options, now });
    plans.push(plan);
    if (plan.status !== 'routed') continue;

    const reserved = reservations.get(plan.target.workerId) ?? { slots: 0, gpuSeconds: 0, cloudRequests: 0 };
    reserved.slots += 1;
    if (plan.target.type === 'gpu') reserved.gpuSeconds += task.estimatedGpuSeconds;
    if (plan.target.type === 'cloud') reserved.cloudRequests += 1;
    reservations.set(plan.target.workerId, reserved);
  }

  return { plans, deferred };
}
