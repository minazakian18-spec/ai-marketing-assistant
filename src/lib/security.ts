export type Role='OWNER'|'ADMIN'|'MEMBER';
export function hasRole(role:Role,allowed:readonly Role[]) {return allowed.includes(role);}
export function safeNext(value:string|null) {return value?.startsWith('/')&&!value.startsWith('//')&&!value.includes('\\')?value:'/dashboard';}
export const notificationEvents=['new_review','negative_review','review_reply_ready','content_ready','content_published','content_failed','email_campaign_completed','integration_disconnected','new_conversation','payment_failed','payment_succeeded','subscription_changed','security_alert','password_changed','weekly_insights'] as const;
export const notificationChannels=['IN_APP','EMAIL','WHATSAPP','SMS'] as const;

export function oauthStateMatches(state:string|null,cookie:string|undefined){return !!state&&state.length>=40&&state.length<=100&&state===cookie;}
export function requiresAuthentication(path:string){return ['/dashboard','/account','/agent','/studio','/media','/inbox','/calendar','/social','/email','/reviews','/ads','/seo','/ai-content','/bedrijfsprofiel','/brand-hub','/contacten','/contentkalender','/email-ai','/instagram-ai','/inzichten','/library','/review-ai','/beheer','/mfa'].some(root=>path===root||path.startsWith(root+'/'));}
export function selectedMembership<T extends {workspace_id:string;role:Role}>(members:T[],selected?:string){return selected?members.find(m=>m.workspace_id===selected):members[0];}
export function wantsNotification(preferences:{event_type:string;channel:string;enabled:boolean}[],event:string,channel:string){return preferences.some(p=>p.event_type===event&&p.channel===channel&&p.enabled);}

// Largest request body per endpoint (bytes), refused in src/proxy.ts before
// anything is read. Next.js itself never buffers more than 10 MB per request.
const KB=1024,MB=1024*KB;
export function bodyLimit(path:string):number {
 if(path==='/api/library/files')return 210*MB; // own check per file and in total
 if(path==='/api/csp-report')return 16*KB;
 if(path.startsWith('/api/auth/')||path.startsWith('/api/account/')||path.startsWith('/api/admin/')||path==='/api/applications'||path.startsWith('/api/newsletter/subscribe')||path==='/api/contacts/intake')return 64*KB;
 if(path.includes('webhook')||path.includes('/cron'))return MB;
 return 10*MB;
}
export function bodyTooLarge(path:string,contentLength:string|null) {const n=Number(contentLength);return !!contentLength&&(!Number.isFinite(n)||n<0||n>bodyLimit(path));}
/** Where /mfa may send somebody afterwards: only a page inside Mafix. */
export function mfaNext(value:string|null) {const next=safeNext(value);return /^\/(api|auth|mfa|login)([/?#]|$)/.test(next)?'/dashboard':next;}
