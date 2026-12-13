module.exports = ({ config }) => {
  const android = { ...config.android };
  const releaseTag = process.env.EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG ?? '';
  const match = /^phone-agent-preview-(\d+)-(\d+)$/.exec(releaseTag);

  if (releaseTag && !match) {
    throw new Error('EXPO_PUBLIC_PHONE_AGENT_RELEASE_TAG must use phone-agent-preview-<run>-<attempt>.');
  }

  if (match) {
    const runNumber = Number(match[1]);
    const runAttempt = Number(match[2]);
    const versionCode = runNumber * 1_000 + runAttempt;
    if (!Number.isSafeInteger(runNumber) || runNumber < 1
      || !Number.isSafeInteger(runAttempt) || runAttempt < 1 || runAttempt > 999
      || !Number.isSafeInteger(versionCode) || versionCode > 2_100_000_000) {
      throw new Error('The Phone Agent preview release tag cannot be represented as a valid Android versionCode.');
    }
    android.versionCode = versionCode;
  } else {
    android.versionCode ??= 1;
  }

  return { ...config, android };
};
