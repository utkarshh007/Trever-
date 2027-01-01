const f = document.getElementById('f');
const u = new URL('index.html', location.href);
for (const [k, v] of new URL(location.href).searchParams) {
  u.searchParams.set(k, v);
}
f.src = u.toString();
