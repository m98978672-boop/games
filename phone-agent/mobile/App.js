import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { LinearGradient } from 'expo-linear-gradient';
import * as SecureStore from 'expo-secure-store';
import { MobileAgent } from './src/agent/mobile-agent.mjs';
import { LlamaRnRuntime } from './src/models/llama-rn-runtime.mjs';
import { APPROVED_OPEN_MODEL_LICENSES } from './src/models/local-model-worker.mjs';
import { downloadRecommendedLocalModel, installBundledLocalModel, inspectModelDownloadState, BUNDLED_LOCAL_MODEL, BUNDLED_ASSET_NAME, RECOMMENDED_LOCAL_MODEL } from './src/models/curated-model.mjs';
import { downloadTools } from './src/device/download-tools.mjs';
import {
  OPENROUTER_MODEL_NAME,
  OPENROUTER_MODEL_PAGE_URL,
} from './src/models/openrouter-worker.mjs';
import { inspectPickedModel, copyPickedModelToAppStorage } from './src/models/model-file-picker.mjs';
import { parseDeviceActionFromReply, buildActionFollowUpPrompt, buildStopReportPrompt } from './src/device/intent-actions.mjs';
import { floatingBubble } from './src/device/floating-bubble.mjs';
import { deviceTools } from './src/device/device-tools.mjs';
import { screenTools } from './src/device/screen-tools.mjs';
import * as appSource from './src/device/app-source.mjs';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { createSqlCipherKeyValueStorage } from './src/storage/sqlcipher-kv.mjs';
import {
  checkForPhoneAgentUpdate,
  downloadVerifiedPhoneAgentUpdate,
  installDownloadedPhoneAgentUpdate,
} from './src/updates/github-updates.mjs';

const UPDATE_CHECK_COOLDOWN_MS = 60 * 60 * 1_000;
const WORK_MAX_STEPS = 25; // autonomous loop budget per task
const APP_PACKAGE = 'com.anonymous.phoneagent';
const CHAT_SUGGESTIONS = [
  'Зайди на GitHub',
  'Найди в интернете погоду на завтра',
  'Что у меня на телефоне? Проверь батарею и память',
  'Что сейчас на моём экране?',
  'Открой YouTube',
  'Закрой ненужные приложения и вернись на рабочий стол',
  'Покажи код App.js',
];

const COLORS = {
  ink: '#1F2329',
  muted: '#8A8F99',
  page: '#F7F8FA',
  surface: '#FFFFFF',
  line: '#E5E6EB',
  green: '#4D6BFE',
  greenDark: '#3B54D9',
  mint: '#EDF1FF',
  lime: '#7C9BFF',
  orange: '#9B4B19',
  orangeBg: '#FFF4E8',
  red: '#D83931',
  redBg: '#FDECEC',
  charcoal: '#171C2E',
  white: '#FFFFFF',
};

const STATUS_LABELS = {
  pending: 'Готово к запуску',
  queued: 'В локальной очереди',
  'awaiting-consent': 'Ждёт разрешения на отправку',
  'awaiting-confirmation': 'Ждёт вашего подтверждения',
  running: 'Выполняется',
  succeeded: 'Готово',
  failed: 'Не выполнено',
  cancelled: 'Отменено',
  expired: 'Истёк срок задачи',
  blocked: 'Нужна проверка перед повтором',
};

function formatBytes(bytes) {
  if (bytes === 0) return '0 KB';
  if (!Number.isFinite(bytes) || bytes < 0) return 'Размер не определён';
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.round(bytes / 1_000)} KB`;
}

function shortDate(value) {
  const date = new Date(value ?? Date.now());
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function safeErrorMessage(error) {
  const message = typeof error?.message === 'string' ? error.message : '';
  if (/SQLCipher is unavailable/i.test(message)) {
    return 'SQLCipher не найден. Запустите custom native build приложения; Expo Go не подходит. Очередь не записывалась открытым текстом.';
  }
  if (/not a database|cipher|sqlite|keystore|keychain/i.test(message)) {
    return 'Не удалось открыть защищённое хранилище. Данные не были сброшены. Проверьте доступ к хранилищу устройства.';
  }
  if (/out of memory|alloc|memory|mmap/i.test(message)) {
    return 'Эта модель не загрузилась на данном устройстве. Выгрузите её или выберите меньшую модель.';
  }
  return message.slice(0, 220) || 'Не удалось выполнить операцию.';
}

function Pill({ children, tone = 'neutral' }) {
  const styles = tone === 'green'
    ? [ui.pill, ui.pillGreen]
    : tone === 'orange'
      ? [ui.pill, ui.pillOrange]
      : [ui.pill, ui.pillNeutral];
  return <View style={styles}><Text style={ui.pillText}>{children}</Text></View>;
}

/** Model reasoning: collapsed by default, expandable when the user wants it. */
function ThoughtsBlock({ text, label = 'Мысли' }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <View style={ui.thoughtsWrap}>
      <Pressable onPress={() => setOpen((value) => !value)} style={ui.thoughtsToggle} hitSlop={6}>
        <Text style={ui.thoughtsToggleText}>{open ? `▾ ${label} (свернуть)` : `▸ ${label} (развернуть)`}</Text>
      </Pressable>
      {open ? <Text selectable style={ui.thoughtsText}>{text}</Text> : null}
    </View>
  );
}

/** Renders https links inside chat text as tappable URLs. */
function LinkifiedText({ style, children }) {
  const text = String(children ?? '');
  const pieces = [];
  const linkRe = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"…]/g;
  let cursor = 0;
  let match;
  let key = 0;
  while ((match = linkRe.exec(text)) !== null) {
    if (match.index > cursor) pieces.push(<Text key={key++}>{text.slice(cursor, match.index)}</Text>);
    const url = match[0];
    pieces.push(
      <Text
        key={key++}
        style={ui.chatLink}
        onPress={() => { Linking.openURL(url).catch(() => {}); }}
      >
        {url}
      </Text>,
    );
    cursor = match.index + url.length;
  }
  if (cursor < text.length) pieces.push(<Text key={key++}>{text.slice(cursor)}</Text>);
  return <Text selectable style={style}>{pieces.length ? pieces : text}</Text>;
}

function PrimaryButton({ title, onPress, disabled = false, busy = false, secondary = false, danger = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        ui.button,
        secondary ? ui.buttonSecondary : ui.buttonPrimary,
        danger && ui.buttonDanger,
        (disabled || busy) && ui.buttonDisabled,
        pressed && !disabled && !busy && ui.buttonPressed,
      ]}
    >
      {busy ? <ActivityIndicator color={secondary ? COLORS.greenDark : COLORS.white} size="small" /> : null}
      <Text style={[ui.buttonText, secondary && ui.buttonTextSecondary, danger && ui.buttonTextDanger]}>{title}</Text>
    </Pressable>
  );
}

function SectionTitle({ eyebrow, title, right }) {
  return (
    <View style={ui.sectionHeading}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={ui.eyebrow}>{eyebrow}</Text> : null}
        <Text style={ui.sectionTitle}>{title}</Text>
      </View>
      {right}
    </View>
  );
}

function OrbitArt() {
  return (
    <View accessibilityElementsHidden style={ui.orbitArt}>
      <View style={ui.orbitRingOuter} />
      <View style={ui.orbitRingInner} />
      <View style={ui.orbitCore}><Text style={ui.orbitGlyph}>✦</Text></View>
      <View style={ui.orbitDotOne} />
      <View style={ui.orbitDotTwo} />
    </View>
  );
}

function TaskCard({ task, onApprove, onDeny, onCancel, onShareResult, busy }) {
  const waitingApproval = task.state === 'awaiting-confirmation';
  const waitingConsent = task.state === 'awaiting-consent';
  const blocked = task.state === 'blocked';
  const cloudTask = task.kind === 'model' && task.routePreference === 'cloud';
  const shareTask = task.kind === 'native-action' && task.actionId === 'share.text';
  const deviceTask = task.kind === 'native-action' && !shareTask;
  const taskTitle = shareTask
    ? 'Передача через системное меню'
    : deviceTask ? 'Действие устройства'
    : cloudTask ? `Запрос · ${OPENROUTER_MODEL_NAME}` : 'Локальный запрос';
  return (
    <View style={[ui.taskCard, waitingApproval && ui.taskCardApproval, blocked && ui.taskCardBlocked]}>
      <View style={ui.taskTopline}>
        <Text style={ui.taskTitle}>{taskTitle}</Text>
        <Pill tone={waitingApproval ? 'orange' : task.state === 'succeeded' ? 'green' : 'neutral'}>
          {STATUS_LABELS[task.state] ?? task.state}
        </Pill>
      </View>
      <Text style={ui.taskMeta}>{shortDate(task.createdAt)} · {task.id.slice(0, 12)}</Text>
      {task.kind === 'native-action' && task.actionId === 'share.text' ? (
        <View style={ui.previewBox}>
          <Text style={ui.previewLabel}>ТОЧНО БУДЕТ ПЕРЕДАНО</Text>
          <Text selectable style={ui.previewText}>{task.payload?.message ?? ''}</Text>
        </View>
      ) : null}
      {deviceTask && task.summary ? (
        <View style={ui.previewBox}>
          <Text style={ui.previewLabel}>ЧТО БУДЕТ ОТКРЫТО</Text>
          <Text selectable style={ui.previewText}>{task.summary}</Text>
        </View>
      ) : null}
      {task.kind === 'model' && task.payload?.prompt ? (
        <Text style={ui.taskBody} numberOfLines={3}>{task.payload.prompt}</Text>
      ) : null}
      {waitingConsent ? (
        <Text style={ui.blockedNote}>
          {cloudTask
            ? 'После перезапуска требуется новое разрешение. Если продолжить, этот точный текст уйдёт в OpenRouter; провайдер обработки может быть за пределами ЕС. Не отправляйте секретные или чувствительные данные.'
            : 'Для этой задачи требуется отдельное разрешение на облачную обработку.'}
        </Text>
      ) : null}
      {shareTask && task.state === 'succeeded' ? (
        <Text style={ui.helperText}>
          {task.result?.status === 'native-share-sheet-dismissed'
            ? 'Системное меню закрыто без выбора получателя.'
            : 'Системное меню закрыто; получателя выбирали вы, а не Phone Agent.'}
        </Text>
      ) : null}
      {deviceTask && task.state === 'succeeded' ? (
        <>
          <Text style={ui.helperText}>✓ {task.result?.detail ?? 'Действие выполнено.'}</Text>
          {typeof task.result?.output === 'string' && task.result.output ? (
            <View style={ui.previewBox}>
              <Text style={ui.previewLabel}>РЕЗУЛЬТАТ</Text>
              <Text selectable style={ui.previewText}>{task.result.output}</Text>
            </View>
          ) : null}
        </>
      ) : null}
      {typeof task.result?.text === 'string' ? (
        <View style={ui.resultBox}>
          <Text style={ui.resultLabel}>{cloudTask ? `ОТВЕТ ИЗ ОБЛАКА · ${OPENROUTER_MODEL_NAME}` : 'ОТВЕТ НА УСТРОЙСТВЕ'}</Text>
          <Text selectable style={ui.resultText}>{task.result.text}</Text>
          {task.kind === 'model' && typeof onShareResult === 'function' ? (
            <PrimaryButton title="Поделиться ответом" secondary onPress={() => onShareResult(task)} disabled={busy} />
          ) : null}
        </View>
      ) : null}
      {blocked ? <Text style={ui.blockedNote}>{task.lastError?.message ?? 'Не запускайте задачу повторно, пока не проверите результат предыдущего действия.'}</Text> : null}
      {waitingApproval ? (
        <View style={ui.taskActions}>
          {shareTask ? (
            <>
              <PrimaryButton title="Подтвердить и открыть меню" onPress={() => onApprove(task.id)} busy={busy} />
              <PrimaryButton title="Не делиться" onPress={() => onDeny(task.id)} secondary disabled={busy} />
            </>
          ) : deviceTask ? (
            <>
              <PrimaryButton title="Подтвердить действие" onPress={() => onApprove(task.id)} busy={busy} />
              <PrimaryButton title="Не выполнять" onPress={() => onDeny(task.id)} secondary disabled={busy} />
            </>
          ) : (
            <>
              <PrimaryButton title="Подтвердить задачу" onPress={() => onApprove(task.id)} busy={busy} />
              <PrimaryButton title="Отменить" onPress={() => onDeny(task.id)} secondary disabled={busy} />
            </>
          )}
        </View>
      ) : waitingConsent ? (
        <View style={ui.taskActions}>
          <PrimaryButton
            title={cloudTask ? 'Разрешить и отправить' : 'Разрешить задачу'}
            onPress={() => onApprove(task.id)}
            busy={busy}
          />
          <PrimaryButton
            title={cloudTask ? 'Не отправлять' : 'Отменить задачу'}
            onPress={() => onDeny(task.id)}
            danger
            secondary
            disabled={busy}
          />
        </View>
      ) : ['pending', 'queued'].includes(task.state) || (task.state === 'running' && task.kind === 'model') ? (
        <View style={ui.taskActions}>
          {task.state === 'queued' && !shareTask ? (
            <Text style={ui.blockedNote}>
              {cloudTask
                ? 'Запрос ждёт подключённого OpenRouter. Подключите облако в карточке выше — задача отправится сразу после проверки квоты.'
                : 'Запрос ждёт загрузки локальной модели. Скачайте рекомендованную модель или импортируйте свою в карточке выше — задача выполнится сразу.'}
            </Text>
          ) : null}
          <PrimaryButton title="Отменить задачу" onPress={() => onCancel(task.id)} secondary disabled={busy} />
        </View>
      ) : task.state === 'running' && shareTask ? (
        <Text style={ui.helperText}>Чтобы отменить передачу, закройте системное меню без выбора получателя.</Text>
      ) : task.state === 'running' && deviceTask ? (
        <Text style={ui.helperText}>Открываем системное приложение…</Text>
      ) : null}
    </View>
  );
}

function ModelSetupModal({
  visible,
  onClose,
  onInstall,
  selectedFile,
  setSelectedFile,
  modelId,
  setModelId,
  license,
  setLicense,
  sourceUrl,
  setSourceUrl,
  licenseVerified,
  setLicenseVerified,
  busy,
  setError,
}) {
  const chooseModel = async () => {
    setError('');
    try {
      const selected = await inspectPickedModel({ picker: DocumentPicker, fileSystem: FileSystem });
      if (!selected) return;
      setSelectedFile(selected);
      setModelId((current) => current || selected.fileName.replace(/\.gguf$/i, ''));
    } catch (error) {
      setError(safeErrorMessage(error));
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={ui.modalSafeArea} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={ui.modalContent} keyboardShouldPersistTaps="handled">
          <View style={ui.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={ui.eyebrow}>ЛОКАЛЬНЫЙ INFERENCE</Text>
              <Text style={ui.modalTitle}>Добавить модель</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={onClose} style={ui.closeButton}>
              <Text style={ui.closeButtonText}>Закрыть</Text>
            </Pressable>
          </View>
          <Text style={ui.bodyText}>
            Модель выбирается из файла на телефоне. Поддерживаются GGUF-файлы строго меньше 40 десятичных GB. Файл копируется в кэш и может быть очищен ОС; реальная загрузка зависит от памяти и чипа телефона. Если не хотите искать файл вручную, скачайте рекомендованную модель прямо в карточке ниже — она проверяется по SHA-256, сохраняется один раз и не скачивается повторно.
          </Text>

          <View style={ui.formGroup}>
            <Text style={ui.inputLabel}>Файл модели</Text>
            <PrimaryButton title={selectedFile ? 'Выбрать другой GGUF-файл' : 'Выбрать GGUF-файл'} onPress={chooseModel} secondary disabled={busy} />
            {selectedFile ? <Text style={ui.fileInfo}>{selectedFile.fileName} · {formatBytes(selectedFile.bytes)}</Text> : null}
          </View>

          <View style={ui.formGroup}>
            <Text style={ui.inputLabel}>Название модели</Text>
            <TextInput
              value={modelId}
              onChangeText={setModelId}
              placeholder="Например, model-1.5b-q4"
              placeholderTextColor="#A5ABB5"
              style={ui.textField}
              autoCapitalize="none"
              editable={!busy}
            />
          </View>

          <View style={ui.formGroup}>
            <Text style={ui.inputLabel}>Проверенная лицензия</Text>
            <View style={ui.licenseChips}>
              {APPROVED_OPEN_MODEL_LICENSES.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setLicense(item)}
                  style={[ui.licenseChip, license === item && ui.licenseChipActive]}
                >
                  <Text style={[ui.licenseChipText, license === item && ui.licenseChipTextActive]}>{item}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={ui.helperText}>Лицензии с ограничениями вроде NC/только для исследований не входят в этот список.</Text>
          </View>

          <View style={ui.formGroup}>
            <Text style={ui.inputLabel}>Официальная карточка модели / источник весов</Text>
            <TextInput
              value={sourceUrl}
              onChangeText={setSourceUrl}
              placeholder="https://huggingface.co/..."
              placeholderTextColor="#A5ABB5"
              style={ui.textField}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              editable={!busy}
            />
          </View>

          <View style={ui.verificationRow}>
            <Switch value={licenseVerified} onValueChange={setLicenseVerified} disabled={busy} trackColor={{ true: COLORS.green }} />
            <Text style={ui.verificationText}>
              Я проверил(а) официальную лицензию исходных весов и GGUF-квантизации; она разрешает открытое использование.
            </Text>
          </View>
          <Text style={ui.helperText}>
            Приложение не может независимо подтвердить лицензию офлайн. Эта отметка — ваше подтверждение; источник и идентификатор лицензии сохраняются в настройках.
          </Text>

          <PrimaryButton
            title="Проверить и загрузить локально"
            onPress={onInstall}
            busy={busy}
            disabled={!selectedFile || !modelId.trim() || !license || !sourceUrl.trim() || !licenseVerified}
          />
          <Text style={ui.modalFootnote}>Файл модели останется на устройстве. Локальные запросы никогда не отправляются в облако; облачный маршрут выбирается отдельно и требует подтверждения каждого запроса.</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function CloudSetupModal({ visible, onClose, onConnect, busy }) {
  const [apiKey, setApiKey] = useState('');
  const [apiBase, setApiBase] = useState('');
  const [connectionError, setConnectionError] = useState('');

  const connect = async () => {
    setConnectionError('');
    const result = await onConnect(apiKey, apiBase.trim());
    if (result?.ok) {
      setApiKey('');
      setApiBase('');
      setConnectionError('');
    } else {
      setConnectionError(result?.message ?? 'Не удалось проверить ключ. Проверьте его и повторите попытку.');
    }
  };

  const openKeys = async () => {
    try {
      await Linking.openURL('https://openrouter.ai/keys');
    } catch {
      setConnectionError('Не удалось открыть страницу ключей OpenRouter.');
    }
  };

  const close = () => {
    setApiKey('');
    setApiBase('');
    setConnectionError('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={ui.modalSafeArea} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={ui.modalContent} keyboardShouldPersistTaps="handled">
          <View style={ui.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={ui.eyebrow}>ОБЛАЧНЫЙ РЕЖИМ · ПО ЖЕЛАНИЮ</Text>
              <Text style={ui.modalTitle}>Подключить OpenRouter</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={close} style={ui.closeButton}>
              <Text style={ui.closeButtonText}>Закрыть</Text>
            </Pressable>
          </View>

          <View style={ui.providerModelCard}>
            <View style={ui.modelIcon}><Text style={ui.modelIconText}>N</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={ui.cardEyebrow}>ЗАКРЕПЛЁННАЯ МОДЕЛЬ</Text>
              <Text style={ui.modelTitle}>{OPENROUTER_MODEL_NAME}</Text>
              <Text style={ui.modelInfo}>NVIDIA · OpenMDW-1.1 · бесплатная версия</Text>
            </View>
          </View>

          <Text style={ui.bodyText}>
            Создайте собственный API-ключ OpenRouter. Ключ хранится только в Android Keystore / iOS Keychain; в APK и обычной очереди его нет. Приложение перед каждым облачным запросом проверяет бесплатную цену и доступный дневной лимит.
          </Text>
          <Text style={ui.helperText}>
            Если openrouter.ai показывает «Вы заблокированы» (Cloudflare) — это блокировка по региону/провайдеру или из-за встроенных переводчиков браузера. Создайте ключ с другого устройства или через VPN: ключ — это просто строка, которую можно вставить сюда. Если провайдер блокирует и сам API — введите адрес совместимого зеркала/прокси ниже.
          </Text>
          <Pressable accessibilityRole="link" onPress={openKeys} style={ui.externalLink}>
            <Text style={ui.linkText}>Создать API-ключ на OpenRouter ↗</Text>
          </Pressable>

          <View style={ui.formGroup}>
            <Text style={ui.inputLabel}>API-ключ OpenRouter</Text>
            <TextInput
              value={apiKey}
              onChangeText={(value) => { setApiKey(value); setConnectionError(''); }}
              placeholder="sk-or-v1-…"
              placeholderTextColor="#A5ABB5"
              style={ui.textField}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              textContentType="password"
              editable={!busy}
              accessibilityLabel="OpenRouter API key"
            />
          </View>

          <View style={ui.formGroup}>
            <Text style={ui.inputLabel}>Адрес API — только если openrouter.ai заблокирован</Text>
            <TextInput
              value={apiBase}
              onChangeText={(value) => { setApiBase(value); setConnectionError(''); }}
              placeholder="https://openrouter.ai/api/v1/ (по умолчанию)"
              placeholderTextColor="#A5ABB5"
              style={ui.textField}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              accessibilityLabel="OpenRouter-compatible API base URL"
            />
            <Text style={ui.helperText}>
              Необязательно. Адрес OpenRouter-совместимого зеркала или прокси, если провайдер закрывает доступ к openrouter.ai. Только HTTPS. Проверяйте источник зеркала: через него увидит и ключ, и запросы.
            </Text>
          </View>

          <View style={ui.privacyNotice}>
            <Text style={ui.privacyNoticeTitle}>Передача данных — только после подтверждения</Text>
            <Text style={ui.privacyNoticeText}>
              Отправляемый текст виден OpenRouter и выбранному им inference-провайдеру. Условия хранения и расположение обработки зависят от провайдера; регион ЕС не гарантируется. Не отправляйте пароли, медицинские, финансовые или другие чувствительные данные.
            </Text>
            <Text style={ui.privacyNoticeText}>
              Модель сейчас указана как бесплатная; доступность и лимиты могут меняться. Запрос содержит только модель с суффиксом :free, без платных fallback-моделей.
            </Text>
          </View>

          {connectionError ? <View style={ui.errorBox}><Text style={ui.errorText}>{connectionError}</Text></View> : null}
          <PrimaryButton title="Проверить ключ и подключить" onPress={connect} busy={busy} disabled={!apiKey.trim()} />
          <Text style={ui.modalFootnote}>Ваш ключ не включён в отправляемый prompt и не выводится в логи. Отключить облако можно в карточке OpenRouter.</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export default function App() {
  const agentRef = useRef(null);
  const pollTimerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState('');
  const [tasks, setTasks] = useState([]);
  const [configuredModel, setConfiguredModel] = useState(null);
  const [loadedModelId, setLoadedModelId] = useState(null);
  const [modelDownload, setModelDownload] = useState(null);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudQuota, setCloudQuota] = useState(null);
  const [promptMode, setPromptMode] = useState('local');
  const [cloudSetupVisible, setCloudSetupVisible] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [shareDraft, setShareDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modelModalVisible, setModelModalVisible] = useState(false);
  const [selectedModelFile, setSelectedModelFile] = useState(null);
  const [modelId, setModelId] = useState('');
  const [license, setLicense] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [licenseVerified, setLicenseVerified] = useState(false);
  const [updateStatus, setUpdateStatus] = useState({ checking: false, result: null, error: '' });
  const [updateDownload, setUpdateDownloadState] = useState({ tag: '', phase: 'idle', bytesWritten: 0, bytesExpected: 0, apkUri: '', error: '' });
  const updateCheckInProgressRef = useRef(false);
  const lastUpdateCheckAtRef = useRef(0);
  const updateDownloadInFlightRef = useRef(false);
  const updateDownloadRef = useRef(updateDownload);
  const setUpdateDownload = useCallback((next) => {
    updateDownloadRef.current = typeof next === 'function' ? next(updateDownloadRef.current) : next;
    setUpdateDownloadState(updateDownloadRef.current);
  }, []);

  const openUpdateRelease = useCallback(async (release) => {
    try {
      await Linking.openURL(release.releaseUrl);
    } catch {
      setUpdateStatus((current) => ({
        ...current,
        error: 'Не удалось открыть страницу обновления GitHub. Попробуйте ещё раз.',
      }));
    }
  }, []);

  const downloadUpdate = useCallback(async (release) => {
    if (Platform.OS !== 'android' || !release?.available) return;
    const current = updateDownloadRef.current;
    if (current.phase === 'downloading' || current.phase === 'verifying') return;
    if (current.phase === 'ready' && current.tag === release.latestTag) return;

    updateDownloadInFlightRef.current = true;
    setUpdateDownload({
      tag: release.latestTag,
      phase: 'downloading',
      bytesWritten: 0,
      bytesExpected: release.apkSizeBytes ?? 0,
      apkUri: '',
      error: '',
    });
    try {
      const downloaded = await downloadVerifiedPhoneAgentUpdate({
        update: release,
        fileSystem: FileSystem,
        downloadTools,
        onProgress: ({ phase, bytesWritten, bytesExpected }) => {
          setUpdateDownload((state) => ({
            ...state,
            phase: phase === 'verify' ? 'verifying' : phase === 'ready' ? 'ready' : 'downloading',
            bytesWritten,
            bytesExpected,
          }));
        },
      });
      setUpdateDownload({
        tag: downloaded.tag,
        phase: 'ready',
        bytesWritten: downloaded.bytes,
        bytesExpected: downloaded.bytes,
        apkUri: downloaded.apkUri,
        error: '',
      });
    } catch (error) {
      setUpdateDownload({
        tag: release.latestTag,
        phase: 'failed',
        bytesWritten: 0,
        bytesExpected: 0,
        apkUri: '',
        error: error?.safeMessage || 'Не удалось скачать обновление. Проверьте подключение к интернету и попробуйте ещё раз.',
      });
    } finally {
      updateDownloadInFlightRef.current = false;
    }
  }, [setUpdateDownload]);

  const installUpdate = useCallback(async () => {
    const ready = updateDownloadRef.current;
    if (ready.phase !== 'ready' || !ready.apkUri) return;
    try {
      await installDownloadedPhoneAgentUpdate({
        apkUri: ready.apkUri,
        fileSystem: FileSystem,
        intentLauncher: IntentLauncher,
      });
    } catch (error) {
      setUpdateDownload((state) => ({
        ...state,
        phase: 'failed',
        error: error?.safeMessage || 'Не удалось открыть установщик Android.',
      }));
    }
  }, [setUpdateDownload]);

  const checkForUpdates = useCallback(async ({ force = false } = {}) => {
    if (Platform.OS !== 'android' || updateCheckInProgressRef.current) return;
    const now = Date.now();
    if (!force && now - lastUpdateCheckAtRef.current < UPDATE_CHECK_COOLDOWN_MS) return;

    updateCheckInProgressRef.current = true;
    lastUpdateCheckAtRef.current = now;
    setUpdateStatus((current) => ({ ...current, checking: true, error: '' }));
    try {
      const result = await checkForPhoneAgentUpdate({ platform: Platform.OS });
      setUpdateStatus({ checking: false, result, error: '' });
      if (result.available) void downloadUpdate(result);
    } catch {
      setUpdateStatus((current) => ({
        ...current,
        checking: false,
        error: 'Не удалось проверить обновления. Проверьте подключение к интернету и повторите попытку.',
      }));
    } finally {
      updateCheckInProgressRef.current = false;
    }
  }, [downloadUpdate]);

  useEffect(() => {
    if (!ready || Platform.OS !== 'android') return undefined;
    void checkForUpdates();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void checkForUpdates();
    });
    return () => subscription.remove();
  }, [ready, checkForUpdates]);

  useEffect(() => {
    let cancelled = false;
    let runtime;
    (async () => {
      const storage = await createSqlCipherKeyValueStorage();
      runtime = new LlamaRnRuntime();
      const agent = new MobileAgent({
        storage,
        shareApi: Share,
        localModelRuntime: runtime,
        secureStore: SecureStore,
        idFactory: () => Crypto.randomUUID(),
        intentLauncher: IntentLauncher,
        linking: Linking,
        deviceTools,
        fileSystem: FileSystem,
        appSource,
        screenTools,
        downloadTools,
        clipboard: Clipboard,
      });
      agentRef.current = agent;
      const initialized = await agent.initialize();
      if (cancelled) {
        await runtime.unload();
        return;
      }
      setTasks(initialized.tasks);
      setConfiguredModel(initialized.configuredModel);
      setLoadedModelId(agent.getLoadedModelId());
      setCloudConnected(initialized.cloudConfigured);
      setReady(true);
    })().catch((error) => {
      if (!cancelled) setBootError(safeErrorMessage(error));
    });
    return () => {
      cancelled = true;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      const current = agentRef.current;
      if (current) void current.unloadLocalModel().catch(() => {});
      else if (runtime) void runtime.unload().catch(() => {});
    };
  }, []);

  const refresh = async () => {
    const agent = agentRef.current;
    if (!agent) return;
    const [currentTasks] = await Promise.all([agent.listTasks()]);
    setTasks(currentTasks);
    setConfiguredModel(agent.getConfiguredModel());
    setLoadedModelId(agent.getLoadedModelId());
    setCloudConnected(agent.getCloudConnectionStatus().configured);
  };

  const dispatchInBackground = () => {
    const agent = agentRef.current;
    if (!agent) return;
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    const timer = setInterval(() => { void refresh().catch(() => {}); }, 400);
    pollTimerRef.current = timer;
    void agent.runQueuedTasks()
      .then(() => refresh())
      .catch((error) => setError(safeErrorMessage(error)))
      .finally(() => {
        clearInterval(timer);
        if (pollTimerRef.current === timer) pollTimerRef.current = null;
      });
  };

  // Streamed local-model tokens: thoughts and answer text start appearing in
  // the chat while the model is still generating them, instead of after the
  // whole completion. Thoughts render collapsed and expandable.
  const [localStream, setLocalStream] = useState(null);
  const streamAccumRef = useRef(null);
  const streamUiTimerRef = useRef(null);

  useEffect(() => {
    const agent = agentRef.current;
    if (!ready || typeof agent?.subscribeLocalTokens !== 'function') return undefined;
    // Tokens arrive many times per second; rendering the whole chat on every
    // token makes phones lag. Accumulate in a ref and flush the UI at most
    // every 250ms. The final answer is re-read from the store anyway.
    const scheduleFlush = () => {
      if (streamUiTimerRef.current) return;
      streamUiTimerRef.current = setTimeout(() => {
        streamUiTimerRef.current = null;
        setLocalStream(streamAccumRef.current ? { ...streamAccumRef.current } : null);
      }, 250);
    };
    const unsubscribe = agent.subscribeLocalTokens(({ taskId, kind, text }) => {
      const prev = streamAccumRef.current;
      const same = prev?.taskId === taskId;
      streamAccumRef.current = {
        taskId,
        answer: (same ? prev.answer : '') + (kind === 'thought' ? '' : text),
        thought: (same ? prev.thought : '') + (kind === 'thought' ? text : ''),
      };
      scheduleFlush();
    });
    return () => {
      unsubscribe();
      if (streamUiTimerRef.current) {
        clearTimeout(streamUiTimerRef.current);
        streamUiTimerRef.current = null;
      }
    };
  }, [ready]);

  useEffect(() => {
    const activeId = localStream?.taskId ?? streamAccumRef.current?.taskId;
    if (!activeId) return;
    const finished = tasks.some((task) => task.id === activeId
      && ['succeeded', 'failed', 'cancelled', 'expired', 'blocked'].includes(task.state));
    if (finished) {
      streamAccumRef.current = null;
      setLocalStream(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks]);

  const perform = async (operation, { taskId } = {}) => {
    setBusy(true);
    setBusyTaskId(taskId ?? null);
    setError('');
    setNotice('');
    try {
      await operation();
      await refresh();
    } catch (error) {
      setError(safeErrorMessage(error));
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
      setBusyTaskId(null);
    }
  };

  const pickAndInstallModel = async () => {
    const selected = selectedModelFile;
    if (!selected) throw new Error('Сначала выберите GGUF-файл.');
    const imported = await copyPickedModelToAppStorage({ selected, fileSystem: FileSystem });
    try {
      const normalizedId = modelId.trim().replace(/\s+/g, '-').slice(0, 80);
      const model = {
        id: normalizedId,
        modelPath: imported.modelPath,
        modelBytes: imported.modelBytes,
        license,
        sourceUrl: sourceUrl.trim(),
        licenseVerifiedByUser: licenseVerified,
      };
      await agentRef.current.loadLocalModel(model);
      setModelModalVisible(false);
      setSelectedModelFile(null);
      setNotice('Модель загружена локально. Запросы остаются на устройстве.');
    } catch (error) {
      const configured = agentRef.current?.getConfiguredModel?.();
      if (configured?.modelPath !== imported.modelPath) {
        await FileSystem.deleteAsync(imported.modelPath, { idempotent: true }).catch(() => {});
      }
      throw error;
    }
  };

  const modelDownloadInFlightRef = useRef(false);
  const autoResumeAttemptedRef = useRef(false);

  const installBundledModel = async () => {
    if (modelDownloadInFlightRef.current) return;
    if (agentRef.current?.getConfiguredModel()) return;
    if (!downloadTools.isAvailable() || !downloadTools.hasBundledAsset(BUNDLED_ASSET_NAME)) return;
    modelDownloadInFlightRef.current = true;
    setError('');
    setModelDownload({ phase: 'extract', bytesWritten: 0, bytesExpected: BUNDLED_LOCAL_MODEL.fileBytes });
    setNotice('Устанавливаем встроенную модель из приложения — скачивать ничего не нужно.');
    try {
      const bundled = await installBundledLocalModel({
        fileSystem: FileSystem,
        downloadTools,
        onProgress: (progress) => setModelDownload(progress),
      });
      setModelDownload({ phase: 'load', bytesWritten: bundled.modelBytes, bytesExpected: bundled.modelBytes });
      await agentRef.current.loadLocalModel(bundled);
      setConfiguredModel(bundled);
      setLoadedModelId(agentRef.current.getLoadedModelId());
      setNotice(`${BUNDLED_LOCAL_MODEL.name} установлена из приложения и работает локально.`);
    } catch (error) {
      setNotice('');
      setError(safeErrorMessage(error));
    } finally {
      setModelDownload(null);
      modelDownloadInFlightRef.current = false;
      await refresh().catch(() => {});
    }
  };

  const startRecommendedModelDownload = async () => {
    if (modelDownloadInFlightRef.current) return;
    if (agentRef.current?.getConfiguredModel()?.id === RECOMMENDED_LOCAL_MODEL.id) return;
    modelDownloadInFlightRef.current = true;
    setError('');
    setModelDownload({ phase: 'download', bytesWritten: 0, bytesExpected: RECOMMENDED_LOCAL_MODEL.fileBytes });
    try {
      const model = await downloadRecommendedLocalModel({
        fileSystem: FileSystem,
        downloadTools,
        onProgress: (progress) => setModelDownload(progress),
      });
      setModelDownload({ phase: 'load', bytesWritten: model.modelBytes, bytesExpected: model.modelBytes });
      await agentRef.current.loadLocalModel(model);
      setNotice(`${RECOMMENDED_LOCAL_MODEL.name} загружена, проверена по SHA-256 и работает локально.`);
    } catch (error) {
      setError(safeErrorMessage(error));
    } finally {
      setModelDownload(null);
      modelDownloadInFlightRef.current = false;
      await refresh().catch(() => {});
    }
  };

  useEffect(() => {
    if (!ready || autoResumeAttemptedRef.current) return undefined;
    autoResumeAttemptedRef.current = true;
    void (async () => {
      try {
        if (agentRef.current?.getConfiguredModel()) return;
        // The default model ships inside the APK: install it locally on the
        // first launch so the assistant works with no download at all.
        if (downloadTools.isAvailable() && downloadTools.hasBundledAsset(BUNDLED_ASSET_NAME)) {
          await installBundledModel();
          return;
        }
        const state = await inspectModelDownloadState({ fileSystem: FileSystem });
        if (state === 'partial') {
          setNotice('Продолжаем прерванную загрузку модели в фоне — с места остановки, без повторной загрузки.');
          await startRecommendedModelDownload();
        }
      } catch (error) {
        setModelDownload(null);
        setError(safeErrorMessage(error));
      }
    })();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const onDownloadRecommendedModel = () => {
    void startRecommendedModelDownload();
  };

  const connectOpenRouter = async (apiKey, apiBase) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const connection = await agentRef.current.connectCloudApiKey(apiKey, apiBase ? { apiBase } : {});
      setCloudConnected(true);
      setCloudQuota({ remaining: connection.quotaRemainingRequests, limit: connection.dailyRequestLimit });
      setPromptMode('cloud');
      setCloudSetupVisible(false);
      setNotice(`OpenRouter подключён · бесплатная квота: ${connection.quotaRemainingRequests} из ${connection.dailyRequestLimit} запросов сегодня.`);
      await refresh();
      return { ok: true };
    } catch (error) {
      const message = safeErrorMessage(error);
      setError(message);
      return { ok: false, message };
    } finally {
      setBusy(false);
    }
  };

  const disconnectOpenRouter = () => {
    Alert.alert(
      'Отключить OpenRouter?',
      'Ключ будет удалён из защищённого хранилища. Незавершённые облачные задачи будут отменены; уже отправленный провайдеру текст нельзя отозвать.',
      [
        { text: 'Оставить подключённым', style: 'cancel' },
        {
          text: 'Отключить',
          style: 'destructive',
          onPress: () => perform(async () => {
            await agentRef.current.disconnectCloud();
            setCloudConnected(false);
            setCloudQuota(null);
            setPromptMode('local');
            setNotice('OpenRouter отключён. Ключ удалён из защищённого хранилища.');
          }),
        },
      ],
    );
  };

  const onAttachImage = () => {
    void (async () => {
      try {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
        if (result.canceled || !result.assets?.length) return;
        const picked = result.assets[0];
        setAttachments((prev) => [...prev, {
          uri: picked.uri,
          name: picked.fileName ?? 'изображение',
        }].slice(0, 4));
        const modelId = String(agentRef.current?.getLoadedModelId?.() ?? '');
        if (modelId.includes('qwen3')) {
          setNotice('Фото прикреплено. Модель Qwen3 — текстовая и не видит изображения: для фото нужна vision-модель (например Gemma 3).');
        } else {
          setNotice('Изображение прикреплено к запросу.');
        }
      } catch (error) {
        setError(safeErrorMessage(error));
      }
    })();
  };

  const onFinishWork = () => {
    const work = workRef.current;
    if (!work.active || work.stopping) return;
    work.stopping = true;
    setWorkInfo({ active: true, stepCount: work.steps.length, stopping: true });
    for (const task of tasks) {
      if (!['model', 'native-action'].includes(task.kind)) continue;
      if (['succeeded', 'failed', 'cancelled', 'expired', 'blocked'].includes(task.state)) continue;
      void agentRef.current.cancelTask(task.id);
    }
    if (!work.stopQueued) {
      work.stopQueued = true;
      void (async () => {
        try {
          const queued = await agentRef.current.queueLocalPrompt(
            buildStopReportPrompt({ userPrompt: work.goal, history: work.steps }),
            { deviceActions: false },
          );
          modelHopsRef.current.set(queued.id, WORK_MAX_STEPS + 1);
          await refresh();
          dispatchInBackground();
        } catch (error) {
          setError(safeErrorMessage(error));
        }
      })();
    }
  };

  const onAsk = () => {
    const value = prompt.trim();
    if (!value) return;
    if (promptMode === 'cloud') {
      if (!cloudConnected) {
        setCloudSetupVisible(true);
        return;
      }
      // Sending in the cloud mode IS the consent: the user explicitly picked
      // «Облако» and pressed send. Quota and free-model checks still apply.
      if (attachments.length) {
        setNotice('Облако не получает изображения — фото остаются на устройстве. Отправьте запрос в режиме «На устройстве».');
        return;
      }
      perform(async () => {
        await agentRef.current.queueCloudPrompt(value, { consentConfirmed: true });
        setPrompt('');
        setNotice('Запрос отправлен в OpenRouter (бесплатная модель, без платных замен).');
        dispatchInBackground();
      });
      return;
    }
    perform(async () => {
      await agentRef.current.queueLocalPrompt(value, {
        deviceActions: true,
        mediaPaths: attachments.map((item) => item.uri),
      });
      setPrompt('');
      setAttachments([]);
      const isWork = Boolean(agentRef.current.getLoadedModelId());
      workRef.current = { active: isWork, goal: value, steps: [], stopping: false, stopQueued: false };
      setWorkInfo(isWork ? { active: true, stepCount: 0, stopping: false } : { active: false, stepCount: 0, stopping: false });
      chatNearBottomRef.current = true;
      if (!agentRef.current.getLoadedModelId()) {
        setNotice('Запрос сохранён только в локальной очереди. Загрузите совместимую модель, чтобы выполнить его.');
      }
      dispatchInBackground();
    });
  };

  const onPrepareShare = () => {
    const value = shareDraft.trim();
    if (!value) return;
    perform(async () => {
      // The «Поделиться» press is the confirmation: open the system share
      // sheet right away, where the user picks the target app.
      const shareTask = await agentRef.current.prepareShare(value);
      setShareDraft('');
      if (shareTask?.state === 'awaiting-confirmation') {
        await agentRef.current.resolveApproval(shareTask.id, true);
      }
      setNotice('Открываю системное меню «Поделиться» — выберите приложение.');
    });
  };

  const onApprove = (taskId) => perform(() => agentRef.current.resolveApproval(taskId, true), { taskId });
  const onDeny = (taskId) => perform(() => agentRef.current.resolveApproval(taskId, false), { taskId });
  const onCancel = (taskId) => perform(() => agentRef.current.cancelTask(taskId), { taskId });
  const onShareResult = (task) => {
    const text = task?.result?.text;
    if (typeof text !== 'string' || !text.trim()) return;
    perform(async () => {
      await agentRef.current.prepareShare(text.trim());
      setNotice('Ответ подготовлен к передаче. Проверьте точный текст и подтвердите — системное меню откроется только после подтверждения.');
    });
  };

  const onLoadConfiguredModel = () => perform(async () => {
    const model = agentRef.current.getConfiguredModel();
    if (!model) throw new Error('Сохранённая модель не найдена.');
    const info = await FileSystem.getInfoAsync(model.modelPath);
    if (!info?.exists || info.size !== model.modelBytes) throw new Error('Файл сохранённой модели отсутствует или изменил размер. Выберите его заново.');
    await agentRef.current.loadConfiguredModel();
    setNotice('Локальная модель загружена.');
  });

  const onUnloadModel = () => perform(async () => {
    await agentRef.current.unloadLocalModel();
    setNotice('Модель выгружена из памяти; её файл и настройки сохранены на устройстве.');
  });

  const onForgetModel = () => {
    Alert.alert('Удалить локальную модель?', 'Настройки будут удалены, а GGUF-файл — из хранилища приложения.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => perform(async () => {
          const model = agentRef.current.getConfiguredModel();
          await agentRef.current.forgetLocalModel();
          if (model?.modelPath) await FileSystem.deleteAsync(model.modelPath, { idempotent: true });
          setNotice('Локальная модель удалена с устройства.');
        }),
      },
    ]);
  };

  const [tab, setTab] = useState('chat');
  const [bubbleOn, setBubbleOn] = useState(false);
  const [bubbleGranted, setBubbleGranted] = useState(false);
  const [permFiles, setPermFiles] = useState(false);
  const [permSettings, setPermSettings] = useState(false);
  const [permScreen, setPermScreen] = useState(false);
  const [diaryEntries, setDiaryEntries] = useState([]);
  const bubbleOnRef = useRef(false);
  const chatInputRef = useRef(null);
  const handledProposalsRef = useRef(new Set());
  const actionSourceRef = useRef(new Map()); // action task id -> { userPrompt, description, hops }
  const followUpStartedRef = useRef(new Set());
  const modelHopsRef = useRef(new Map()); // model task id -> follow-up hop count
  const [attachments, setAttachments] = useState([]); // [{ uri, name }]
  const workRef = useRef({ active: false, goal: '', steps: [], stopping: false, stopQueued: false });
  const chatScrollRef = useRef(null);
  const chatNearBottomRef = useRef(true);
  const [workInfo, setWorkInfo] = useState({ active: false, stepCount: 0, stopping: false });

  useEffect(() => {
    bubbleOnRef.current = bubbleOn;
  }, [bubbleOn]);

  const checkDevicePerms = useCallback(() => {
    try {
      setPermFiles(deviceTools.isAvailable() && deviceTools.hasAllFilesAccess());
      setPermSettings(deviceTools.isAvailable() && deviceTools.canWriteSystemSettings());
      setPermScreen(screenTools.isAvailable() && screenTools.isAccessibilityEnabled());
    } catch {
      // Permission probes are best-effort.
    }
  }, []);

  const refreshDiary = useCallback(async () => {
    try {
      const entries = await agentRef.current?.listDiaryEntries({ limit: 50 });
      setDiaryEntries(Array.isArray(entries) ? entries : []);
    } catch {
      setDiaryEntries([]);
    }
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    checkDevicePerms();
    void refreshDiary();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkDevicePerms();
        void refreshDiary();
      }
    });
    return () => subscription.remove();
  }, [ready, checkDevicePerms, refreshDiary]);

  useEffect(() => {
    if (ready && tab === 'settings') void refreshDiary();
  }, [ready, tab, refreshDiary]);

  const onDeleteDiaryEntry = (id) => perform(async () => {
    await agentRef.current.deleteDiaryEntry(id);
    await refreshDiary();
    setNotice('Запись удалена из дневника.');
  });

  const onClearDiary = () => {
    Alert.alert(
      'Очистить весь дневник?',
      'Все запомненные записи будут удалены с телефона. Отменить это будет нельзя.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Очистить',
          style: 'destructive',
          onPress: () => perform(async () => {
            await agentRef.current.clearDiary();
            await refreshDiary();
            setNotice('Дневник очищен.');
          }),
        },
      ],
    );
  };

  const requestOverlayPermission = async () => {
    if (Platform.OS !== 'android') return;
    try {
      await IntentLauncher.startActivityAsync('android.settings.action.MANAGE_OVERLAY_PERMISSION', {
        data: `package:${APP_PACKAGE}`,
      });
    } catch {
      setError('Не удалось открыть настройки разрешений. Откройте «Показ поверх других приложений» для Phone Agent вручную.');
    }
  };

  const onToggleBubble = (value) => {
    if (Platform.OS !== 'android' || !floatingBubble.isAvailable()) return;
    setBubbleOn(value);
    bubbleOnRef.current = value;
    if (!value) {
      floatingBubble.hideBubble();
      setNotice('Плавающий чат выключен.');
      return;
    }
    if (!floatingBubble.isOverlayPermissionGranted()) {
      setNotice('Для плавающего чата разрешите отображение поверх других окон — кнопка «Разрешить» ниже, после разрешения пузырь включится сам.');
      setBubbleGranted(false);
      void requestOverlayPermission();
      return;
    }
    setBubbleGranted(true);
    floatingBubble.showBubble();
    setNotice('Плавающий чат включён — коснитесь пузыря в любом приложении, чтобы открыть ИИ.');
  };

  useEffect(() => {
    if (!ready || Platform.OS !== 'android') return undefined;
    const syncBubble = () => {
      const granted = floatingBubble.isAvailable() && floatingBubble.isOverlayPermissionGranted();
      setBubbleGranted(granted);
      if (granted && bubbleOnRef.current) floatingBubble.showBubble();
    };
    syncBubble();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') syncBubble();
    });
    return () => subscription.remove();
  }, [ready]);

  useEffect(() => {
    const onUrl = ({ url }) => {
      if (typeof url === 'string' && url.startsWith('phoneagent://')) {
        setTab('chat');
        setTimeout(() => chatInputRef.current?.focus?.(), 120);
      }
    };
    const subscription = Linking.addEventListener('url', onUrl);
    Linking.getInitialURL()
      .then((url) => { if (typeof url === 'string' && url.startsWith('phoneagent://')) setTab('chat'); })
      .catch(() => {});
    return () => subscription.remove();
  }, []);

  // When a local reply requests an allowlisted device action, queue it and run
  // it right away: the user's message is the confirmation (per the user's
  // explicit instruction), so there is no extra confirmation card anymore.
  useEffect(() => {
    if (!ready) return;
    for (const task of tasks) {
      if (task.kind !== 'model' || task.state !== 'succeeded') continue;
      if (handledProposalsRef.current.has(task.id)) continue;
      handledProposalsRef.current.add(task.id);
      const parsed = parseDeviceActionFromReply(String(task.result?.text ?? ''));
      if (!parsed.spec) {
        if (workRef.current.active) {
          const stopping = workRef.current.stopping;
          workRef.current = { active: false, goal: '', steps: [], stopping: false, stopQueued: false };
          setWorkInfo({ active: false, stepCount: 0, stopping: false });
          if (stopping) setNotice('Работа остановлена. Отчёт по задаче — выше в чате.');
        }
        continue;
      }
      void (async () => {
        try {
          const actionTask = await agentRef.current.prepareDeviceAction(parsed.spec);
          if (actionTask?.id) {
            actionSourceRef.current.set(actionTask.id, {
              userPrompt: workRef.current.active ? workRef.current.goal : String(task.payload?.prompt ?? ''),
              description: parsed.description || 'действие',
              hops: modelHopsRef.current.get(task.id) ?? 0,
            });
          }
          if (actionTask?.state === 'awaiting-confirmation') {
            await agentRef.current.resolveApproval(actionTask.id, true);
            setNotice(`Выполняю: ${parsed.description}. Подтверждение — ваше сообщение.`);
          } else if (['awaiting-consent', 'pending', 'queued'].includes(actionTask?.state)) {
            setNotice(`Выполняю: ${parsed.description}.`);
          } else {
            setNotice(`ИИ запросил: ${parsed.description} — выполняю сразу, это только чтение.`);
          }
          await refresh();
        } catch (error) {
          setError(safeErrorMessage(error));
        }
      })();
      break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, ready]);

  // Action -> model feedback loop: when a device action finishes, feed its
  // REAL output back to the model so the final answer is based on facts, not
  // on invented device contents (the "phantom games" bug).
  useEffect(() => {
    if (!ready) return;
    for (const task of tasks) {
      if (task.kind !== 'native-action') continue;
      if (!['succeeded', 'failed'].includes(task.state)) continue;
      if (task.actionId === 'share.text') continue;
      const source = actionSourceRef.current.get(task.id);
      if (!source || followUpStartedRef.current.has(task.id)) continue;
      followUpStartedRef.current.add(task.id);
      const output = task.state === 'succeeded'
        ? String(task.result?.output ?? task.result?.detail ?? 'Действие выполнено, дополнительных данных нет.')
        : `Действие не выполнено: ${String(task.lastError?.message ?? 'неизвестная ошибка')}`;
      const work = workRef.current;
      work.steps.push({ description: source.description, output });
      setWorkInfo({ active: work.active, stepCount: work.steps.length, stopping: work.stopping });
      if (work.stopping) {
        if (!work.stopQueued) {
          work.stopQueued = true;
          void (async () => {
            try {
              const queued = await agentRef.current.queueLocalPrompt(
                buildStopReportPrompt({ userPrompt: work.goal, history: work.steps }),
                { deviceActions: false },
              );
              modelHopsRef.current.set(queued.id, WORK_MAX_STEPS + 1);
              await refresh();
              dispatchInBackground();
            } catch (error) {
              setError(safeErrorMessage(error));
            }
          })();
        }
        break;
      }
      const followUp = buildActionFollowUpPrompt({
        userPrompt: source.userPrompt,
        actionDescription: source.description,
        output,
        hops: source.hops + 1,
        maxHops: WORK_MAX_STEPS,
        history: work.steps,
      });
      void (async () => {
        try {
          const queued = await agentRef.current.queueLocalPrompt(followUp, { deviceActions: true });
          modelHopsRef.current.set(queued.id, source.hops + 1);
          await refresh();
          dispatchInBackground();
        } catch (error) {
          setError(safeErrorMessage(error));
        }
      })();
      break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, ready]);

  // Self-source edits survive restarts: overrides persist in app storage.
  useEffect(() => {
    const overridesPath = `${FileSystem.documentDirectory}app-source-overrides.json`;
    appSource.configureAppSourceStore({
      persist: async () => {
        try {
          await FileSystem.writeAsStringAsync(
            overridesPath,
            JSON.stringify(appSource.getAppSourceOverrides()),
            { encoding: FileSystem.EncodingType.UTF8 },
          );
        } catch {
          // Best-effort: session overrides keep working without persistence.
        }
      },
    });
    void (async () => {
      try {
        const info = await FileSystem.getInfoAsync(overridesPath);
        if (!info?.exists) return;
        const saved = JSON.parse(await FileSystem.readAsStringAsync(overridesPath, { encoding: FileSystem.EncodingType.UTF8 }));
        for (const [file, text] of Object.entries(saved ?? {})) {
          if (typeof text === 'string') appSource.applyAppSourceOverride(file, text);
        }
      } catch {
        // A corrupt overrides file must never break boot.
      }
    })();
  }, []);

  const chatItems = [];
  for (const task of tasks) {
    if (task.kind === 'model') {
      chatItems.push({ kind: 'user', key: `${task.id}-q`, text: task.payload?.prompt ?? '' });
      if (task.state === 'succeeded') {
        const parsedReply = parseDeviceActionFromReply(String(task.result?.text ?? ''));
        chatItems.push({
          kind: 'assistant',
          key: `${task.id}-a`,
          text: parsedReply.text || 'Готово.',
          thoughts: parsedReply.thoughts || (typeof task.result?.thoughts === 'string' && task.result.thoughts ? task.result.thoughts : ''),
        });
      } else if (['failed', 'cancelled', 'expired', 'blocked'].includes(task.state)) {
        chatItems.push({ kind: 'error', key: `${task.id}-e`, text: task.lastError?.message ?? STATUS_LABELS[task.state] ?? task.state });
      } else {
        chatItems.push({ kind: 'working', key: `${task.id}-w`, task });
      }
    } else {
      chatItems.push({ kind: 'action', key: task.id, task });
    }
  }

  const pendingApprovals = tasks.filter((task) => task.state === 'awaiting-confirmation' || task.state === 'awaiting-consent');
  const recentTasks = tasks.filter((task) => !['awaiting-confirmation', 'awaiting-consent'].includes(task.state)).reverse().slice(0, 8);

  if (bootError) {
    return (
      <SafeAreaView style={ui.bootPage}>
        <StatusBar barStyle="dark-content" />
        <View style={ui.bootCard}>
          <Text style={ui.eyebrow}>PHONE AGENT</Text>
          <Text style={ui.bootTitle}>Не удалось открыть защищённое хранилище</Text>
          <Text style={ui.bodyText}>{bootError}</Text>
          <Text style={ui.helperText}>Приложение не создаёт новую очередь поверх нечитаемых данных.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!ready) {
    return (
      <SafeAreaView style={ui.bootPage}>
        <StatusBar barStyle="dark-content" />
        <ActivityIndicator color={COLORS.green} size="large" />
        <Text style={ui.loadingText}>Открываем защищённую очередь…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={ui.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.page} />
      <View style={ui.header}>
        <LinearGradient colors={['#4D6BFE', '#7C5CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ui.brandMark}><Text style={ui.brandGlyph}>P</Text></LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={ui.brand}>PHONE AGENT</Text>
          <Text style={ui.brandSub}>Ваш телефон. Ваш контроль.</Text>
        </View>
        <Pill tone={loadedModelId ? 'green' : 'orange'}>{loadedModelId ? 'НА УСТРОЙСТВЕ' : 'НАСТРОЙКА'}</Pill>
      </View>

      <View style={ui.tabBar}>
        <Pressable accessibilityRole="button" onPress={() => setTab('chat')} style={[ui.tabButton, tab === 'chat' && ui.tabButtonActive]}>
          <Text style={[ui.tabButtonText, tab === 'chat' && ui.tabButtonTextActive]}>Чат</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setTab('tasks')} style={[ui.tabButton, tab === 'tasks' && ui.tabButtonActive]}>
          <Text style={[ui.tabButtonText, tab === 'tasks' && ui.tabButtonTextActive]}>Задачи{pendingApprovals.length ? ` · ${pendingApprovals.length}` : ''}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setTab('settings')} style={[ui.tabButton, tab === 'settings' && ui.tabButtonActive]}>
          <Text style={[ui.tabButtonText, tab === 'settings' && ui.tabButtonTextActive]}>Настройки</Text>
        </Pressable>
      </View>

      {notice ? <View style={ui.noticeBox}><Text style={ui.noticeText}>{notice}</Text></View> : null}
      {error ? <View style={ui.errorBox}><Text style={ui.errorText}>{error}</Text></View> : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {tab !== 'chat' ? (
        <ScrollView contentContainerStyle={ui.page} keyboardShouldPersistTaps="handled">

          {tab === 'settings' ? (
          <>
          <LinearGradient colors={['#273059', '#141830']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ui.hero}>
            <View style={ui.heroTop}>
              <View style={ui.heroCopy}>
                <Text style={ui.heroEyebrow}>ПРИВАТНО ПО УМОЛЧАНИЮ</Text>
                <Text style={ui.heroTitle}>Умный помощник. Ваши правила.</Text>
                <Text style={ui.heroBody}>Работайте локально или подключите мощную облачную модель. Каждая отправка — только после просмотра и подтверждения.</Text>
              </View>
              <OrbitArt />
            </View>
            <View style={ui.heroStatusRow}>
              <View style={[ui.statusDot, cloudConnected && ui.statusDotCloud]} />
              <Text style={ui.heroStatusText}>
                {loadedModelId
                  ? `Локальная модель активна · ${cloudConnected ? 'облако по запросу' : 'текст остаётся на телефоне'}`
                  : cloudConnected ? 'Локальная модель не установлена · OpenRouter подключён' : 'Установите модель · подключайте облако по желанию'}
              </Text>
              <Text style={ui.heroStatusIcon}>✦</Text>
            </View>
          </LinearGradient>

          <View style={ui.updateStrip}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={ui.updateStripTitle}>
                {updateStatus.error
                  || (Platform.OS === 'android'
                    ? updateStatus.checking
                      ? 'Проверяем обновления Android…'
                      : updateDownload.phase === 'downloading'
                        ? `Скачиваем обновление ${updateStatus.result?.versionLabel ?? ''}…`
                        : updateDownload.phase === 'verifying'
                          ? 'Проверяем SHA-256 обновления…'
                          : updateDownload.phase === 'ready'
                            ? `Обновление ${updateStatus.result?.versionLabel ?? ''} скачано и проверено`
                            : updateDownload.phase === 'failed'
                              ? updateDownload.error
                              : updateStatus.result?.available
                                ? `Доступна версия ${updateStatus.result.versionLabel} · скачиваем…`
                                : updateStatus.result
                                  ? `Phone Agent ${updateStatus.result.currentVersionLabel} · актуально`
                                  : 'Android preview · автообновление проверяется'
                    : 'iOS · отдельный канал обновлений')}
              </Text>
              {updateDownload.phase === 'downloading' || updateDownload.phase === 'verifying' ? (
                <View style={ui.progressWrap}>
                  <View style={ui.progressTrack}>
                    <View
                      style={[
                        ui.progressFill,
                        {
                          width: `${Math.min(100, Math.round(((updateDownload.bytesWritten ?? 0) / Math.max(updateDownload.bytesExpected ?? 1, 1)) * 100))}%`,
                        },
                      ]}
                    />
                  </View>
                  <Text style={ui.progressText}>
                    {updateDownload.phase === 'verifying'
                      ? `Проверяем SHA-256… ${formatBytes(updateDownload.bytesWritten)}`
                      : `${formatBytes(updateDownload.bytesWritten)} из ${formatBytes(updateDownload.bytesExpected)}`}
                  </Text>
                </View>
              ) : null}
              {updateDownload.phase === 'ready' ? (
                <PrimaryButton
                  title={`Установить обновление ${updateStatus.result?.versionLabel ?? ''}`.trim()}
                  onPress={installUpdate}
                />
              ) : null}
              {updateDownload.phase === 'failed' && updateStatus.result?.available ? (
                <PrimaryButton title="Повторить загрузку" secondary onPress={() => { void downloadUpdate(updateStatus.result); }} disabled={updateStatus.checking} />
              ) : null}
              {Platform.OS === 'android' && updateStatus.result?.available ? (
                <Pressable accessibilityRole="link" onPress={() => { void openUpdateRelease(updateStatus.result); }}>
                  <Text style={ui.linkText}>Открыть релиз на GitHub ↗</Text>
                </Pressable>
              ) : null}
            </View>
            {Platform.OS === 'android' ? (
              <Pressable accessibilityRole="button" onPress={() => { void checkForUpdates({ force: true }); }} disabled={updateStatus.checking} style={ui.updateRefreshButton}>
                {updateStatus.checking ? <ActivityIndicator color={COLORS.green} size="small" /> : <Text style={ui.updateRefreshGlyph}>↻</Text>}
              </Pressable>
            ) : null}
          </View>

          <View style={ui.modelCard}>
            <View style={ui.modelCardTop}>
              <View style={ui.modelIcon}><Text style={ui.modelIconText}>AI</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={ui.cardEyebrow}>ЛОКАЛЬНЫЙ INFERENCE</Text>
                <Text style={ui.modelTitle}>{loadedModelId ?? (configuredModel ? configuredModel.id : 'Модель не подключена')}</Text>
              </View>
              <Pill tone={loadedModelId ? 'green' : 'neutral'}>{loadedModelId ? 'ЗАГРУЖЕНА' : configuredModel ? 'НЕ В ПАМЯТИ' : 'НЕТ МОДЕЛИ'}</Pill>
            </View>
            {configuredModel ? (
                <Text style={ui.modelInfo}>{configuredModel.license} · {formatBytes(configuredModel.modelBytes)} · кэш приложения (ОС может очистить)</Text>
            ) : (
              <Text style={ui.modelInfo}>Скачайте рекомендованную модель ниже или импортируйте свой GGUF с проверенной открытой лицензией.</Text>
            )}
            <View style={ui.modelActions}>
              {!configuredModel ? (
                <>
                  {downloadTools.isAvailable() && downloadTools.hasBundledAsset(BUNDLED_ASSET_NAME) ? (
                    <PrimaryButton
                      title={modelDownload ? 'Установка…' : 'Установить встроенную модель'}
                      onPress={installBundledModel}
                      disabled={busy || !!modelDownload}
                    />
                  ) : null}
                  <PrimaryButton title="Добавить свой GGUF-файл" onPress={() => { setError(''); setModelModalVisible(true); }} />
                </>
              ) : loadedModelId ? (
                <>
                  <PrimaryButton title="Выгрузить из памяти" onPress={onUnloadModel} secondary disabled={busy} />
                  <PrimaryButton title="Удалить модель" onPress={onForgetModel} danger secondary disabled={busy} />
                </>
              ) : (
                <>
                  <PrimaryButton title="Загрузить модель" onPress={onLoadConfiguredModel} busy={busy} />
                  <PrimaryButton title="Удалить модель" onPress={onForgetModel} danger secondary disabled={busy} />
                </>
              )}
            </View>
            {configuredModel && !loadedModelId ? (
              <Text style={ui.helperText}>Перед загрузкой проверьте, что на устройстве достаточно свободной RAM. Совместимость и скорость нужно проверить на реальном телефоне.</Text>
            ) : null}
          </View>

          <View style={ui.curatedCard}>
            <View style={ui.modelCardTop}>
              <View style={ui.modelIcon}><Text style={ui.modelIconText}>Q</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={ui.cardEyebrow}>БОЛЕЕ СИЛЬНАЯ МОДЕЛЬ · СКАЧАТЬ</Text>
                <Text style={ui.modelTitle}>{RECOMMENDED_LOCAL_MODEL.name}</Text>
              </View>
              <Pill tone={configuredModel?.id === RECOMMENDED_LOCAL_MODEL.id ? 'green' : 'neutral'}>
                {configuredModel?.id === RECOMMENDED_LOCAL_MODEL.id ? 'УСТАНОВЛЕНА' : formatBytes(RECOMMENDED_LOCAL_MODEL.fileBytes)}
              </Pill>
            </View>
            <Text style={ui.modelInfo}>
              {RECOMMENDED_LOCAL_MODEL.license} · {formatBytes(RECOMMENDED_LOCAL_MODEL.fileBytes)} · SHA-256 {RECOMMENDED_LOCAL_MODEL.sha256.slice(0, 12)}…
            </Text>
            <Text style={ui.helperText}>
              Замена встроенной модели на заметно более сильную. Скачивается один раз и остаётся в памяти приложения.
              Загрузка идёт в фоне с уведомлением — приложением можно пользоваться дальше или свернуть его; прерванная
              загрузка продолжается с места остановки. Проверяется по SHA-256, работает полностью на устройстве.
              Рекомендуется Wi-Fi и примерно 4 ГБ ОЗУ.
            </Text>
            {modelDownload ? (
              <View style={ui.progressWrap}>
                <View style={ui.progressTrack}>
                  <View
                    style={[
                      ui.progressFill,
                      {
                        width: `${Math.min(100, Math.round(((modelDownload.bytesWritten ?? 0) / Math.max(modelDownload.bytesExpected ?? 1, 1)) * 100))}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={ui.progressText}>
                  {modelDownload.phase === 'verify'
                    ? `Проверяем SHA-256… ${formatBytes(modelDownload.bytesWritten)} из ${formatBytes(modelDownload.bytesExpected)}`
                    : modelDownload.phase === 'load'
                      ? 'Загружаем модель в память…'
                      : modelDownload.phase === 'extract'
                        ? `Распаковываем встроенную модель… ${formatBytes(modelDownload.bytesWritten)} из ${formatBytes(modelDownload.bytesExpected)}`
                        : `Скачиваем… ${formatBytes(modelDownload.bytesWritten)} из ${formatBytes(modelDownload.bytesExpected)}`}
                </Text>
              </View>
            ) : configuredModel?.id === RECOMMENDED_LOCAL_MODEL.id ? (
              <Text style={ui.helperText}>Рекомендованная модель уже установлена и проверена. Загрузите её выше, чтобы начать.</Text>
            ) : (
              <PrimaryButton
                title="Скачать и проверить модель"
                onPress={onDownloadRecommendedModel}
                busy={Boolean(modelDownload)}
                disabled={Boolean(modelDownload)}
              />
            )}
          </View>

          <View style={ui.cloudCard}>
            <View style={ui.modelCardTop}>
              <View style={ui.modelIcon}><Text style={ui.modelIconText}>☁</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={ui.cardEyebrow}>ОБЛАЧНЫЙ РЕЖИМ · ПО ЖЕЛАНИЮ</Text>
                <Text style={ui.modelTitle}>OpenRouter · {OPENROUTER_MODEL_NAME}</Text>
              </View>
              <Pill tone={cloudConnected ? 'green' : 'neutral'}>{cloudConnected ? 'ПОДКЛЮЧЕНО' : 'ВЫКЛЮЧЕНО'}</Pill>
            </View>
            <Text style={ui.modelInfo}>
              {cloudConnected
                ? `Бесплатная модель ${OPENROUTER_MODEL_ID}${cloudQuota ? ` · квота сегодня: ${cloudQuota.remaining} из ${cloudQuota.limit} запросов` : ''}. Каждый запрос отправляется только после вашего подтверждения.`
                : 'Мощная облачная модель для сложных запросов. Текст уйдёт OpenRouter и провайдеру обработки — только после подтверждения каждого запроса.'}
            </Text>
            <View style={ui.modelActions}>
              {cloudConnected ? (
                <>
                  <PrimaryButton title="Отключить OpenRouter" onPress={disconnectOpenRouter} danger secondary disabled={busy} />
                  <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(OPENROUTER_MODEL_PAGE_URL).catch(() => {}); }}>
                    <Text style={ui.linkText}>Страница модели ↗</Text>
                  </Pressable>
                </>
              ) : (
                <PrimaryButton title="Подключить OpenRouter" onPress={() => { setError(''); setCloudSetupVisible(true); }} />
              )}
            </View>
          </View>

          <SectionTitle eyebrow="ДЕЙСТВИЕ УСТРОЙСТВА" title="Поделиться текстом" />
          <View style={ui.shareCard}>
            <Text style={ui.bodyText}>Сначала покажем точный текст и запросим подтверждение. Затем откроется системное меню Android/iOS; приложение не выбирает получателя.</Text>
            <TextInput
              value={shareDraft}
              onChangeText={setShareDraft}
              placeholder="Текст, который вы хотите передать…"
              placeholderTextColor="#A5ABB5"
              multiline
              maxLength={12_000}
              editable={!busy}
              style={ui.shareInput}
              textAlignVertical="top"
            />
            <View style={ui.shareFooter}>
              <Text style={ui.helperText}>{shareDraft.length}/12000 · будет сохранён в зашифрованной очереди</Text>
              <PrimaryButton title="Подготовить" onPress={onPrepareShare} disabled={!shareDraft.trim() || busy} secondary />
            </View>
          </View>

          </>
          ) : null}
          {tab === 'tasks' ? (
          <>
          {pendingApprovals.length > 0 ? (
            <>
              <SectionTitle eyebrow="ВАШЕ РЕШЕНИЕ НУЖНО СЕЙЧАС" title="Подтверждение" right={<Pill tone="orange">{pendingApprovals.length}</Pill>} />
              <View style={ui.taskList}>
                {pendingApprovals.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onApprove={onApprove}
                    onDeny={onDeny}
                    onCancel={onCancel}
                    onShareResult={onShareResult}
                    busy={busy && busyTaskId === task.id}
                  />
                ))}
              </View>
            </>
          ) : null}

          <SectionTitle
            eyebrow="ЗАШИФРОВАННАЯ ОЧЕРЕДЬ"
            title="Задачи"
            right={tasks.some((task) => task.state === 'queued') && (loadedModelId || cloudConnected) ? (
              <Pressable accessibilityRole="button" onPress={dispatchInBackground} disabled={busy}>
                <Text style={ui.linkText}>Запустить ожидание</Text>
              </Pressable>
            ) : null}
          />
          {recentTasks.length ? (
            <View style={ui.taskList}>
              {recentTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onApprove={onApprove}
                  onDeny={onDeny}
                  onCancel={onCancel}
                  onShareResult={onShareResult}
                  busy={busy && busyTaskId === task.id}
                />
              ))}
            </View>
          ) : (
            <View style={ui.emptyCard}>
              <Text style={ui.emptyMark}>✓</Text>
              <Text style={ui.emptyTitle}>Очередь чиста</Text>
              <Text style={ui.bodyText}>Новые задачи появятся здесь. Локальные запросы остаются на устройстве; облачные — только после подтверждения каждого текста. Действия устройства доступны только через точное подтверждение.</Text>
            </View>
          )}

          </>
          ) : null}

          <SectionTitle eyebrow="РАСШИРЕННЫЕ ПРАВА" title="Что ИИ может делать на телефоне" />
          <View style={ui.cloudCard}>
            <Text style={ui.bodyText}>
              Помощник работает в пределах возможностей обычного Android-приложения: он открывает приложения как с
              рабочего стола, завершает их фоновые процессы («закрывает»), возвращает на рабочий стол, удаляет
              приложения через системный диалог, открывает системные экраны, читает и пишет файлы общего хранилища,
              ищет в интернете, запоминает важные факты в зашифрованном дневнике памяти (только на телефоне),
              показывает отчёт об устройстве и код самого приложения, меняет
              яркость/громкость/таймер экрана, распознаёт содержимое экрана (текст интерфейса, включая кириллицу,
              и текст на картинках через OCR скриншота) и нажимает кнопки на экране по их подписям.
              Всё — только через карточки подтверждения в чате (мгновенно выполняются лишь безобидные чтения:
              отчёт и код приложения). Без root телефон не даёт приложениям запускать shell-команды, принудительно
              останавливать активное приложение или читать чужие личные данные — таких действий здесь нет и не будет.
              Нажатия и чтение экрана всегда видны заранее и подтверждаются вами: скрытых нажатий не бывает.
            </Text>
            <View style={ui.bubbleRow}>
              <Text style={[ui.modelInfo, { flex: 1 }]}>
                Файлы устройства (/storage/emulated/0): {permFiles ? 'доступ выдан' : 'не выдан'}
              </Text>
              <PrimaryButton
                title={permFiles ? 'Выдано' : 'Разрешить доступ к файлам'}
                secondary
                disabled={permFiles || busy}
                onPress={() => perform(async () => {
                  if (!deviceTools.requestAllFilesAccess()) throw new Error('Не удалось открыть настройки разрешений.');
                  setNotice('Открыты системные настройки: разрешите «Доступ ко всем файлам» для Phone Agent и вернитесь в приложение.');
                })}
              />
            </View>
            <View style={ui.bubbleRow}>
              <Text style={[ui.modelInfo, { flex: 1 }]}>
                Системные настройки (яркость, громкость, таймер экрана): {permSettings ? 'доступ выдан' : 'не выдан'}
              </Text>
              <PrimaryButton
                title={permSettings ? 'Выдано' : 'Разрешить изменение настроек'}
                secondary
                disabled={permSettings || busy}
                onPress={() => perform(async () => {
                  if (!deviceTools.requestWriteSystemSettings()) throw new Error('Не удалось открыть настройки разрешений.');
                  setNotice('Открыты системные настройки: разрешите изменение системных настроек для Phone Agent и вернитесь в приложение.');
                })}
              />
            </View>
            <View style={ui.bubbleRow}>
              <Text style={[ui.modelInfo, { flex: 1 }]}>
                Распознавание экрана (текст интерфейса и нажатия по подписям): {permScreen ? 'услуга включена' : 'услуга выключена'}
              </Text>
              <PrimaryButton
                title={permScreen ? 'Включено' : 'Включить распознавание экрана'}
                secondary
                disabled={permScreen || busy}
                onPress={() => perform(async () => {
                  try {
                    await IntentLauncher.startActivityAsync('android.settings.ACCESSIBILITY_SETTINGS');
                  } catch {
                    throw new Error('Не удалось открыть настройки специальных возможностей.');
                  }
                  setNotice('Включите услугу «Phone Agent · распознавание экрана» в разделе «Специальные возможности» и вернитесь в приложение. Текст экрана читается только на устройстве.');
                })}
              />
            </View>
            {deviceTools.isAvailable() ? null : (
              <Text style={ui.helperText}>Расширенные инструменты доступны в Android-версии.</Text>
            )}
          </View>

          <SectionTitle eyebrow="ДНЕВНИК ПАМЯТИ" title="Что бот запоминает" />
          <View style={ui.cloudCard}>
            <Text style={ui.bodyText}>
              Бот сохраняет важные факты из переписки в личный дневник: он зашифрован и хранится только на этом
              телефоне, показывается здесь целиком и никогда не отправляется в облако — облачный режим не получает
              доступа к дневнику. Скажите в чате «запомни…» — запись появится здесь после вашего подтверждения.
              Каждую запись можно удалить.
            </Text>
            {diaryEntries.length === 0 ? (
              <Text style={ui.helperText}>Пока пусто: боту пока нечего запоминать.</Text>
            ) : (
              diaryEntries.map((entry) => (
                <View key={entry.id} style={ui.bubbleRow}>
                  <Text style={[ui.modelInfo, { flex: 1 }]}>{entry.createdAt.slice(0, 10)} · {entry.text}</Text>
                  <PrimaryButton
                    title="Удалить"
                    secondary
                    disabled={busy}
                    onPress={() => onDeleteDiaryEntry(entry.id)}
                  />
                </View>
              ))
            )}
            {diaryEntries.length > 0 ? (
              <PrimaryButton title="Очистить весь дневник" danger disabled={busy} onPress={onClearDiary} />
            ) : null}
            {diaryEntries.length >= 50 ? (
              <Text style={ui.helperText}>Показаны 50 последних записей.</Text>
            ) : null}
          </View>

          <SectionTitle eyebrow="ПЛАВАЮЩЕЕ ОКНО" title="Чат всегда под рукой" />
          <View style={ui.cloudCard}>
            <Text style={ui.bodyText}>Пузырь-кнопка висит поверх любых приложений: коснитесь — откроется чат с ИИ, а перетаскивание уберёт его с дороги. Пузырь только открывает чат — он ничего не нажимает в ваших приложениях и не читает экраны.</Text>
            {Platform.OS !== 'android' ? (
              <Text style={ui.helperText}>Плавающее окно доступно в Android-версии.</Text>
            ) : (
              <>
                <View style={ui.bubbleRow}>
                  <Text style={[ui.modelInfo, { flex: 1 }]}>
                    {!floatingBubble.isAvailable()
                      ? 'Пузырь недоступен в этой сборке.'
                      : bubbleOn && bubbleGranted
                        ? 'Пузырь активен — чат доступен поверх экранов.'
                        : bubbleOn
                          ? 'Нужно разрешение на отображение поверх окон — после него пузырь включится сам.'
                          : 'Пузырь выключен.'}
                  </Text>
                  <Switch
                    value={bubbleOn}
                    onValueChange={onToggleBubble}
                    trackColor={{ true: COLORS.green, false: '#CCD6CF' }}
                    thumbColor={COLORS.white}
                    disabled={!floatingBubble.isAvailable()}
                  />
                </View>
                {!bubbleGranted && floatingBubble.isAvailable() ? (
                  <PrimaryButton title="Разрешить отображение поверх окон" secondary onPress={() => perform(requestOverlayPermission)} disabled={busy} />
                ) : null}
              </>
            )}
          </View>

          <View style={ui.footer}>
            <Text style={ui.footerTitle}>Безопасные границы</Text>
            <Text style={ui.footerText}>Модель формирует только текстовый ответ. Действия устройства проходят через отдельный allowlist и требуют подтверждения. Облачный маршрут не выбирается автоматически и никогда не используется для действий устройства; приложение не управляет сторонними экранами.</Text>
            <Text style={ui.footerVersion}>PHONE AGENT · MOBILE PREVIEW 0.1.0</Text>
          </View>
        </ScrollView>
        ) : null}

        {tab === 'chat' ? (
          <View style={ui.chatWrap}>
            <ScrollView
              ref={chatScrollRef}
              contentContainerStyle={ui.chatFeedContent}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={200}
              onScroll={(event) => {
                const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                chatNearBottomRef.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 140;
              }}
              onContentSizeChange={() => {
                // Open the chat at the newest messages and follow new ones,
                // unless the user scrolled up to read the history.
                if (chatNearBottomRef.current) {
                  chatScrollRef.current?.scrollToEnd({ animated: false });
                }
              }}
            >
              {chatItems.length === 0 ? (
                <View style={ui.chatWelcome}>
                  <LinearGradient colors={['#4D6BFE', '#7C5CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ui.chatWelcomeMark}><Text style={ui.chatWelcomeGlyph}>🐋</Text></LinearGradient>
                  <Text style={ui.chatWelcomeTitle}>Привет! Я Phone Agent</Text>
                  <Text style={ui.chatWelcomeSub}>Чем я могу помочь?</Text>
                  <Text style={ui.chatWelcomeBody}>
                    Задавайте вопросы, просите написать или объяснить текст, а также попросите выполнить действие на телефоне —
                    открыть настройки, ссылку, карту, поставить будильник. Любое действие сначала показывается вам точным
                    описанием и выполняется только после вашего подтверждения.
                  </Text>
                  <View style={ui.chatChips}>
                    {CHAT_SUGGESTIONS.map((suggestion) => (
                      <Pressable key={suggestion} style={ui.chip} onPress={() => setPrompt(suggestion)}>
                        <Text style={ui.chipText}>{suggestion}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                chatItems.map((item) => {
                  if (item.kind === 'user') {
                    return (
                      <View key={item.key} style={ui.chatRowUser}>
                        <LinearGradient colors={['#4D6BFE', '#6E86FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ui.chatBubbleUser}>
                          <LinkifiedText style={ui.chatBubbleTextUser}>{item.text}</LinkifiedText>
                        </LinearGradient>
                      </View>
                    );
                  }
                  if (item.kind === 'assistant') {
                    return (
                      <View key={item.key} style={ui.chatRow}>
                        <View style={{ flexShrink: 1, maxWidth: '88%' }}>
                          {item.thoughts ? <ThoughtsBlock text={item.thoughts} /> : null}
                          <View style={ui.chatBubble}>
                            <LinkifiedText style={ui.chatBubbleText}>{item.text}</LinkifiedText>
                          </View>
                        </View>
                      </View>
                    );
                  }
                  if (item.kind === 'working') {
                    const streamingNow = item.task.state === 'running'
                      && item.task.routePreference !== 'cloud'
                      && localStream?.taskId === item.task.id;
                    const liveText = streamingNow && localStream.answer ? localStream.answer : '';
                    // Live thinking text is not rendered while it streams: huge
                    // reasoning traces make phones lag. A compact counter is
                    // shown instead; the full thoughts land in the collapsed
                    // «Мысли» block when the answer is ready.
                    const thinkingLive = streamingNow && !liveText && localStream.thought
                      ? localStream.thought.length
                      : 0;
                    return (
                      <View key={item.key} style={ui.chatRow}>
                        <View style={{ flexShrink: 1, maxWidth: '88%' }}>
                          {thinkingLive ? (
                            <View style={ui.thoughtsWrap}>
                              <Text style={ui.thoughtsToggleText}>{`💭 Мыслю… ${thinkingLive} символов (скрыто, чтобы не тормозить)`}</Text>
                            </View>
                          ) : null}
                          <View style={liveText ? ui.chatBubble : ui.chatBubbleMuted}>
                            <Text selectable={!!liveText} style={liveText ? ui.chatBubbleText : ui.chatWorking}>
                              {liveText
                                ? `${liveText}▌`
                                : item.task.state === 'running'
                                  ? 'ИИ думает…'
                                  : item.task.state === 'queued'
                                    ? item.task.routePreference === 'cloud' ? 'Ждёт подключённого OpenRouter…' : 'Ждёт локальную модель…'
                                    : STATUS_LABELS[item.task.state] ?? item.task.state}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  }
                  if (item.kind === 'error') {
                    return (
                      <View key={item.key} style={ui.chatRow}>
                        <View style={ui.chatBubbleError}>
                          <Text style={ui.chatErrorText}>{item.text}</Text>
                        </View>
                      </View>
                    );
                  }
                  return (
                    <View key={item.key} style={ui.chatActionRow}>
                      <TaskCard
                        task={item.task}
                        onApprove={onApprove}
                        onDeny={onDeny}
                        onCancel={onCancel}
                        onShareResult={onShareResult}
                        busy={busy && busyTaskId === item.task.id}
                      />
                    </View>
                  );
                })
              )}
            </ScrollView>

            <View style={ui.composerDock}>
              {workInfo.active ? (
                <View style={ui.workBar}>
                  <ActivityIndicator size="small" color={COLORS.greenDark} />
                  <Text style={ui.workBarText}>
                    {workInfo.stopping
                      ? 'Останавливаю и готовлю отчёт…'
                      : `ИИ выполняет задачу · шаг ${workInfo.stepCount + 1}`}
                  </Text>
                  {!workInfo.stopping ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Завершить работу"
                      onPress={onFinishWork}
                      style={({ pressed }) => [ui.workStopButton, pressed && ui.buttonPressed]}
                    >
                      <Text style={ui.workStopButtonText}>Завершить</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              <View style={ui.routeSelector}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPromptMode('local')}
                  style={[ui.routeOption, promptMode === 'local' && ui.routeOptionActive]}
                >
                  <Text style={[ui.routeOptionText, promptMode === 'local' && ui.routeOptionTextActive]}>На устройстве</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPromptMode('cloud')}
                  style={[ui.routeOption, promptMode === 'cloud' && ui.routeOptionActive]}
                >
                  <Text style={[ui.routeOptionText, promptMode === 'cloud' && ui.routeOptionTextActive]}>Облако · OpenRouter</Text>
                </Pressable>
              </View>
              {promptMode === 'cloud' && !cloudConnected ? (
                <View style={ui.cloudHint}>
                  <Text style={ui.helperText}>Сначала подключите OpenRouter — ключ хранится только в защищённом хранилище устройства.</Text>
                  <PrimaryButton title="Подключить OpenRouter" onPress={() => setCloudSetupVisible(true)} secondary />
                </View>
              ) : null}
              {attachments.length ? (
                <View style={ui.chipRow}>
                  {attachments.map((item, index) => (
                    <Pressable
                      key={`${item.uri}-${index}`}
                      accessibilityRole="button"
                      onPress={() => setAttachments((prev) => prev.filter((_, i) => i !== index))}
                      style={ui.attachmentChip}
                    >
                      <Text style={ui.attachmentChipText} numberOfLines={1}>🖼 {item.name} ✕</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <View style={ui.composerRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Прикрепить изображение"
                  onPress={onAttachImage}
                  disabled={busy}
                  style={({ pressed }) => [ui.attachButton, pressed && ui.buttonPressed]}
                >
                  <Text style={ui.attachGlyph}>＋</Text>
                </Pressable>
                <TextInput
                  ref={chatInputRef}
                  value={prompt}
                  onChangeText={setPrompt}
                  placeholder={promptMode === 'cloud'
                    ? 'Что спросить у облачной модели?'
                    : loadedModelId ? 'Напишите сообщение ИИ…' : 'Сначала добавьте и загрузите локальную модель'}
                  placeholderTextColor="#A5ABB5"
                  multiline
                  editable={((promptMode === 'cloud' && cloudConnected) || (promptMode === 'local' && Boolean(loadedModelId))) && !busy}
                  maxLength={8_000}
                  style={[ui.chatInput, !((promptMode === 'cloud' && cloudConnected) || (promptMode === 'local' && Boolean(loadedModelId))) && ui.inputDisabled]}
                  textAlignVertical="top"
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={onAsk}
                  disabled={busy || !prompt.trim() || (promptMode === 'cloud' ? !cloudConnected : !loadedModelId)}
                  style={({ pressed }) => [
                    ui.sendButton,
                    pressed && ui.buttonPressed,
                  ]}
                >
                  <LinearGradient
                    colors={busy || !prompt.trim() || (promptMode === 'cloud' ? !cloudConnected : !loadedModelId)
                      ? ['#C9CEDE', '#C9CEDE']
                      : ['#4D6BFE', '#7C5CFF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={ui.sendGlyphFill}
                  >
                    {busy ? <ActivityIndicator size="small" color={COLORS.white} /> : <Text style={ui.sendGlyph}>↑</Text>}
                  </LinearGradient>
                </Pressable>
              </View>
              <Text style={ui.helperText}>
                {prompt.length}/8000 · {promptMode === 'cloud' ? 'cloud · подтверждение перед отправкой' : 'local-only · без интернета'} · действия ИИ — только после вашего подтверждения
              </Text>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <ModelSetupModal
        visible={modelModalVisible}
        onClose={() => setModelModalVisible(false)}
        onInstall={() => perform(pickAndInstallModel)}
        selectedFile={selectedModelFile}
        setSelectedFile={setSelectedModelFile}
        modelId={modelId}
        setModelId={setModelId}
        license={license}
        setLicense={setLicense}
        sourceUrl={sourceUrl}
        setSourceUrl={setSourceUrl}
        licenseVerified={licenseVerified}
        setLicenseVerified={setLicenseVerified}
        busy={busy}
        setError={setError}
      />

      <CloudSetupModal
        visible={cloudSetupVisible}
        onClose={() => setCloudSetupVisible(false)}
        onConnect={connectOpenRouter}
        busy={busy}
      />

    </SafeAreaView>
  );
}

const CARD_SHADOW = {
  shadowColor: '#1F2329',
  shadowOpacity: 0.07,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 7 },
  elevation: 3,
};

const ui = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.page },
  page: { paddingHorizontal: 20, paddingBottom: 44, gap: 18, maxWidth: 760, width: '100%', alignSelf: 'center' },
  bootPage: { flex: 1, backgroundColor: COLORS.page, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  bootCard: { width: '100%', backgroundColor: COLORS.surface, padding: 26, borderRadius: 24, gap: 12, ...CARD_SHADOW },
  bootTitle: { color: COLORS.ink, fontSize: 24, lineHeight: 30, fontWeight: '800' },
  loadingText: { color: COLORS.muted, fontSize: 14, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  brandMark: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  brandGlyph: { color: COLORS.white, fontSize: 21, fontWeight: '900' },
  brand: { color: COLORS.ink, letterSpacing: 1.1, fontSize: 14, fontWeight: '900' },
  brandSub: { color: COLORS.muted, fontSize: 11.5, marginTop: 2 },
  pill: { borderRadius: 999, paddingVertical: 7, paddingHorizontal: 10, alignSelf: 'flex-start' },
  pillGreen: { backgroundColor: COLORS.mint },
  pillOrange: { backgroundColor: COLORS.orangeBg },
  pillNeutral: { backgroundColor: '#F2F3F5' },
  pillText: { color: COLORS.ink, fontSize: 9, letterSpacing: 0.45, fontWeight: '900' },
  hero: { padding: 24, borderRadius: 26, gap: 12, ...CARD_SHADOW, shadowOpacity: 0.18 },
  heroEyebrow: { color: '#8FA6FF', fontSize: 10, letterSpacing: 1.4, fontWeight: '900' },
  heroTitle: { color: COLORS.white, fontSize: 30, lineHeight: 35, letterSpacing: -0.8, fontWeight: '800' },
  heroBody: { color: '#D6DBEA', fontSize: 14, lineHeight: 21 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroCopy: { flex: 1, gap: 8 },
  orbitArt: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  orbitRingOuter: { position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 1.5, borderColor: '#2C3560' },
  orbitRingInner: { position: 'absolute', width: 66, height: 66, borderRadius: 33, borderWidth: 1.5, borderColor: '#3D4A85' },
  orbitCore: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.lime, alignItems: 'center', justifyContent: 'center' },
  orbitGlyph: { color: COLORS.charcoal, fontSize: 18, fontWeight: '900' },
  orbitDotOne: { position: 'absolute', top: 8, right: 14, width: 9, height: 9, borderRadius: 5, backgroundColor: '#8FA6FF' },
  orbitDotTwo: { position: 'absolute', bottom: 12, left: 10, width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.lime },
  heroStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: '#2A3158', paddingTop: 12, marginTop: 2 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#7C9BFF' },
  statusDotCloud: { backgroundColor: COLORS.lime },
  heroStatusText: { flex: 1, color: '#D6DBEA', fontSize: 11, lineHeight: 16 },
  heroStatusIcon: { color: '#8FA6FF', fontSize: 13 },
  updateStrip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surface, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: COLORS.line, ...CARD_SHADOW },
  updateStripTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '700', lineHeight: 17 },
  updateRefreshButton: { width: 38, height: 38, borderRadius: 13, backgroundColor: COLORS.mint, alignItems: 'center', justifyContent: 'center' },
  updateRefreshGlyph: { color: COLORS.greenDark, fontSize: 18, fontWeight: '800' },
  modelCard: { backgroundColor: COLORS.surface, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: COLORS.line, gap: 14, ...CARD_SHADOW },
  modelCardTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  modelIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: COLORS.mint, alignItems: 'center', justifyContent: 'center' },
  modelIconText: { color: COLORS.greenDark, fontSize: 13, fontWeight: '900', letterSpacing: -0.4 },
  cardEyebrow: { color: COLORS.muted, fontSize: 9, letterSpacing: 1.1, fontWeight: '900' },
  modelTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800', marginTop: 3 },
  modelInfo: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  modelActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  curatedCard: { backgroundColor: COLORS.surface, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: '#D4DCFF', gap: 12, ...CARD_SHADOW },
  cloudCard: { backgroundColor: COLORS.surface, borderRadius: 22, padding: 20, borderWidth: 1, borderColor: COLORS.line, gap: 12, ...CARD_SHADOW },
  progressWrap: { gap: 8 },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: '#EDEFF3', overflow: 'hidden' },
  progressFill: { height: 10, borderRadius: 5, backgroundColor: COLORS.green },
  progressText: { color: COLORS.greenDark, fontSize: 11, fontWeight: '700', lineHeight: 16 },
  routeSelector: { flexDirection: 'row', gap: 4, backgroundColor: '#F2F3F5', borderRadius: 12, padding: 3, marginBottom: 10 },
  routeOption: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  routeOptionActive: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.line },
  routeOptionText: { color: COLORS.muted, fontSize: 12, fontWeight: '800' },
  routeOptionTextActive: { color: COLORS.greenDark },
  cloudHint: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: COLORS.orangeBg, marginBottom: 12 },
  providerModelCard: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: COLORS.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: COLORS.line },
  externalLink: { paddingVertical: 4 },
  privacyNotice: { gap: 6, padding: 14, borderRadius: 14, backgroundColor: COLORS.orangeBg, borderWidth: 1, borderColor: '#F0D9BE' },
  privacyNoticeTitle: { color: COLORS.orange, fontSize: 12, fontWeight: '900' },
  privacyNoticeText: { color: '#7A5A3A', fontSize: 12, lineHeight: 18 },
  cloudPayloadBox: { padding: 14, borderRadius: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.line, gap: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  eyebrow: { color: COLORS.green, fontSize: 9, letterSpacing: 1.2, fontWeight: '900', marginBottom: 5 },
  sectionTitle: { color: COLORS.ink, fontSize: 22, letterSpacing: -0.4, fontWeight: '800' },
  composerCard: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.line, padding: 17, ...CARD_SHADOW },
  composerInput: { minHeight: 84, maxHeight: 160, color: COLORS.ink, fontSize: 15, lineHeight: 22, padding: 0 },
  inputDisabled: { color: '#A5ABB5' },
  composerFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, borderTopWidth: 1, borderTopColor: '#ECEEF2', paddingTop: 11 },
  sendButton: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden', ...CARD_SHADOW, shadowOpacity: 0.14 },
  sendGlyphFill: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center' },
  sendGlyph: { color: COLORS.white, fontSize: 24, lineHeight: 27, fontWeight: '700' },
  shareCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: COLORS.line, gap: 12, ...CARD_SHADOW },
  bodyText: { color: COLORS.muted, fontSize: 13, lineHeight: 20 },
  shareInput: { minHeight: 76, maxHeight: 140, backgroundColor: '#F5F6F8', borderRadius: 13, borderWidth: 1, borderColor: COLORS.line, padding: 12, color: COLORS.ink, fontSize: 14, lineHeight: 20 },
  shareFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  helperText: { color: COLORS.muted, fontSize: 11, lineHeight: 16, flex: 1 },
  button: { minHeight: 46, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonPrimary: { backgroundColor: COLORS.green },
  buttonSecondary: { backgroundColor: COLORS.mint, borderWidth: 1, borderColor: '#D4DCFF' },
  buttonDanger: { backgroundColor: COLORS.redBg, borderColor: '#F2D1D1' },
  buttonDisabled: { opacity: 0.5 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  buttonText: { color: COLORS.white, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  buttonTextSecondary: { color: COLORS.greenDark },
  buttonTextDanger: { color: COLORS.red },
  taskList: { gap: 10 },
  taskCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.line, borderRadius: 20, padding: 17, gap: 10, ...CARD_SHADOW },
  taskCardApproval: { borderColor: '#E9BC8E', backgroundColor: '#FFFCF8' },
  taskCardBlocked: { borderColor: '#E8C2C2' },
  taskTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  taskTitle: { flex: 1, color: COLORS.ink, fontWeight: '800', fontSize: 14 },
  taskMeta: { color: COLORS.muted, fontSize: 10 },
  taskBody: { color: COLORS.ink, fontSize: 13, lineHeight: 19 },
  previewBox: { padding: 12, borderRadius: 12, backgroundColor: '#F6F7F9', borderWidth: 1, borderColor: '#E5E6EB', gap: 6 },
  previewLabel: { color: COLORS.orange, fontSize: 9, letterSpacing: 0.8, fontWeight: '900' },
  previewText: { color: COLORS.ink, fontSize: 13, lineHeight: 19 },
  resultBox: { padding: 12, borderRadius: 12, backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#D4DCFF', gap: 6 },
  resultLabel: { color: COLORS.green, fontSize: 9, letterSpacing: 0.8, fontWeight: '900' },
  resultText: { color: COLORS.ink, fontSize: 13, lineHeight: 20 },
  blockedNote: { color: COLORS.red, fontSize: 12, lineHeight: 18 },
  taskActions: { gap: 8, alignItems: 'stretch' },
  emptyCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: COLORS.line, alignItems: 'center', gap: 8, ...CARD_SHADOW },
  emptyMark: { color: COLORS.green, fontSize: 24, fontWeight: '900' },
  emptyTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800' },
  linkText: { color: COLORS.green, fontSize: 12, fontWeight: '800' },
  noticeBox: { backgroundColor: COLORS.mint, borderRadius: 13, padding: 12 },
  noticeText: { color: COLORS.greenDark, fontSize: 12, lineHeight: 18, fontWeight: '600' },
  errorBox: { backgroundColor: COLORS.redBg, borderRadius: 13, padding: 12 },
  errorText: { color: COLORS.red, fontSize: 12, lineHeight: 18, fontWeight: '600' },
  footer: { borderTopWidth: 1, borderTopColor: COLORS.line, paddingTop: 17, gap: 6 },
  footerTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '900' },
  footerText: { color: COLORS.muted, fontSize: 11, lineHeight: 17 },
  footerVersion: { color: '#A0A6B0', fontSize: 9, letterSpacing: 1, fontWeight: '800', marginTop: 7 },
  modalSafeArea: { flex: 1, backgroundColor: COLORS.page },
  modalContent: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 38, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle: { color: COLORS.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  closeButton: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#F2F3F5' },
  closeButtonText: { color: COLORS.ink, fontWeight: '700', fontSize: 12 },
  formGroup: { gap: 8 },
  inputLabel: { color: COLORS.ink, fontSize: 12, fontWeight: '800' },
  textField: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.surface, paddingHorizontal: 12, color: COLORS.ink, fontSize: 14 },
  fileInfo: { color: COLORS.greenDark, fontSize: 12, fontWeight: '700' },
  licenseChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  licenseChip: { paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: COLORS.line, borderRadius: 999, backgroundColor: COLORS.surface },
  licenseChipActive: { borderColor: COLORS.green, backgroundColor: COLORS.mint },
  licenseChipText: { color: COLORS.muted, fontSize: 10, fontWeight: '700' },
  licenseChipTextActive: { color: COLORS.greenDark },
  verificationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.line },
  verificationText: { flex: 1, color: COLORS.ink, fontSize: 12, lineHeight: 18, fontWeight: '600' },
  modalFootnote: { color: COLORS.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  tabBar: { flexDirection: 'row', gap: 6, backgroundColor: '#ECEEF5', borderRadius: 16, padding: 4, marginTop: 12 },
  tabButton: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  tabButtonActive: { backgroundColor: COLORS.surface, shadowColor: '#1F2329', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  tabButtonText: { color: COLORS.muted, fontSize: 12.5, fontWeight: '700' },
  tabButtonTextActive: { color: COLORS.green, fontWeight: '800' },
  chatWrap: { flex: 1, backgroundColor: COLORS.surface },
  chatFeedContent: { paddingVertical: 16, paddingHorizontal: 16, gap: 16 },
  chatWelcome: { alignItems: 'center', paddingVertical: 38, paddingHorizontal: 10, gap: 13, marginTop: 6 },
  chatWelcomeMark: { width: 72, height: 72, borderRadius: 26, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW, shadowOpacity: 0.16 },
  chatWelcomeGlyph: { fontSize: 32, lineHeight: 40 },
  chatWelcomeTitle: { color: COLORS.ink, fontSize: 25, fontWeight: '800', textAlign: 'center', letterSpacing: -0.4 },
  chatWelcomeSub: { color: COLORS.muted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  chatWelcomeBody: { color: '#A0A6B0', fontSize: 12, lineHeight: 18, textAlign: 'center', maxWidth: 340 },
  chatChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'center' },
  chip: { backgroundColor: '#F3F4F8', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderColor: '#ECEEF4' },
  chipText: { color: '#3D4450', fontSize: 13, fontWeight: '600' },
  chatRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  chatRowUser: { flexDirection: 'row', justifyContent: 'flex-end' },
  chatBubble: { backgroundColor: 'transparent', paddingVertical: 3, paddingHorizontal: 2, maxWidth: '100%' },
  chatBubbleUser: { borderRadius: 18, borderTopRightRadius: 6, paddingVertical: 11, paddingHorizontal: 15, maxWidth: '86%' },
  chatBubbleMuted: { backgroundColor: '#F3F4F8', borderRadius: 13, paddingVertical: 9, paddingHorizontal: 13, maxWidth: '86%' },
  chatBubbleError: { backgroundColor: COLORS.redBg, borderRadius: 13, paddingVertical: 9, paddingHorizontal: 13, maxWidth: '86%' },
  chatBubbleText: { color: COLORS.ink, fontSize: 15, lineHeight: 24 },
  chatLink: { color: '#4D6BFE', textDecorationLine: 'underline' },
  thoughtsWrap: { alignSelf: 'flex-start', maxWidth: '100%', marginBottom: 6, borderRadius: 12, backgroundColor: 'rgba(77, 107, 254, 0.07)', borderWidth: 1, borderColor: 'rgba(77, 107, 254, 0.18)', paddingHorizontal: 10, paddingVertical: 6 },
  thoughtsToggle: { alignSelf: 'flex-start' },
  thoughtsToggleText: { color: '#5B6478', fontSize: 12, fontWeight: '600' },
  thoughtsText: { color: '#5B6478', fontSize: 12.5, lineHeight: 19, marginTop: 6 },
  chatBubbleTextUser: { color: COLORS.white, fontSize: 15, lineHeight: 22 },
  chatWorking: { color: COLORS.muted, fontSize: 13, fontStyle: 'italic' },
  chatErrorText: { color: COLORS.red, fontSize: 13, lineHeight: 19 },
  chatActionRow: { width: '100%' },
  composerDock: { backgroundColor: COLORS.surface, borderRadius: 0, borderWidth: 0, borderTopWidth: 1, borderTopColor: '#ECEEF2', padding: 14, paddingBottom: 12, gap: 9 },
  workBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.mint,
    borderColor: COLORS.line,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  workBarText: {
    flex: 1,
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  workStopButton: {
    backgroundColor: COLORS.white,
    borderColor: '#E4574F',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  workStopButtonText: {
    color: '#C43A33',
    fontSize: 13,
    fontWeight: '700',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  attachmentChip: {
    backgroundColor: COLORS.mint,
    borderColor: COLORS.line,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: 220,
  },
  attachmentChipText: {
    color: COLORS.greenDark,
    fontSize: 12,
    fontWeight: '600',
  },
  attachButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-end',
  },
  attachGlyph: {
    fontSize: 22,
    lineHeight: 24,
    color: COLORS.greenDark,
    fontWeight: '500',
  },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 9 },
  chatInput: { flex: 1, minHeight: 48, maxHeight: 140, backgroundColor: '#F3F4F8', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, color: COLORS.ink, fontSize: 15 },
  bubbleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
