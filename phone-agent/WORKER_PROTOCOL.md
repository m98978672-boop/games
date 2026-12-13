# Phone Agent Worker Protocol v1

This is the generic asynchronous HTTP contract consumed by [`adapters/http-job-worker.mjs`](./adapters/http-job-worker.mjs). It is for a user-controlled gateway or a provider adapter that has been checked separately. **It is not a Kaggle, Colab, or Hugging Face endpoint implementation.** The protocol does not make an ephemeral notebook into a reliable public service.

## Transport and trust

- Use HTTPS for remote workers. Plain HTTP is accepted by the client only for loopback development (`localhost`, `127.0.0.1`, `[::1]`).
- The client can receive a bearer token from an injected `tokenProvider`; tokens must come from OS-protected storage and must never be embedded in source, printed, or placed in a URL.
- The endpoint URL and model identity are trusted configuration, never model output.
- A worker is routable only when its model weights/license and genuinely free tier are verified, its current quota is known, and the remaining quota covers the task estimate. Unknown quota means **do not submit**.
- Only tasks explicitly marked `cloud-allowed` and approved for that request can be submitted. `local-only` payloads and native device actions must never reach this API.
- Do not log raw prompts, screenshots, attachments, credentials, or returned user data. Apply bounded retention and delete completed jobs when no longer needed.

## Worker descriptor

The local router needs trusted status/capacity metadata outside of the model response:

```json
{
  "id": "free-gpu-a",
  "type": "gpu",
  "status": "online",
  "capabilities": ["text-reasoning"],
  "availableSlots": 1,
  "openWeightsVerified": true,
  "openWeightsLicense": "Apache-2.0",
  "freeTierVerified": true,
  "quotaRemainingGpuSeconds": 600,
  "estimatedTotalMs": 12000,
  "modelId": "open-model-small"
}
```

`openWeightsVerified` and `freeTierVerified` are operator assertions that must be independently checked before enabling the worker. They are not proof by themselves. If quota cannot be measured or verified, leave it unavailable so the router refuses cloud dispatch.

### Read live worker status

`GET /v1/worker` returns a live snapshot used before each scheduling batch:

```json
{
  "workerId": "free-gpu-a",
  "modelId": "open-model-small",
  "status": "online",
  "capabilities": ["text-reasoning"],
  "availableSlots": 1,
  "quotaRemainingGpuSeconds": 600,
  "estimatedTotalMs": 12000
}
```

The client verifies `workerId` and `modelId` against local configuration, intersects capabilities with the configured allowlist, and treats missing/invalid capacity or quota as unavailable. The endpoint must not claim license/free-tier metadata on behalf of local verification. At each batch, the app can call `describe()` to refresh status and quota, then pass the resulting descriptors to `TaskCoordinator`; the same adapters provide `execute()` for dispatch.

## Submit a job

`POST /v1/jobs`

Headers:

```text
Content-Type: application/json
Accept: application/json
Idempotency-Key: <task.idempotencyKey>   # when present
Authorization: Bearer <short-lived token> # optional, never in URL
```

Body (the client sends only the model-task envelope needed by the worker):

```json
{
  "protocolVersion": 1,
  "taskId": "task-uuid",
  "capability": "text-reasoning",
  "modelId": "open-model-small",
  "deadlineAt": "2030-01-01T12:00:00Z",
  "payload": {
    "prompt": "The explicitly approved, minimized task input."
  }
}
```

Return HTTP `202` (or another successful 2xx) with JSON:

```json
{
  "jobId": "worker-job-uuid",
  "status": "queued"
}
```

Repeated submissions with the same idempotency key must return the same logical job or be deduplicated. The client will not automatically repeat a failed inference unless the job is marked retryable and has an idempotency key.

## Poll a job

`GET /v1/jobs/{jobId}` returns one of these states:

```json
{ "status": "queued" }
{ "status": "running" }
{ "status": "succeeded", "result": { "text": "..." } }
{ "status": "failed", "code": "temporary-unavailable", "message": "...", "retryable": true }
{ "status": "cancelled" }
```

The client ignores remote error text when writing local error summaries because a server might echo private input. The worker should still avoid echoing it. Keep `code` short and machine-readable. Results must be JSON serializable and are limited to 8 MiB by the default client configuration.

## Cancel a job

`DELETE /v1/jobs/{jobId}` requests cancellation. It should be idempotent and return any successful 2xx response; the client makes a best-effort request after local cancellation. A local cancellation remains final for the phone even when the remote worker is unavailable.

## Retry classification

The client treats HTTP `408`, `425`, `429`, and `5xx` as temporary. Other HTTP errors are not automatically retried. For a completed job with `status: "failed"`, the worker controls the `retryable` boolean; the local coordinator additionally requires a model task, no side effect, an idempotency key, and remaining attempt budget. Device actions are never retried by this rule.

## Quota and billing

Quota is not inferred from HTTP success. The provider/gateway adapter must publish a fresh worker descriptor before scheduling. A free-tier claim alone is insufficient: the model weights must be open under a compatible license, and the selected account/session must have enough remaining quota. The worker must fail closed rather than silently route to a paid or closed model.

This contract does not promise an always-on service. Kaggle/Colab notebooks remain temporary sessions; use them only in ways allowed by their current rules, and do not depend on a tunnel or background endpoint unless the provider explicitly permits it.
