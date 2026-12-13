import {fileURLToPath} from 'node:url';
import path from 'node:path';
export const projectRoot=fileURLToPath(new URL('../../',import.meta.url));
export const outputRoot=process.env.BARBEROS_ISOLATED_OUTPUT_ROOT?path.resolve(process.env.BARBEROS_ISOLATED_OUTPUT_ROOT):fileURLToPath(new URL('./output/',import.meta.url));
