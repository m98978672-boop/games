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
import { MobileAgent } from './src/agent/mobile-agent.mjs';
import { LlamaRnRuntime } from './src/models/llama-rn-runtime.mjs';
import { APPROVED_OPEN_MODEL_LICENSES } from './src/models/local-model-worker.mjs';
import { inspectPickedModel, copyPickedModelToAppCache } from './src/models/model-file-picker.mjs';
import { createSqlCipherKeyValueStorage } from './src/storage/sqlcipher-kv.mjs';
import { checkForPhoneAgentUpdate } from './src/updates/github-updates.mjs';

const UPDATE_CHECK_COOLDOWN_MS = 6 * 60 * 60 * 1_000;

const COLORS = {
  ink: '#13211F',
  muted: '#687774',
  page: '#F4F6F4',
  surface: '#FFFFFF',
  line: '#DDE5E0',
  green: '#176B55',
  greenDark: '#104E3F',
  mint: '#E3F4EC',
  orange: '#9B4B19',
  orangeBg: '#FFF1E4',
  red: '#9D3434',
  redBg: '#FCEAEA',
  charcoal: '#13211F',
  white: '#FFFFFF',
};

const STATUS_LABELS = {
  pending: 'Готово к запуску',
  queued: 'В локальной очереди',
  'awaiting-consent': 'Ждёт согласия на облако',
  'awaiting-confirmation': 'Ждёт вашего подтверждения',
  running: 'Выполняется',
  succeeded: 'Готово',
  failed: 'Не выполнено',
  cancelled: 'Отменено',
  expired: 'Истёк срок задачи',
  blocked: 'Нужна проверка перед повтором',
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Размер не определён';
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

function TaskCard({ task, onApprove, onDeny, onCancel, busy }) {
  const waitingApproval = task.state === 'awaiting-confirmation';
  const waitingConsent = task.state === 'awaiting-consent';
  const blocked = task.state === 'blocked';
  const taskTitle = task.kind === 'native-action' ? 'Передача через системное меню' : 'Локальный запрос';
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
      {task.kind === 'model' && task.payload?.prompt ? (
        <Text style={ui.taskBody} numberOfLines={3}>{task.payload.prompt}</Text>
      ) : null}
      {waitingConsent ? <Text style={ui.blockedNote}>Облачный маршрут в этой сборке выключен. Задача не будет отправлена; согласие здесь недоступно.</Text> : null}
      {task.kind === 'native-action' && task.state === 'succeeded' ? (
        <Text style={ui.helperText}>
          {task.result?.status === 'native-share-sheet-dismissed'
            ? 'Системное меню закрыто без выбора получателя.'
            : 'Системное меню закрыто; получателя выбирали вы, а не Phone Agent.'}
        </Text>
      ) : null}
      {typeof task.result?.text === 'string' ? (
        <View style={ui.resultBox}>
          <Text style={ui.resultLabel}>ОТВЕТ НА УСТРОЙСТВЕ</Text>
          <Text selectable style={ui.resultText}>{task.result.text}</Text>
        </View>
      ) : null}
      {blocked ? <Text style={ui.blockedNote}>{task.lastError?.message ?? 'Не запускайте задачу повторно, пока не проверите результат предыдущего действия.'}</Text> : null}
      {waitingApproval ? (
        <View style={ui.taskActions}>
          <PrimaryButton title="Подтвердить и открыть меню" onPress={() => onApprove(task.id)} busy={busy} />
          <PrimaryButton title="Не делиться" onPress={() => onDeny(task.id)} secondary disabled={busy} />
        </View>
      ) : waitingConsent ? (
        <View style={ui.taskActions}>
          <PrimaryButton title="Отменить (облако выключено)" onPress={() => onDeny(task.id)} danger secondary disabled={busy} />
        </View>
      ) : ['pending', 'queued'].includes(task.state) || (task.state === 'running' && task.kind === 'model') ? (
        <View style={ui.taskActions}>
          <PrimaryButton title="Отменить задачу" onPress={() => onCancel(task.id)} secondary disabled={busy} />
        </View>
      ) : task.state === 'running' && task.kind === 'native-action' ? (
        <Text style={ui.helperText}>Чтобы отменить передачу, закройте системное меню без выбора получателя.</Text>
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
            Модель выбирается из файла на телефоне; приложение ничего не скачивает. Поддерживаются GGUF-файлы строго меньше 40 десятичных GB. Файл копируется в кэш и может быть очищен ОС; реальная загрузка зависит от памяти и чипа телефона.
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
              placeholderTextColor="#87938F"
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
              placeholderTextColor="#87938F"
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
          <Text style={ui.modalFootnote}>Файл модели останется на устройстве. До подключения отдельного GPU-worker никакой запрос не отправляется в облако.</Text>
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
  const updateCheckInProgressRef = useRef(false);
  const lastUpdateCheckAtRef = useRef(0);
  const lastPromptedUpdateTagRef = useRef(null);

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
      if (result.available && lastPromptedUpdateTagRef.current !== result.latestTag) {
        lastPromptedUpdateTagRef.current = result.latestTag;
        Alert.alert(
          'Доступно обновление Phone Agent',
          `Найдена версия ${result.versionLabel}. Открыть страницу GitHub, чтобы скачать APK? После загрузки Android попросит подтвердить установку.`,
          [
            { text: 'Позже', style: 'cancel' },
            { text: 'Открыть релиз', onPress: () => { void openUpdateRelease(result); } },
          ],
        );
      }
    } catch {
      setUpdateStatus((current) => ({
        ...current,
        checking: false,
        error: 'Не удалось проверить обновления. Проверьте подключение к интернету и повторите попытку.',
      }));
    } finally {
      updateCheckInProgressRef.current = false;
    }
  }, [openUpdateRelease]);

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
        idFactory: () => Crypto.randomUUID(),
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
    const imported = await copyPickedModelToAppCache({ selected, fileSystem: FileSystem });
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
      await FileSystem.deleteAsync(imported.modelPath, { idempotent: true }).catch(() => {});
      throw error;
    }
  };

  const onAsk = () => {
    const value = prompt.trim();
    if (!value) return;
    perform(async () => {
      await agentRef.current.queueLocalPrompt(value);
      setPrompt('');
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
      await agentRef.current.prepareShare(value);
      setShareDraft('');
      setNotice('Проверьте точный текст и подтвердите действие ниже. Системное меню не откроется до подтверждения.');
    });
  };

  const onApprove = (taskId) => perform(() => agentRef.current.resolveApproval(taskId, true), { taskId });
  const onDeny = (taskId) => perform(() => agentRef.current.resolveApproval(taskId, false), { taskId });
  const onCancel = (taskId) => perform(() => agentRef.current.cancelTask(taskId), { taskId });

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
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={ui.page} keyboardShouldPersistTaps="handled">
          <View style={ui.header}>
            <View style={ui.brandMark}><Text style={ui.brandGlyph}>P</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={ui.brand}>PHONE AGENT</Text>
              <Text style={ui.brandSub}>Ваш телефон. Ваш контроль.</Text>
            </View>
            <Pill tone={loadedModelId ? 'green' : 'orange'}>{loadedModelId ? 'НА УСТРОЙСТВЕ' : 'НАСТРОЙКА'}</Pill>
          </View>

          <View style={ui.updateCard}>
            <View style={ui.updateCardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={ui.cardEyebrow}>ОБНОВЛЕНИЕ ПРИЛОЖЕНИЯ</Text>
                <Text style={ui.updateTitle}>{Platform.OS === 'android' ? 'Версии Android' : 'Версии iOS'}</Text>
              </View>
              {Platform.OS === 'android' && updateStatus.checking ? <ActivityIndicator color={COLORS.green} size="small" /> : null}
            </View>
            {Platform.OS === 'android' ? (
              <Text style={ui.updateBody}>
                {updateStatus.error
                  || (updateStatus.checking
                    ? 'Проверяем GitHub Releases…'
                    : updateStatus.result?.available
                      ? `Доступно обновление ${updateStatus.result.versionLabel}. Установка будет подтверждена системным установщиком Android.`
                      : updateStatus.result
                        ? `Установлена последняя найденная версия ${updateStatus.result.currentVersionLabel}.`
                        : 'Проверяем новые версии автоматически при запуске и возвращении в приложение.')}
              </Text>
            ) : (
              <Text style={ui.updateBody}>
                APK из GitHub Releases предназначены только для Android. Обновления iOS распространяются отдельно.
              </Text>
            )}
            {Platform.OS === 'android' ? (
              <View style={ui.updateActions}>
                <PrimaryButton
                  title="Проверить обновления"
                  onPress={() => { void checkForUpdates({ force: true }); }}
                  busy={updateStatus.checking}
                  secondary
                />
                {updateStatus.result?.available ? (
                  <PrimaryButton
                    title="Открыть страницу релиза"
                    onPress={() => { void openUpdateRelease(updateStatus.result); }}
                  />
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={ui.hero}>
            <Text style={ui.heroEyebrow}>ЛОКАЛЬНО ПО УМОЛЧАНИЮ</Text>
            <Text style={ui.heroTitle}>Помощник,{ '\n' }который ждёт вашего решения.</Text>
            <Text style={ui.heroBody}>Локальные запросы и действия остаются на телефоне. Каждая передача текста и рискованное действие требуют отдельного подтверждения.</Text>
            <View style={ui.heroStatusRow}>
              <View style={ui.statusDot} />
              <Text style={ui.heroStatusText}>Облачный worker не подключён · ничего не отправляется в облако</Text>
            </View>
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
              <Text style={ui.modelInfo}>Импортируйте GGUF с проверенной открытой лицензией. Приложение не скачивает веса самостоятельно.</Text>
            )}
            <View style={ui.modelActions}>
              {!configuredModel ? (
                <PrimaryButton title="Добавить локальную модель" onPress={() => { setError(''); setModelModalVisible(true); }} />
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

          <SectionTitle eyebrow="СПРОСИТЬ ЛОКАЛЬНО" title="Новый запрос" />
          <View style={ui.composerCard}>
            <TextInput
              value={prompt}
              onChangeText={setPrompt}
              placeholder={loadedModelId ? 'Что нужно сделать или объяснить?' : 'Сначала добавьте и загрузите локальную модель'}
              placeholderTextColor="#87938F"
              multiline
              editable={Boolean(loadedModelId) && !busy}
              maxLength={8_000}
              style={[ui.composerInput, !loadedModelId && ui.inputDisabled]}
              textAlignVertical="top"
            />
            <View style={ui.composerFooter}>
              <Text style={ui.helperText}>{prompt.length}/8000 · local-only</Text>
              <Pressable
                accessibilityRole="button"
                onPress={onAsk}
                disabled={!loadedModelId || !prompt.trim() || busy}
                style={({ pressed }) => [ui.sendButton, (!loadedModelId || !prompt.trim() || busy) && ui.sendButtonDisabled, pressed && ui.buttonPressed]}
              >
                {busy ? <ActivityIndicator size="small" color={COLORS.white} /> : <Text style={ui.sendGlyph}>↑</Text>}
              </Pressable>
            </View>
          </View>

          <SectionTitle eyebrow="ДЕЙСТВИЕ УСТРОЙСТВА" title="Поделиться текстом" />
          <View style={ui.shareCard}>
            <Text style={ui.bodyText}>Сначала покажем точный текст и запросим подтверждение. Затем откроется системное меню Android/iOS; приложение не выбирает получателя.</Text>
            <TextInput
              value={shareDraft}
              onChangeText={setShareDraft}
              placeholder="Текст, который вы хотите передать…"
              placeholderTextColor="#87938F"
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
                    busy={busy && busyTaskId === task.id}
                  />
                ))}
              </View>
            </>
          ) : null}

          <SectionTitle
            eyebrow="ЗАШИФРОВАННАЯ ОЧЕРЕДЬ"
            title="Задачи"
            right={tasks.some((task) => task.state === 'queued') && loadedModelId ? (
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
                  busy={busy && busyTaskId === task.id}
                />
              ))}
            </View>
          ) : (
            <View style={ui.emptyCard}>
              <Text style={ui.emptyMark}>✓</Text>
              <Text style={ui.emptyTitle}>Очередь чиста</Text>
              <Text style={ui.bodyText}>Новые задачи появятся здесь. В этой сборке облачный маршрут выключен; внешнее действие доступно только через точное подтверждение.</Text>
            </View>
          )}

          {notice ? <View style={ui.noticeBox}><Text style={ui.noticeText}>{notice}</Text></View> : null}
          {error ? <View style={ui.errorBox}><Text style={ui.errorText}>{error}</Text></View> : null}

          <View style={ui.footer}>
            <Text style={ui.footerTitle}>Безопасные границы</Text>
            <Text style={ui.footerText}>Модель формирует только текстовый ответ. Действия устройства проходят через отдельный allowlist и требуют подтверждения. Этот prototype не подключает облачный GPU и не управляет сторонними экранами.</Text>
            <Text style={ui.footerVersion}>PHONE AGENT · MOBILE PREVIEW 0.1.0</Text>
          </View>
        </ScrollView>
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
    </SafeAreaView>
  );
}

const ui = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.page },
  page: { paddingHorizontal: 20, paddingBottom: 44, gap: 18, maxWidth: 760, width: '100%', alignSelf: 'center' },
  bootPage: { flex: 1, backgroundColor: COLORS.page, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  bootCard: { width: '100%', backgroundColor: COLORS.surface, padding: 24, borderRadius: 22, gap: 12 },
  bootTitle: { color: COLORS.ink, fontSize: 24, lineHeight: 30, fontWeight: '800' },
  loadingText: { color: COLORS.muted, fontSize: 14, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  brandMark: { width: 38, height: 38, borderRadius: 13, backgroundColor: COLORS.green, alignItems: 'center', justifyContent: 'center' },
  brandGlyph: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  brand: { color: COLORS.ink, letterSpacing: 1.1, fontSize: 13, fontWeight: '900' },
  brandSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  pill: { borderRadius: 999, paddingVertical: 7, paddingHorizontal: 10, alignSelf: 'flex-start' },
  pillGreen: { backgroundColor: COLORS.mint },
  pillOrange: { backgroundColor: COLORS.orangeBg },
  pillNeutral: { backgroundColor: '#E9EEEB' },
  pillText: { color: COLORS.ink, fontSize: 9, letterSpacing: 0.45, fontWeight: '900' },
  hero: { backgroundColor: COLORS.charcoal, padding: 23, borderRadius: 24, gap: 12 },
  heroEyebrow: { color: '#93D6BA', fontSize: 10, letterSpacing: 1.4, fontWeight: '900' },
  heroTitle: { color: COLORS.white, fontSize: 29, lineHeight: 34, letterSpacing: -0.8, fontWeight: '800' },
  heroBody: { color: '#D5E0DB', fontSize: 14, lineHeight: 21 },
  heroStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: '#31443E', paddingTop: 12, marginTop: 2 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#84DBA7' },
  heroStatusText: { flex: 1, color: '#D5E0DB', fontSize: 11, lineHeight: 16 },
  updateCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.line, gap: 12 },
  updateCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  updateTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800', marginTop: 3 },
  updateBody: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  updateActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  modelCard: { backgroundColor: COLORS.surface, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: COLORS.line, gap: 14 },
  modelCardTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  modelIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: COLORS.mint, alignItems: 'center', justifyContent: 'center' },
  modelIconText: { color: COLORS.greenDark, fontSize: 13, fontWeight: '900', letterSpacing: -0.4 },
  cardEyebrow: { color: COLORS.muted, fontSize: 9, letterSpacing: 1.1, fontWeight: '900' },
  modelTitle: { color: COLORS.ink, fontSize: 15, fontWeight: '800', marginTop: 3 },
  modelInfo: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  modelActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  eyebrow: { color: COLORS.green, fontSize: 9, letterSpacing: 1.2, fontWeight: '900', marginBottom: 5 },
  sectionTitle: { color: COLORS.ink, fontSize: 20, letterSpacing: -0.35, fontWeight: '800' },
  composerCard: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.line, padding: 15 },
  composerInput: { minHeight: 84, maxHeight: 160, color: COLORS.ink, fontSize: 15, lineHeight: 22, padding: 0 },
  inputDisabled: { color: '#89938F' },
  composerFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, borderTopWidth: 1, borderTopColor: '#EDF0EE', paddingTop: 11 },
  sendButton: { backgroundColor: COLORS.green, width: 42, height: 42, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
  sendButtonDisabled: { backgroundColor: '#A8BAB2' },
  sendGlyph: { color: COLORS.white, fontSize: 24, lineHeight: 27, fontWeight: '700' },
  shareCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: COLORS.line, gap: 12 },
  bodyText: { color: COLORS.muted, fontSize: 13, lineHeight: 20 },
  shareInput: { minHeight: 76, maxHeight: 140, backgroundColor: '#F7F9F7', borderRadius: 13, borderWidth: 1, borderColor: COLORS.line, padding: 12, color: COLORS.ink, fontSize: 14, lineHeight: 20 },
  shareFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  helperText: { color: COLORS.muted, fontSize: 11, lineHeight: 16, flex: 1 },
  button: { minHeight: 42, borderRadius: 13, paddingVertical: 11, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonPrimary: { backgroundColor: COLORS.green },
  buttonSecondary: { backgroundColor: COLORS.mint, borderWidth: 1, borderColor: '#C7E3D5' },
  buttonDanger: { backgroundColor: COLORS.redBg, borderColor: '#F2D1D1' },
  buttonDisabled: { opacity: 0.5 },
  buttonPressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  buttonText: { color: COLORS.white, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  buttonTextSecondary: { color: COLORS.greenDark },
  buttonTextDanger: { color: COLORS.red },
  taskList: { gap: 10 },
  taskCard: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.line, borderRadius: 18, padding: 15, gap: 10 },
  taskCardApproval: { borderColor: '#E9BC8E', backgroundColor: '#FFFCF8' },
  taskCardBlocked: { borderColor: '#E8C2C2' },
  taskTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  taskTitle: { flex: 1, color: COLORS.ink, fontWeight: '800', fontSize: 14 },
  taskMeta: { color: COLORS.muted, fontSize: 10 },
  taskBody: { color: COLORS.ink, fontSize: 13, lineHeight: 19 },
  previewBox: { padding: 12, borderRadius: 12, backgroundColor: '#F5F6F2', borderWidth: 1, borderColor: '#E9E8DD', gap: 6 },
  previewLabel: { color: COLORS.orange, fontSize: 9, letterSpacing: 0.8, fontWeight: '900' },
  previewText: { color: COLORS.ink, fontSize: 13, lineHeight: 19 },
  resultBox: { padding: 12, borderRadius: 12, backgroundColor: '#F2F8F5', borderWidth: 1, borderColor: '#D7E9DF', gap: 6 },
  resultLabel: { color: COLORS.green, fontSize: 9, letterSpacing: 0.8, fontWeight: '900' },
  resultText: { color: COLORS.ink, fontSize: 13, lineHeight: 20 },
  blockedNote: { color: COLORS.red, fontSize: 12, lineHeight: 18 },
  taskActions: { gap: 8, alignItems: 'stretch' },
  emptyCard: { backgroundColor: COLORS.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: COLORS.line, alignItems: 'center', gap: 8 },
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
  footerVersion: { color: '#8A9691', fontSize: 9, letterSpacing: 1, fontWeight: '800', marginTop: 7 },
  modalSafeArea: { flex: 1, backgroundColor: COLORS.page },
  modalContent: { paddingHorizontal: 20, paddingTop: 15, paddingBottom: 38, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle: { color: COLORS.ink, fontSize: 25, fontWeight: '900', letterSpacing: -0.5 },
  closeButton: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#E9EEEB' },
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
});
