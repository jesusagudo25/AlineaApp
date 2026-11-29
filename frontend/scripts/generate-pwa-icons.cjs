// Derive installation icons from the supplied official artwork, without redrawing it.
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('../node_modules/playwright');
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const source = fs.readFileSync(path.resolve(__dirname, '../../docs/logos/ChatGPT Image Nov 29, 2026, 10_08_42 AM-3.png')).toString('base64');
    const output = path.resolve(__dirname, '../public/pwa'); fs.mkdirSync(output, { recursive: true });
    for (const [name, size, scale] of [['icon-192.png',192,1],['icon-512.png',512,1],['maskable-512.png',512,.86],['apple-touch-icon.png',180,1]]) {
      const data = await page.evaluate(async ({ source, size, scale }) => {
        const image = new Image(); image.src = 'data:image/png;base64,' + source; await image.decode();
        const input = document.createElement('canvas');input.width=image.width;input.height=image.height;
        const ctx = input.getContext('2d');ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,input.width,input.height).data;
        let l=input.width,t=input.height,r=0,b=0;
        for(let y=0;y<input.height;y++)for(let x=0;x<input.width;x++)if(pixels[(y*input.width+x)*4+3]>32){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
        const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const out=canvas.getContext('2d');out.fillStyle='#078DEE';out.fillRect(0,0,size,size);out.imageSmoothingQuality='high';
        const inset=size*(1-scale)/2;out.drawImage(input,l,t,r-l+1,b-t+1,inset,inset,size*scale,size*scale);
        return canvas.toDataURL('image/png').split(',')[1];
      }, { source, size, scale });
      fs.writeFileSync(path.join(output,name),Buffer.from(data,'base64'));console.log(`${name}: ${size}x${size}`);
    }
  } finally { await browser.close(); }
})().catch(() => { console.error('Official icon derivation failed');process.exitCode=1; });
