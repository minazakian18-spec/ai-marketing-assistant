import {createHash} from 'node:crypto';
import {packImages,unpackImages} from '@/lib/workspace-images';
import {NextResponse} from 'next/server';
import {workspace,failure,HttpError,sameOrigin,limited} from '@/lib/server/access';
import {adminClient} from '@/lib/server/supabase';
import {emptyWorkspace} from '@/lib/storage';
import {contactUnsubscribes,contactConsentGuard,syncNewsletterContacts} from '@/lib/server/newsletter';
import type {Contact} from '@/lib/types';
import {brandProfileSchema,brandAssetsValid} from '@/lib/server/brand-validation';
import {z} from 'zod';
import {copyValid} from '@/lib/studio';
import {ideasValid,notesValid} from '@/lib/studio-board';
import {socialFieldsValid} from '@/lib/social-platforms';
import {campaignValid,campaignLinksValid} from '@/lib/campaigns';
import {goalsValid} from '@/lib/insights';
import {adsIdeasValid,conversionValuesValid} from '@/lib/ads-knowledge';
import {carouselValid} from '@/lib/carousel';
import {workspacePlan} from '@/lib/server/plan';
// Newsletter signups are merged into the stored contacts when the workspace is
// loaded (syncNewsletterContacts); saves keep unsubscribes and suppressions in
// step with the Contacts module.
const print=(s:string)=>createHash('sha256').update(s).digest('hex');
// ?deel=tekst: everything, with large photos replaced by a mark (src/lib/workspace-images.ts).
// ?deel=beelden: only those photos. Without "deel" the whole document, as before.
export async function GET(request:Request){try{const part=new URL(request?.url||'http://x').searchParams.get('deel');const {db,user,workspaceId,role}=await workspace();
 const [{data,error},{data:personal,error:profileError}]=await Promise.all([db.from('business_profiles').select('data,version').eq('workspace_id',workspaceId).single(),part==='beelden'?{data:null,error:null}:db.from('profiles').select('full_name,first_name,last_name,phone,photo').eq('id',user.id).single()]);
 if(error)throw new HttpError(503,'Werkruimte laden is niet gelukt.');
 if(part==='beelden')return NextResponse.json({images:packImages(data.data||{},print).images},{headers:{'Cache-Control':'no-store'}});
 if(profileError||!personal)throw new HttpError(503,'Profiel laden is niet gelukt.');
 const synced=await syncNewsletterContacts(workspaceId,data.data||{},data.version);const empty=structuredClone(emptyWorkspace);empty.contacts=[];empty.library=[];if(empty.review)empty.review.reviews=[];
 const stored=part==='tekst'?packImages(synced.data,print).data:synced.data;
 const value={...empty,...stored,profile:{...empty.profile,...stored.profile},account:{...empty.account,firstName:personal.first_name||personal.full_name||'',lastName:personal.last_name,phone:personal.phone,photo:personal.photo,email:user.email||''},integrations:empty.integrations};return NextResponse.json({data:value,version:synced.version,role,draftScope:workspaceId+":"+user.id},{headers:{'Cache-Control':'no-store'}});}catch(e){return failure(e);}}
export async function PUT(request:Request){try{sameOrigin(request);const {db,workspaceId,user}=await workspace(['OWNER','ADMIN']);const scope=(request.headers.get("X-Mafix-Scope")??request.headers.get("X-Mavix-Scope"));if(scope&&scope!==workspaceId+":"+user.id)return versionConflict();await limited('save:'+user.id,60);const text=await request.text();if(text.length>5_000_000)throw new HttpError(413,'Deze werkruimte is te groot.');const {data:sent,version}=z.object({version:z.number().int().nonnegative(),data:z.object({profile:z.object({name:z.string().max(160)}).passthrough(),posts:z.array(z.object({id:z.string(),status:z.enum(['draft','approved','scheduled','rejected','blocked','failed','published'])}).passthrough()).max(10000)}).passthrough()}).parse(JSON.parse(text));const {data:previous,error:previousError}=await db.from('business_profiles').select('data,version').eq('workspace_id',workspaceId).single();if(previousError)throw previousError;if(previous.version!==version)return versionConflict();
 // Photos the browser already had come back as a mark: put the stored ones back
 // before any check below, so everything is judged on the full document.
 const {data,missing}=unpackImages(sent,packImages(previous.data||{},print).images);if(missing.length)return versionConflict();
 if(data!==sent&&JSON.stringify(data).length>5_000_000)throw new HttpError(413,'Deze werkruimte is te groot.');
 const oldPosts=previous.data?.posts||[];if(data.posts.some(p=>p.status==='published'&&!oldPosts.some((old:{id:string;status:string})=>old.id===p.id&&old.status==='published')))throw new HttpError(409,'Publiceren vereist een echte provideractie. Er is niets gepubliceerd.');
 // Instagram confirmations (media id, permalink) are written by the server only.
 const igOf=(p:unknown)=>JSON.stringify((p as {instagram?:unknown}).instagram??null);
 const fbOf=(p:unknown)=>JSON.stringify((p as {facebook?:unknown}).facebook??null);
 const prOf=(p:unknown)=>JSON.stringify((p as {publishResults?:unknown}).publishResults??null);
 if(data.posts.some(p=>(p as {publishResults?:unknown}).publishResults!==undefined&&prOf(p)!==prOf(oldPosts.find((old:{id:string})=>old.id===p.id)||{})))throw new HttpError(409,'Een publicatieresultaat kan alleen door Mafix zelf worden vastgelegd.');
 if(data.posts.some(p=>(p as {facebook?:unknown}).facebook!==undefined&&fbOf(p)!==fbOf(oldPosts.find((old:{id:string})=>old.id===p.id)||{})))throw new HttpError(409,'Een Facebook-publicatie kan alleen door Mafix zelf worden vastgelegd.');
 if(data.posts.some(p=>!socialFieldsValid(p as {platforms?:unknown;facebookCaption?:unknown})))throw new HttpError(400,'Ongeldige platformkeuze of Facebook-tekst.');
 if(data.posts.some(p=>p.instagram!==undefined&&igOf(p)!==igOf(oldPosts.find((old:{id:string})=>old.id===p.id)||{})))throw new HttpError(409,'Een Instagram-publicatie kan alleen door Mafix zelf worden vastgelegd.');
 const dlOf=(c:unknown)=>JSON.stringify((c as {delivery?:unknown}).delivery??null);const oldMails=(previous.data?.email?.campaigns||[]) as {id:string}[];
 if(((data.email as {campaigns?:unknown[]})?.campaigns||[]).some(c=>(c as {delivery?:unknown}).delivery!==undefined&&dlOf(c)!==dlOf(oldMails.find(o=>o.id===(c as {id:string}).id)||{})))throw new HttpError(409,'Een verzending kan alleen door Mafix zelf worden vastgelegd.');
 // Brand Hub: structured fields and images (PNG/JPEG/WebP data URLs only, size-limited).
 const profile=brandProfileSchema.parse(data.profile);
 // Content Studio marketing copy: own records in the same workspace blob.
 if(data.copies!==undefined&&(!Array.isArray(data.copies)||data.copies.length>1000||!data.copies.every(copyValid)))throw new HttpError(400,'Ongeldige extra teksten.');
 // Content Studio ideas board and notes.
 if(!ideasValid((data as {ideas?:unknown}).ideas))throw new HttpError(400,'Ongeldige ideeën.');
 if(!notesValid((data as {notes?:unknown}).notes))throw new HttpError(400,'Ongeldige notities.');
 // Instagram carousels: slide data within limits.
 if(data.posts.some(p=>!carouselValid((p as {carousel?:unknown}).carousel)))throw new HttpError(400,'Ongeldige carrousel.');
 // New carousels need the carousel entitlement (Growth and Premium); existing ones stay editable.
 const hadCarousel=new Set(oldPosts.filter((o:{carousel?:unknown})=>o.carousel).map((o:{id:string})=>o.id));
 if(data.posts.some(p=>(p as {carousel?:unknown}).carousel&&!hadCarousel.has(p.id))){const wpc=await workspacePlan(workspaceId);if(!wpc.plan.entitlements.includes('carousels'))throw new HttpError(402,`Carrousels zitten niet in je ${wpc.plan.name}-abonnement. Maak complete Instagram-carrousels met Mafix Growth.`);}
 // Insights goals: at most one per kind, within sane ranges.
 if(!goalsValid(data.goals))throw new HttpError(400,'Ongeldige doelen.');
 // Saved Google Ads ideas (Nieuwe advertentie-ideeën).
 if(!adsIdeasValid((data as {adsIdeas?:unknown}).adsIdeas))throw new HttpError(400,'Ongeldige advertentie-ideeën.');
 if(!conversionValuesValid((data as {adsConversionValues?:unknown}).adsConversionValues))throw new HttpError(400,'Ongeldige conversiewaarden.');
 // Content Studio campaigns: own small records; items only link to them (campaignId).
 if(data.campaigns!==undefined&&(!Array.isArray(data.campaigns)||data.campaigns.length>500||!data.campaigns.every(campaignValid)))throw new HttpError(400,'Ongeldige campagnes.');
 if(!campaignLinksValid(data as unknown as Parameters<typeof campaignLinksValid>[0]))throw new HttpError(400,'Een concept verwijst naar een campagne die niet bestaat.');
 if(!brandAssetsValid(profile,previous.data?.profile||{}))throw new HttpError(400,'Ongeldige afbeelding. Gebruik een PNG-, JPG- of WebP-bestand binnen de uploadlimiet.');
 const before=(Array.isArray(previous.data?.contacts)?previous.data.contacts:[]) as Contact[],after=(Array.isArray(data.contacts)?data.contacts:[]) as Contact[];
 // Contacts per plan. Existing contacts are never removed; only growth beyond the limit is refused.
 const wp=await workspacePlan(workspaceId);if(after.length>before.length&&after.length>wp.plan.contacts)throw new HttpError(402,`Je ${wp.plan.name}-abonnement heeft ruimte voor ${wp.plan.contacts.toLocaleString('nl-NL')} contacten. Verwijder contacten of kies een groter abonnement.`);
 // Refuse re-subscribing suppressed addresses; record new unsubscribes first.
 await contactConsentGuard(workspaceId,before,after);const unsubscribes=contactUnsubscribes(workspaceId,before,after);
 delete data.account;delete data.integrations;delete data.notifications;
 if(unsubscribes.length){const {data:next,error}=await adminClient().rpc("save_workspace_with_unsubscribes",{p_workspace:workspaceId,p_version:version,p_data:data,p_unsubscribes:unsubscribes});if(error|| (next!==null&&typeof next!=="number"))throw new HttpError(503,"Opslaan en uitschrijven is niet gelukt.");return next===null?versionConflict():NextResponse.json({version:next});}
 // Written with the service role after every check above: browsers have no direct
 // write access to business_profiles (202610230002_business_profiles_server_writes.sql).
 const {data:updated,error}=await adminClient().from('business_profiles').update({data,version:version+1,updated_at:new Date().toISOString()}).eq('workspace_id',workspaceId).eq('version',version).select('version').maybeSingle();if(error)throw new HttpError(503,'Opslaan is niet gelukt.');// The only 409 that means "saved elsewhere": the client offers a reload for this code alone.
 if(!updated)return versionConflict();return NextResponse.json(updated);}catch(e){if(e instanceof z.ZodError)return failure(new HttpError(400,'Ongeldige werkruimtegegevens.'));return failure(e);}}

function versionConflict(){return NextResponse.json({error:"De werkruimte is gewijzigd. Herlaad voor je opnieuw opslaat.",code:"version_conflict"},{status:409});}
