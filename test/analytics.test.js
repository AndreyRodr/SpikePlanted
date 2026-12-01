import {test} from 'node:test';import assert from 'node:assert/strict';import {numeric,rank} from '../src/analytics.js';
test('números ausentes não viram zero',()=>{for(const value of [null,undefined,'',' ','abc'])assert.equal(numeric(value),null);assert.equal(numeric('1.18'),1.18);assert.equal(numeric(0),0);});
test('ranking respeita amostra, empates e não altera entrada',()=>{const rows=[{r:'1.2',n:20},{r:'1.1',n:500},{r:1.1,n:600},{r:null,n:1000}];assert.deepEqual(rank(rows,'r','n',100),[rows[2],rows[1]]);assert.equal(rows.length,4);});
