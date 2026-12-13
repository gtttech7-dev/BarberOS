import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultShortcuts,categories,aliases,visiblePins} from '../../shared/navigation.ts';
import {roleWidgets} from '../../shared/dashboard.ts';
const source=(name:string)=>readFileSync(new URL('../../'+name,import.meta.url),'utf8');
test('RC9 atalhos antigos não voltam a oferecer fila ou avaliações',()=>{
 for(const route of ['/app/fila','/app/avaliacoes']){assert.ok(!defaultShortcuts.includes(route));assert.ok(!Object.hasOwn(categories,route));assert.ok(!Object.hasOwn(aliases,route));}
 assert.deepEqual(visiblePins(['/app/fila','/app/avaliacoes','/app/agenda'],defaultShortcuts),['/app/agenda']);
 assert.ok(defaultShortcuts.includes('/app/agenda'));assert.ok(!defaultShortcuts.includes('/app/atendimentos')); // RC11: atendimentos agora é uma aba da agenda.
 for(const widgets of Object.values(roleWidgets))assert.ok(!widgets.includes('clientes_aguardando'));
});
test('RC9 rotas legadas redirecionam, sem montar módulos removidos',()=>{
 const app=source('src/app/App.tsx');assert.match(app,/path="fila" element=\{<Navigate replace to="\/app\/atendimentos"/);assert.match(app,/path="avaliacoes"\s+element=\{<Navigate replace to="\/app"/);assert.doesNotMatch(app,/<Queue\s*\/>|<PublicReview\s*\/>|<Relationship section="reviews"/);
 const shell=source('src/layouts/Shell.tsx');assert.doesNotMatch(shell,/base \+ '\/fila'|base \+ '\/avaliacoes'/);
 const agenda=source('src/features/management/Operations.tsx').split('function AgendaInner')[1]!.split('export function Queue')[0]!;assert.doesNotMatch(agenda,/queue_list|queueOpen|\/app\/fila/);
});
test('RC9 clube só apresenta configuração em modal e mantém ação original',()=>{
 const club=source('src/features/management/Club.tsx');assert.doesNotMatch(club,/title="Configuração do módulo"/);assert.match(club,/settingsOpen&&q\.data&&owner&&<Modal title="Configurações do clube"/);assert.match(club,/submit=\{p=>run\('settings',p\)\}/);
});
