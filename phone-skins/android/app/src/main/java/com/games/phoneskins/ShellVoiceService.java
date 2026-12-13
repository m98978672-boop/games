package com.games.phoneskins;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.voice.VoiceInteractionService;
import android.service.voice.VoiceInteractionSession;

import java.util.ArrayList;

/**
 * Голосовая служба нашей оболочки: когда Phone Skins назначен ассистентом,
 * долгое нажатие Home/пилюли или кнопка ассистента открывает наш экран
 * ассистента оболочки вместо системного.
 */
public class ShellVoiceService extends VoiceInteractionService {

    @Override
    public ArrayList<String> onGetSupportedVoiceActions() {
        ArrayList<String> actions = new ArrayList<>();
        actions.add(Intent.ACTION_ASSIST);
        return actions;
    }

    @Override
    public Session onNewSession(Bundle args) {
        return new ShellSession(this);
    }

    static class ShellSession extends VoiceInteractionSession {
        ShellSession(Context context) {
            super(context);
        }

        @Override
        public void onShow(Bundle args, int flags) {
            super.onShow(args, flags);
            hide();
            try {
                Intent i = new Intent(getContext(), AssistantActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                getContext().startActivity(i);
            } catch (Exception ignored) {
            }
        }
    }
}
