// Optional PostgreSQL 17 compatibility run. Does not modify migrations or assertions.
// The ordinary npm ci/test:sql path continues using the project's locked dependency.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const installation=process.env.BARBEROS_PGLITE_COMPAT_ROOT;
if(!installation)throw new Error('Set BARBEROS_PGLITE_COMPAT_ROOT to a separate local install of @electric-sql/pglite@0.3.16.');
const root=path.resolve(installation);
const metadata=JSON.parse(await readFile(path.join(root,'node_modules/@electric-sql/pglite/package.json'),'utf8'));
if(metadata.version!=='0.3.16')throw new Error('The compatibility run requires pinned @electric-sql/pglite@0.3.16.');
const parentURL=pathToFileURL(path.join(root,'compatibility-root.mjs')).href;
export async function resolve(specifier,context,nextResolve){
 if(specifier==='@electric-sql/pglite'||specifier.startsWith('@electric-sql/pglite/'))return nextResolve(specifier,{...context,parentURL});
 return nextResolve(specifier,context);
}
