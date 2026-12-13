import test from 'node:test';import assert from 'node:assert/strict';import {draftRecord,parseDraft,draftTTL,clearPrivateDrafts,draftPrefix,type DraftFields} from '../../src/lib/onboarding-draft.ts';
test('draft drops passwords and unknown fields',()=>{const fields={request_id:'id',name:'Owner',password:'secret',token:'secret'} as unknown as DraftFields;const d=draftRecord(fields,4,100);assert.equal('password' in d.fields,false);assert.equal('token' in d.fields,false);assert.equal(parseDraft(JSON.stringify(d),101)?.step,4);});
test('draft expires and malformed entries rejected',()=>{assert.equal(parseDraft(JSON.stringify({saved:100,fields:{request_id:'id'}}),100+draftTTL+1),null);assert.equal(parseDraft('{',100),null);});
test('RC15 clears every legacy personal draft, including the active user, without deleting preferences',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 const stored=new Map([[draftPrefix+'user-a','synthetic personal draft A'],[draftPrefix+'user-b','synthetic personal draft B'],['barberos:dashboard:user-a','["units"]']]);
 const storage={get length(){return stored.size},key:(i:number)=>[...stored.keys()][i]??null,removeItem:(key:string)=>stored.delete(key)};
 Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
 try{clearPrivateDrafts('user-a');assert.deepEqual([...stored],[['barberos:dashboard:user-a','["units"]']]);clearPrivateDrafts();assert.equal(stored.size,1);}
 finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');}
});
