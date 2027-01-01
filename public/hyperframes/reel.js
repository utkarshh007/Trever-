const tl = gsap.timeline({ paused: true });

const scenes = [
  { id: '#scene-1', start: 0, duration: 3 },
  { id: '#scene-2', start: 3, duration: 3 },
  { id: '#scene-3', start: 6, duration: 3 },
  { id: '#scene-4', start: 9, duration: 3 },
  { id: '#scene-5', start: 12, duration: 3 },
];

scenes.forEach((s, idx) => {
  if (idx > 0) {
    tl.set(scenes[idx - 1].id, { opacity: 0 }, s.start);
  }
  tl.set(s.id, { opacity: 1 }, s.start);
});

// === SCENE 1 (0.0s - 3.0s) ===
tl.from('#s1-logo', { scale: 0.75, autoAlpha: 0, duration: 0.65, ease: 'expo.out' }, 0.15);
tl.from('#s1-kicker', { y: 20, autoAlpha: 0, duration: 0.5, ease: 'power3.out' }, 0.3);
tl.from('#s1-title', { y: 36, autoAlpha: 0, duration: 0.65, ease: 'power3.out' }, 0.45);
tl.from('#s1-sub', { y: 24, autoAlpha: 0, duration: 0.55, ease: 'power2.out' }, 0.65);
// Mid-scene activity: logo drift + glow pulse
tl.to('#s1-logo', { y: -8, duration: 2.6, ease: 'sine.inOut' }, 0.2);
tl.to('#s1-glow', { scale: 1.18, opacity: 0.75, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0.1);

// === SCENE 2 (3.0s - 6.0s) ===
tl.from('#s2-kicker, #s2-title, #s2-sub', { y: 32, autoAlpha: 0, duration: 0.6, stagger: 0.1, ease: 'power3.out' }, 3.2);
tl.from('#s2-iso-svg', { scale: 0.82, rotation: -8, autoAlpha: 0, duration: 0.75, ease: 'expo.out' }, 3.25);
// Mid-scene activity: SVG circuit path draws itself + cube slow zoom
tl.to('#s2-circuit-path', { strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut' }, 3.4);
tl.to('#s2-iso-svg', { scale: 1.05, duration: 2.6, ease: 'none' }, 3.3);

// === SCENE 3 (6.0s - 9.0s) ===
tl.from('#s3-kicker, #s3-title, #s3-sub', { y: 30, autoAlpha: 0, duration: 0.6, stagger: 0.1, ease: 'power3.out' }, 6.2);
tl.from('#s3-chart .bar', { scaleY: 0, transformOrigin: 'bottom', duration: 0.75, stagger: 0.09, ease: 'expo.out' }, 6.35);
tl.to('#s3-glow', { opacity: 0.7, scale: 1.15, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 6.1);

// === SCENE 4 (9.0s - 12.0s) ===
tl.from('#s4-kicker, #s4-title', { y: 28, autoAlpha: 0, duration: 0.55, stagger: 0.1, ease: 'power3.out' }, 9.2);
tl.from('#scene-4 .stat-box', { y: 34, autoAlpha: 0, duration: 0.65, stagger: 0.12, ease: 'expo.out' }, 9.4);
// Mid-scene activity: deterministic counter roll
const counterProxy = { v: 0 };
tl.to(counterProxy, {
  v: 450,
  duration: 2.1,
  ease: 'power2.out',
  onUpdate: () => {
    const el = document.getElementById('s4-stat1');
    if (el) el.textContent = Math.round(counterProxy.v) + 'k';
  },
}, 9.45);

// === SCENE 5 (12.0s - 15.0s) ===
tl.from('#s5-kicker, #s5-title, #s5-sub', { y: 32, autoAlpha: 0, duration: 0.65, stagger: 0.12, ease: 'power3.out' }, 12.2);
tl.to('#s5-glow', { scale: 1.25, opacity: 0.85, duration: 2.6, ease: 'sine.inOut' }, 12.1);

window.__timelines = window.__timelines || {};
window.__timelines['trever-architecture-reel'] = tl;

// Support URL ?frame= and ?autoplay=1 parameters for preview & embedded playback
const params = new URLSearchParams(window.location.search);
if (params.has('frame')) {
  const frame = Number(params.get('frame')) || 0;
  const fps = Number(params.get('fps')) || 60;
  tl.time(frame / fps);
} else if (params.get('autoplay') === '1') {
  tl.repeat(-1).play();
}
