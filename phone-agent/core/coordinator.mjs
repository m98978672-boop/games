import { scheduleReadyTasks, validateTask } from './scheduler.mjs';

const RUNNABLE_STATES = ['pending', 'queued'];
const CANCELLABLE_STATES = ['pending', 'queued', 'awaiting-consent', 'awaiting-confirmation', 'running'];
const TERMINAL_STATES = new Set(['succeeded', 'failed', 'cancelled', 'expired', 'blocked']);

function safeError(error) {
  const candidateCode = typeof error?.code === 'string' ? error.code : '';
  const candidateMessage = typeof error?.safeMessage === 'string' ? error.safeMessage : '';
  return {
    code: /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(candidateCode) ? candidateCode : 'execution-error',
    message: candidateMessage ? candidateMessage.slice(0, 200) : 'Task execution failed.',
    retryable: error?.retryable === true,
  };
}

function normalizeExecutors(executors) {
  if (executors instanceof Map) return new Map(executors);
  if (!executors || typeof executors !== 'object' || Array.isArray(executors)) {
    throw new TypeError('executors must be a Map or an object keyed by worker id');
  }
  return new Map(Object.entries(executors));
}

/**
 * Queue coordinator over a task store, scheduler descriptors and injected
 * executors. The store is expected to provide atomic updateIfState() calls.
 */
export class TaskCoordinator {
  #store;
  #workerSource;
  #executors;
  #now;
  #maxAttempts;
  #controllers = new Map();
  #runningBatch = null;

  constructor({ store, workers, executors, now = () => Date.now(), maxAttempts = 2 } = {}) {
    for (const method of ['list', 'get', 'insert', 'updateIfState']) {
      if (typeof store?.[method] !== 'function') throw new TypeError(`store must implement ${method}()`);
    }
    if (!(Array.isArray(workers) || typeof workers === 'function')) {
      throw new TypeError('workers must be an array or a function returning an array');
    }
    if (typeof now !== 'function') throw new TypeError('now must be a function');
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new TypeError('maxAttempts must be a positive integer');
    this.#store = store;
    this.#workerSource = workers;
    this.#executors = normalizeExecutors(executors);
    this.#now = now;
    this.#maxAttempts = maxAttempts;
  }

  async enqueue(task) {
    validateTask(task);
    if (task.state !== undefined && task.state !== 'pending') {
      throw new TypeError('new tasks must start in pending state');
    }
    const record = {
      ...task,
      state: 'pending',
      attempts: 0,
      createdAt: task.createdAt ?? new Date(this.#now()).toISOString(),
    };
    if (record.kind === 'model' && record.dataClass === 'cloud-allowed') record.cloudConsent = false;
    if (record.kind === 'native-action') record.userConfirmed = false;
    return this.#store.insert(record);
  }

  get(taskId) {
    return this.#store.get(taskId);
  }

  list() {
    return this.#store.list();
  }

  async resolveGate(taskId, approved) {
    if (typeof approved !== 'boolean') throw new TypeError('approved must be a boolean');
    const task = await this.#store.get(taskId);
    if (!task) throw new Error(`task not found: ${taskId}`);

    if (task.state === 'awaiting-consent') {
      const patch = approved
        ? { state: 'pending', cloudConsent: true, gateResolvedAt: new Date(this.#now()).toISOString() }
        : { state: 'cancelled', cancelReason: 'cloud-consent-denied', cancelledAt: new Date(this.#now()).toISOString() };
      const updated = await this.#store.updateIfState(taskId, ['awaiting-consent'], patch);
      if (!updated) throw new Error(`task state changed while resolving consent: ${taskId}`);
      return updated;
    }

    if (task.state === 'awaiting-confirmation') {
      const patch = approved
        ? { state: 'pending', userConfirmed: true, gateResolvedAt: new Date(this.#now()).toISOString() }
        : { state: 'cancelled', cancelReason: 'action-confirmation-denied', cancelledAt: new Date(this.#now()).toISOString() };
      const updated = await this.#store.updateIfState(taskId, ['awaiting-confirmation'], patch);
      if (!updated) throw new Error(`task state changed while resolving confirmation: ${taskId}`);
      return updated;
    }

    throw new Error(`task is not waiting for user approval: ${taskId}`);
  }

  async cancel(taskId) {
    const task = await this.#store.get(taskId);
    if (!task) return null;
    if (TERMINAL_STATES.has(task.state)) return task;

    this.#controllers.get(taskId)?.abort();
    const updated = await this.#store.updateIfState(taskId, CANCELLABLE_STATES, {
      state: 'cancelled',
      cancelReason: 'user-cancelled',
      cancelledAt: new Date(this.#now()).toISOString(),
    });
    return updated ?? this.#store.get(taskId);
  }

  runBatch() {
    // Every caller must observe a dispatch pass that started after its own
    // enqueue/resolve landed in the store. If a batch is already in flight it
    // may have snapshotted the store earlier, so chain one follow-up pass
    // instead of returning the stale in-flight promise.
    const previous = this.#runningBatch;
    const wrapped = (previous ? previous.catch(() => {}) : Promise.resolve())
      .then(() => this.#runBatch())
      .finally(() => {
        if (this.#runningBatch === wrapped) this.#runningBatch = null;
      });
    this.#runningBatch = wrapped;
    return wrapped;
  }

  async #runBatch() {
    const source = typeof this.#workerSource === 'function' ? await this.#workerSource() : this.#workerSource;
    if (!Array.isArray(source)) throw new TypeError('workers function must return an array');
    const workers = source.filter((worker) => this.#executors.has(worker.id));
    const tasks = await this.#store.list();
    const plans = scheduleReadyTasks(tasks, workers, { now: this.#now() });
    const running = [];

    for (const plan of plans.plans) {
      const task = await this.#store.get(plan.taskId);
      if (!task || !RUNNABLE_STATES.includes(task.state)) continue;

      if (plan.status === 'routed') {
        const executor = this.#executors.get(plan.target.workerId);
        if (!executor || typeof executor.execute !== 'function') continue;
        const claimed = await this.#store.updateIfState(task.id, RUNNABLE_STATES, {
          state: 'running',
          workerId: plan.target.workerId,
          attempts: (task.attempts ?? 0) + 1,
          startedAt: new Date(this.#now()).toISOString(),
          lastError: null,
          lastReason: plan.reason,
        });
        if (!claimed) continue;
        const controller = new AbortController();
        this.#controllers.set(task.id, controller);
        running.push(this.#runOne(claimed, executor, controller));
        continue;
      }

      const stateByPlan = {
        queued: 'queued',
        'needs-consent': 'awaiting-consent',
        'needs-confirmation': 'awaiting-confirmation',
        expired: 'expired',
      };
      const nextState = stateByPlan[plan.status];
      if (!nextState) continue;
      await this.#store.updateIfState(task.id, RUNNABLE_STATES, {
        state: nextState,
        lastReason: plan.reason,
        ...(nextState === 'expired' ? { expiredAt: new Date(this.#now()).toISOString() } : {}),
      });
    }

    const results = await Promise.all(running);
    return { plans, results };
  }

  async #runOne(task, executor, controller) {
    try {
      const result = await executor.execute(task, { signal: controller.signal, workerId: task.workerId });
      const updated = await this.#store.updateIfState(task.id, ['running'], {
        state: 'succeeded',
        result,
        lastError: null,
        finishedAt: new Date(this.#now()).toISOString(),
      });
      return { taskId: task.id, state: updated ? 'succeeded' : (await this.#store.get(task.id))?.state ?? 'unknown' };
    } catch (error) {
      const current = await this.#store.get(task.id);
      if (current?.state === 'cancelled' || controller.signal.aborted) {
        await this.#store.updateIfState(task.id, ['running'], {
          state: 'cancelled',
          cancelReason: 'execution-aborted',
          cancelledAt: new Date(this.#now()).toISOString(),
        });
        return { taskId: task.id, state: 'cancelled' };
      }

      const summary = safeError(error);
      const retryable = summary.retryable
        && task.kind === 'model'
        && task.sideEffect !== true
        && typeof task.idempotencyKey === 'string'
        && task.idempotencyKey.length > 0
        && task.attempts < this.#maxAttempts;
      const state = retryable ? 'queued' : 'failed';
      const updated = await this.#store.updateIfState(task.id, ['running'], {
        state,
        lastError: summary,
        finishedAt: new Date(this.#now()).toISOString(),
      });
      return { taskId: task.id, state: updated?.state ?? (await this.#store.get(task.id))?.state ?? 'unknown', error: summary };
    } finally {
      this.#controllers.delete(task.id);
    }
  }
}
