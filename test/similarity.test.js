import {test} from 'node:test';import assert from 'node:assert/strict';
import {profilePool,nearestProfiles,PROFILE_FEATURES} from '../src/similarity.js';
const player=(id,n=1)=>({id,nickname:String(id),roundsPlayed:200,...Object.fromEntries(PROFILE_FEATURES.map(([key])=>[key,n]))});
test('vizinhos excluem o próprio jogador e ordenam por distância',()=>{const result=nearestProfiles([player(1,1),player(2,1.1),player(3,3)],1,{k:1});assert.equal(result.neighbors[0].row.id,2);assert.equal(result.poolSize,3);});
test('escala numérica não muda a busca padronizada',()=>{const rows=[player(1,1),player(2,2),player(3,4)];const before=nearestProfiles(rows,1),after=nearestProfiles(rows.map(r=>({...r,averageCombatScore:r.averageCombatScore*1000})),1);assert.ok(Math.abs(before.neighbors[0].distance-after.neighbors[0].distance)<1e-10);});
test('faltantes, pouca amostra e duplicatas não participam',()=>{assert.deepEqual(profilePool([player(1),player(1),{...player(2),kast:null},{...player(3),roundsPlayed:10},player(4)]).map(r=>r.id),[4]);});
test('perfis constantes e amostra insuficiente são explícitos',()=>{assert.equal(nearestProfiles([player(1),player(2)],1).reason,'constant');assert.equal(nearestProfiles([player(1)],1).reason,'insufficient');});
