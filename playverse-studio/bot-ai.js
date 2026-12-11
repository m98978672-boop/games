export const BOT_MAX_RULES = 8;
export const BOT_CONDITIONS = new Set(['playerVisible', 'playerNear', 'always']);
export const BOT_ACTIONS = new Set(['follow', 'patrol', 'hold', 'flee']);

export function createDefaultBotConfig() {
  return {
    enabled: true,
    speed: 3,
    viewDistance: 12,
    patrolRadius: 6,
    updateRate: 10,
    reactionDelay: 0.25,
    rules: [
      { condition: 'playerVisible', action: 'follow' },
      { condition: 'always', action: 'patrol' },
    ],
  };
}

/** Validate the small, data-only behavior tree. No user-provided code is evaluated. */
export function validateBotConfig(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : createDefaultBotConfig();
  const defaults = createDefaultBotConfig();
  const errors = [];
  const bounded = (name, min, max) => {
    const value = Number(source[name] ?? defaults[name]);
    if (!Number.isFinite(value)) {
      errors.push(`Параметр бота «${name}» должен быть числом.`);
      return defaults[name];
    }
    return Math.max(min, Math.min(max, value));
  };

  let rules = source.rules ?? defaults.rules;
  if (!Array.isArray(rules) || rules.length < 1 || rules.length > BOT_MAX_RULES) {
    errors.push(`У алгоритма должно быть от 1 до ${BOT_MAX_RULES} правил.`);
    rules = defaults.rules;
  }
  const normalizedRules = rules.map((rule, index) => {
    const condition = rule?.condition;
    const action = rule?.action;
    if (!BOT_CONDITIONS.has(condition)) errors.push(`Неизвестное условие алгоритма бота, правило ${index + 1}.`);
    if (!BOT_ACTIONS.has(action)) errors.push(`Неизвестное действие алгоритма бота, правило ${index + 1}.`);
    return {
      condition: BOT_CONDITIONS.has(condition) ? condition : defaults.rules[0].condition,
      action: BOT_ACTIONS.has(action) ? action : defaults.rules[0].action,
    };
  });

  return {
    ok: errors.length === 0,
    errors,
    config: {
      enabled: source.enabled !== false,
      speed: bounded('speed', 0.1, 20),
      viewDistance: bounded('viewDistance', 1, 100),
      patrolRadius: bounded('patrolRadius', 0.5, 100),
      updateRate: Math.round(bounded('updateRate', 1, 30)),
      reactionDelay: bounded('reactionDelay', 0, 3),
      rules: normalizedRules,
    },
  };
}

/** First-match priority selector used by the NPC runtime. */
export function chooseBotAction(config, distanceToPlayer) {
  if (!config || config.enabled === false) return 'hold';
  const distance = Number.isFinite(distanceToPlayer) ? Math.max(0, distanceToPlayer) : Infinity;
  for (const rule of config.rules || []) {
    if (rule.condition === 'always') return rule.action;
    if (rule.condition === 'playerVisible' && distance <= config.viewDistance) return rule.action;
    if (rule.condition === 'playerNear' && distance <= config.viewDistance * 0.35) return rule.action;
  }
  return 'hold';
}
