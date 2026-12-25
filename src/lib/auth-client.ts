import { invalidateConnections } from './connections-client';
import { sessionChanged } from './api-cache';
export async function authRequest(action:string,body:Record<string,string>={}) {const response=await fetch('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw new Error(data.error||'De aanvraag is niet gelukt.');if(data.redirect){if(action!=='google')sessionChanged();invalidateConnections();window.location.assign(data.redirect);}return data as {message?:string};}
