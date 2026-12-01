// Run after the changed public pages and root key file are live.
const host = 'logmem.si';
const key = process.env.INDEXNOW_KEY;
const paths = process.argv.slice(2);

if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key) || !paths.length ||
    paths.some(path => !/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(path))) {
  console.error('Usage: set INDEXNOW_KEY, then run node scripts/indexnow.mjs /changed-page [...]');
  process.exit(1);
}

const keyLocation = `https://${host}/${key}.txt`;
try {
  const proof = await fetch(keyLocation, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!proof.ok || (await proof.text()).trim() !== key) {
    throw new Error('The root IndexNow key file is missing or does not match.');
  }

  const urlList = [...new Set(paths)].map(path => `https://${host}${path}`);
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ host, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow returned HTTP ${response.status}.`);
  }
  console.log(`IndexNow accepted ${urlList.length} URL(s) with HTTP ${response.status}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
