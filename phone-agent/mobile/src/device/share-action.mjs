const MAX_SHARE_TEXT_LENGTH = 12_000;

/**
 * Deliberately small native action surface. Android/iOS choose the destination
 * in their system share UI; Phone Agent never chooses a recipient or uploads by
 * itself. The coordinator must collect an explicit confirmation first.
 */
export function createShareActionWorker({ shareApi } = {}) {
  if (typeof shareApi?.share !== 'function') throw new TypeError('React Native Share.share is required');

  return {
    descriptor: {
      id: 'device-share-sheet',
      type: 'device',
      status: 'online',
      capabilities: ['native-action.share'],
      allowedActionIds: ['share.text'],
      availableSlots: 1,
      estimatedTotalMs: 500,
    },
    executor: {
      async execute(task, { signal } = {}) {
        if (task?.kind !== 'native-action' || task.actionId !== 'share.text') {
          throw new TypeError('Only the allowlisted share.text action is supported.');
        }
        if (task.dataClass !== 'local-only' || task.userConfirmed !== true) {
          throw new Error('Sharing requires a local-only task and explicit confirmation.');
        }
        if (signal?.aborted) {
          const error = new Error('Share action was cancelled.');
          error.name = 'AbortError';
          throw error;
        }
        const message = task.payload?.message;
        if (typeof message !== 'string' || !message.trim() || message.length > MAX_SHARE_TEXT_LENGTH) {
          throw new TypeError('Share text must contain 1 to 12000 characters.');
        }

        const result = await shareApi.share({ message });
        const dismissed = shareApi.dismissedAction !== undefined && result?.action === shareApi.dismissedAction;
        return { status: dismissed ? 'native-share-sheet-dismissed' : 'native-share-sheet-completed' };
      },
    },
  };
}

export const MAX_SHARE_TEXT_LENGTH_CHARS = MAX_SHARE_TEXT_LENGTH;
