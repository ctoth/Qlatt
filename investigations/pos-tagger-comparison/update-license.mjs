// Explicit issue-edit operation; preserve the current body and verify publication.
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
function gh(args) {
  const result=spawnSync('gh',args,{encoding:'utf8'});
  if(result.status!==0) throw Error(result.stderr || result.error?.message || 'gh failed');
  return result.stdout;
}
const read=()=>JSON.parse(gh(['issue','view','65','--repo','ctoth/Qlatt','--json','body'])).body;
const original=read();
const anchor='## Sources and model limits';
const heading='### Accepted dependency and license';
if(original.includes(heading) || !original.includes(anchor)) throw Error('Inspect live issue before editing: section exists or anchor missing.');
const addition=`${heading}

The selected dependency is **Compromise 14.16.0, imported through \`compromise/two\`**, accepted following the comparison above. Its shipped \`LICENSE\` was checked directly and states **MIT**, copyright (c) 2019 Spencer Kelly. The package manifest also declares MIT.

- Pin the selected version and retain the upstream copyright and MIT permission notice with redistributed copies or substantial portions, including bundled or instrumented source. Include that notice in the distributed third-party license material and preserve it in any maintained patch/vendor copy.
- Keep the dependency/version/license reference with the adapter documentation so the instrumented source remains attributable.
- Implement the token-ownership/provenance adapter and cited YAML/CEL pronunciation policy described above; the choice of tagger is settled.

`;
const body=original.replace(anchor,addition+anchor);
const path=fileURLToPath(new URL('issue-65-license-updated.md',import.meta.url));
writeFileSync(path,body);
gh(['issue','edit','65','--repo','ctoth/Qlatt','--body-file',path]);
if(read().replaceAll('\r\n','\n')!==body.replaceAll('\r\n','\n')) throw Error('Published issue differs from intended body');
console.log('Updated and verified https://github.com/ctoth/Qlatt/issues/65');
