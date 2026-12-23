(async () => {
  document.querySelector('#loadDemo').click();
  await new Promise(r => setTimeout(r, 120));
  document.querySelector('#genBtn').click();
  await new Promise(r => setTimeout(r, 900));

  const tabs = [...document.querySelectorAll('.tab')].map(e => e.textContent.trim());
  const beats = document.querySelectorAll('.beat').length;
  const ov = document.querySelector('.ovtitle')?.textContent;
  const verdict = document.querySelector('.verdict')?.textContent?.slice(0, 40);
  const keys = [...document.querySelectorAll('.key .kt')].map(e => e.textContent.trim().slice(0, 4));
  const firstP = document.querySelector('.beat .p')?.textContent?.slice(0, 30);
  const cv = document.querySelector('#curve');

  document.querySelectorAll('.tab')[1]?.click();
  await new Promise(r => setTimeout(r, 250));
  const h2 = document.querySelector('.sheet-head h2')?.textContent;

  return JSON.stringify({
    tabs, beats, ov, verdict, keys, firstP,
    canvas: cv ? cv.width + 'x' + cv.height : 'none',
    switched: h2
  });
})()
