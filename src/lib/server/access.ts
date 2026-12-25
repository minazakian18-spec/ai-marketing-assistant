import {originAllowed} from '@/lib/origin';
import 'server-only';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {authClient,adminClient,appUrl} from './supabase';
import {hasRole,type Role} from '../security';
import {accessState,NO_ACCESS_TEXT} from '../access-state';
export class HttpError extends Error {constructor(public status:number, message:string){super(message);}}
// Whether the session is still valid is always asked at Supabase (getUser), for
// every request: signing out or blocking someone works right away.
async function verifiedUser(db:Awaited<ReturnType<typeof authClient>>){const {data,error}=await db.auth.getUser();if(error||!data.user)throw new HttpError(401,'Log opnieuw in.');return data.user;}
export async function identity(){const db=await authClient();return {db,user:await verifiedUser(db)};}
// Who the session token names, checked here with the public keys of the
// project. Only used to look up the memberships while Supabase still checks the
// session; nothing is returned before that check has confirmed the same person.
async function tokenUserId(db:Awaited<ReturnType<typeof authClient>>){try{return (await db.auth.getClaims()).data?.claims.sub;}catch{return undefined;}}
// A signed-in account alone grants nothing: only the platform administrator
// gives access (workspaces.access_status/access_until and, for a colleague,
// workspace_members.access_status). Waiting, refused, withdrawn and expired all
// get the same answer. Fails closed when the access columns are missing.
export class NoAccessError extends HttpError {constructor(){super(403,NO_ACCESS_TEXT);}}
/** All workspaces of this person that were not deactivated; `open` = access right now. */
export async function memberships(userId:string) {
 const db=adminClient();
 // One question for the memberships and their workspaces 
 // The foreign key is named: there is also a route through notification_preferences.
 const {data,error}=await db.from('workspace_members').select('workspace_id,role,access_status,workspaces!workspace_members_workspace_id_fkey!inner(id,name,access_status,access_until,deleted_at)').eq('user_id',userId).order('created_at');
 if(error){if(error.code==='42703')console.error(JSON.stringify({event:'access_not_provisioned'}));throw new HttpError(503,'Mafix wordt bijgewerkt. Probeer het over enkele minuten opnieuw.');}
 type Space={name:string;access_status:string;access_until:string|null;deleted_at:string|null};
 return ((data||[]) as unknown as {workspace_id:string;role:Role;access_status:string;workspaces:Space|null}[]).flatMap(m=>{const s=m.workspaces;return !s||s.deleted_at?[]:[{workspaceId:m.workspace_id,role:m.role,name:s.name,open:m.access_status==='approved'&&accessState(s)==='active'}];});
}
export async function workspace(roles:Role[]=['OWNER','ADMIN','MEMBER']) {
 const db=await authClient();
 const named=await tokenUserId(db);
 const ahead=named?memberships(named).catch(()=>null):null;
 const user=await verifiedUser(db);
 const selected=(await cookies()).get('mafix-workspace')?.value;
 const active=(named===user.id&&await ahead)||await memberships(user.id);
 // A selected workspace (switcher cookie) must be one of the caller's own;
 // without a selection, or when that one was closed, the first open one is used.
 const pool=selected?active.filter(m=>m.workspaceId===selected):active;
 if(active.length&&!pool.length)throw new HttpError(403,'Geen toegang tot deze werkruimte.');
 let chosen=pool.find(m=>m.open)||active.find(m=>m.open);
 // The administrator is never locked out of their own workspace.
 if(!chosen&&await isPlatformAdmin(user))chosen=active.find(m=>m.role==='OWNER');
 if(!chosen)throw new NoAccessError();
 if(!hasRole(chosen.role,roles))throw new HttpError(403,'Je hebt geen toestemming voor deze actie.');
 return {db,user,workspaceId:chosen.workspaceId,role:chosen.role};
}
// Mafix administrator: listed in public.platform_admins (checked with the
// service role) and with a confirmed e-mail address. Never derived from an
// e-mail address or a client-supplied flag. Access decisions are checked once
// more by the database itself (set_workspace_access).
async function isPlatformAdmin(user:{id:string;email_confirmed_at?:string}){if(!user.email_confirmed_at)return false;const {data,error}=await adminClient().from('platform_admins').select('user_id').eq('user_id',user.id).maybeSingle();return !error&&!!data;}
export async function platformAdmin(){const {db,user}=await identity();if(!await isPlatformAdmin(user))throw new HttpError(403,'Geen toegang.');return {db,user};}
// CSRF check (see src/lib/origin.ts): only pages of this site may post.
export function sameOrigin(request:Request){if(!originAllowed(request.headers.get('origin'),{appUrl:appUrl(),host:request.headers.get('x-forwarded-host')||request.headers.get('host'),extra:process.env.ALLOWED_ORIGINS,production:process.env.NODE_ENV==='production'}))throw new HttpError(403,'Ongeldige aanvraag.');}
export async function limited(key:string,limit=20){const {data,error}=await adminClient().rpc('consume_rate_limit',{p_key:key,p_limit:limit,p_window:60});if(error)throw new HttpError(503,'Probeer het later opnieuw.');if(!data)throw new HttpError(429,'Te veel aanvragen. Probeer het later opnieuw.');}
export async function audit(workspaceId:string,userId:string,event:string){const {error}=await adminClient().from('audit_logs').insert({workspace_id:workspaceId,actor_id:userId,event});if(error)throw new HttpError(503,'Actie kon niet worden geregistreerd.');}
export function failure(error:unknown){const known=error instanceof HttpError;console.error(JSON.stringify({event:'request_failed',code:known?error.status:503}));return NextResponse.json({error:known?error.message:'Deze functie is nog niet beschikbaar. Probeer het later opnieuw.',...(error instanceof NoAccessError?{access:'none'}:{}),...(known&&error.status===402?{plan_limit:true,upgrade:(error as {upgrade?:string|null}).upgrade??null}:{})},{status:known?error.status:503,headers:{'Cache-Control':'no-store'}});}
