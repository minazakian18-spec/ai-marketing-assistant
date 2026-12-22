import 'server-only';
import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
export const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function key(){const k=Buffer.from(process.env.OAUTH_ENCRYPTION_KEY||'','base64');if(k.length!==32)throw new Error('ENCRYPTION_SETUP_REQUIRED');return k;}
// Key rotation: new values always use OAUTH_ENCRYPTION_KEY; values written with
// the previous key stay readable while OAUTH_ENCRYPTION_KEY_PREVIOUS is set.
// Steps: docs/security/PRODUCTION_ACTIONS.md.
function previousKey(){const v=process.env.OAUTH_ENCRYPTION_KEY_PREVIOUS;if(!v)return null;const k=Buffer.from(v,'base64');if(k.length!==32)throw new Error('ENCRYPTION_SETUP_REQUIRED');return k;}
export function encrypt(value:unknown,context:string){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);cipher.setAAD(Buffer.from(context));const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),data].map(v=>v.toString('base64url')).join('.');}
function open(value:string,context:string,k:Buffer){const [iv,tag,data]=value.split('.').map(v=>Buffer.from(v,'base64url'));if(iv?.length!==12||tag?.length!==16||!data)throw new Error('INVALID_CIPHERTEXT');const cipher=createDecipheriv('aes-256-gcm',k,iv,{authTagLength:16});cipher.setAAD(Buffer.from(context));cipher.setAuthTag(tag);return Buffer.concat([cipher.update(data),cipher.final()]).toString();}
export function decrypt<T>(value:string,context:string):T{const current=key(),previous=previousKey();let plain:string;try{plain=open(value,context,current);}catch(e){if(!previous)throw e;plain=open(value,context,previous);}return JSON.parse(plain);}
/** True when the value can only be read with the previous key (still to be re-encrypted). */
export function needsReencryption(value:string,context:string){try{open(value,context,key());return false;}catch{return true;}}
