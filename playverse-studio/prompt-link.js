// Keep old shared URLs working, but move every visitor into the in-site agent flow.
const source = new URLSearchParams(window.location.search);
const target = new URL('./agent.html', window.location.href);
for (const key of ['idea', 'repo', 'code']) {
  const value = source.get(key);
  if (value) target.searchParams.set(key, value.slice(0, key === 'idea' ? 1200 : 160));
}
window.location.replace(target.toString());
