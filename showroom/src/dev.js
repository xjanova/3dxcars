// Dev helper, loaded only with ?dev : step the app by hand and save pictures.
const post = async (app, n) => { app.draw(); if (app.mode === 'inspect' && app.ui.bb.length) app.bubbles(); const b = await new Promise((k) => app.renderer.domElement.toBlob(k, 'image/jpeg', .85)); await fetch('/__shot?n=' + n, { method: 'POST', body: b, headers: { 'x-3dx': '1' } }); return n; };
export default function (app) {
  app.manual = true;
  window.run = (sec, dt = 1 / 60) => { for (let i = 0; i < sec / dt; i++) app.tick(dt, true); };
  window.shot = (n) => post(app, n);
}
