const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--font-render-hinting=none'] });
  const p = await b.newPage();
  await p.goto('file:///workspace/thaila-test-report.html', { waitUntil: 'networkidle0' });
  await p.pdf({ path: '/workspace/Thaila-test-report.pdf', format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' } });
  await p.setViewport({ width: 900, height: 1200 });
  await p.screenshot({ path: '/downloads/report-p1.png', clip: { x: 0, y: 0, width: 900, height: 1150 } });
  await b.close();
  console.log('pdf written');
})();
