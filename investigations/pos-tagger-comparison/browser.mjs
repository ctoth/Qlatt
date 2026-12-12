import {build} from 'esbuild';
import {chromium} from 'playwright-core';
import {existsSync, readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
const corpus=JSON.parse(readFileSync(new URL('corpus.json',import.meta.url)));
const texts=corpus.cases.map(c=>c[1].replace('[','').replace(']','').toLowerCase());
const exe=[process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>p && existsSync(p));
if(!exe) throw Error('Set CHROME_PATH to installed Chromium');
mkdirSync(new URL('bundles/',import.meta.url),{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:exe});
const report={browser:browser.version(),executable:exe,candidates:{}};
try {
  for(const name of ['natural','compromise','wink']) {
    try {
      const result=await build({absWorkingDir:dir,entryPoints:[`${name}.mjs`],bundle:true,
        minify:true,platform:'browser',format:'iife',globalName:'posProbe',write:false,metafile:true,
        footer:{js:'globalThis.posProbe = posProbe;'},logLevel:'silent'});
      const code=result.outputFiles[0].text;
      writeFileSync(new URL(`bundles/${name}.js`,import.meta.url),code);
      const page=await browser.newPage();
      const loadMs=await page.evaluate(code=>{
        const start=performance.now(); (0,eval)(code); return performance.now()-start;
      },code);
      const browserResults=await page.evaluate(texts=>{
        const rows=texts.map(text=>globalThis.posProbe.tag(text));
        const samples=[];
        for(let r=0;r<10;r++) {
          const start=performance.now();
          for(const text of texts) globalThis.posProbe.tag(text);
          samples.push((performance.now()-start)/texts.length);
        }
        samples.sort((a,b)=>a-b);
        return {rows,samples,medianMsPerSentence:samples[5]};
      },texts);
      const module=await import(`./${name}.mjs`);
      const parity=browserResults.rows.every((row,i)=>JSON.stringify(row)===JSON.stringify(module.tag(texts[i])));
      report.candidates[name]={bytes:Buffer.byteLength(code),gzipBytes:gzipSync(code).length,
        loadMs,parity,caseCount:texts.length,medianMsPerSentence:browserResults.medianMsPerSentence,
        samples:browserResults.samples,inputFiles:Object.keys(result.metafile.inputs)};
      await page.close();
    } catch(error) { report.candidates[name]={error:error.message}; }
    console.log(name,JSON.stringify({...report.candidates[name],inputFiles:undefined}));
  }
} finally {await browser.close();}
writeFileSync(new URL('browser-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
