package com.games.phoneskins;

import android.content.Intent;
import android.speech.RecognitionService;

/**
 * Минимальная распознающая служба, требуемая связке ассистента оболочки:
 * голосовой ввод не выполняет (оболочка открывает экран ассистента,
 * где всё делается касаниями), но системе нужна зарегистрированная служба.
 */
public class ShellRecognitionService extends RecognitionService {

    @Override
    protected void onStartListening(Intent recognitionIntent, Callback callback) {
        try {
            callback.error(android.speech.SpeechRecognizer.ERROR_CLIENT);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onCancel(Callback callback) {
        // Нечего отменять: оболочка не слушает микрофон в фоне.
    }

    @Override
    protected void onStopListening(Callback callback) {
        // То же: микрофон не используется.
    }
}
