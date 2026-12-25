import {DEMO_COOKIE, demoSession} from '@/lib/demo';
import {supabaseUrl,supabasePublicKey} from '@/lib/supabase-config';
import {requiresAuthentication} from '@/lib/security';
import {siteUrl} from '@/lib/site';
import {cookieMoves} from '@/lib/legacy-names';
import {OWNER_HEADER} from '@/lib/api-cache';
import {createHash} from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
// Public marketing pages need no session work: skipping the Supabase call
// keeps them fast (TTFB) and cacheable for visitors and search engines.
const isPublic=(p:string)=>p==='/'||p==='/pricing'||p==='/demo'||p==='/aanvragen'||p.startsWith('/aanvragen/')||p.startsWith('/legal/')||['/privacy','/voorwaarden','/cookies','/gegevens-verwijderen','/en/privacy','/en/terms','/verwerkersovereenkomst'].includes(p);
// Public endpoints that also work for visitors in test mode.
const publicApi=(p:string)=>p==='/api/applications';
// Redirect www and the previous production host to the configured canonical origin.
function canonicalRedirect(request:NextRequest){
 const host=(request.headers.get('host')||'').toLowerCase().split(':')[0];
 const canonical=new URL(siteUrl());
 const www=host==='www.'+canonical.hostname;
 const previous=canonical.hostname==='mafix.nl'&&host==='mavix.webbo-solutions.nl';
 if(!www&&!previous)return null;
 return NextResponse.redirect(new URL(request.nextUrl.pathname+request.nextUrl.search,canonical),308);
}
// Cookies saved under the old Mavix names move to the Mafix names: the request
// already carries the new name (so server code reads only new names) and the
// response stores it in the browser and clears the old one.
export async function proxy(request:NextRequest) {
 const moves=cookieMoves(request.cookies.getAll().map(c=>c.name));
 for(const m of moves){request.cookies.set(m.to,request.cookies.get(m.from)!.value);request.cookies.delete(m.from);}
 const response=await route(request);
 const secure=process.env.APP_URL?.startsWith('https:');
 for(const m of moves){response.cookies.set(m.to,request.cookies.get(m.to)!.value,{path:'/',sameSite:'lax',httpOnly:m.httpOnly,secure,...(m.maxAge?{maxAge:m.maxAge}:{})});response.cookies.set(m.from,'',{path:'/',maxAge:0});}
 return response;
}
async function route(request:NextRequest) {
 const www=canonicalRedirect(request);if(www)return www;
 let response=NextResponse.next({request});
 // The OAuth callback must exchange its one-time code before a session refresh
 // can rotate or clear the PKCE verifier cookie on the first sign-in.
 if(request.nextUrl.pathname==='/auth/callback')return response;
 if(isPublic(request.nextUrl.pathname)&&!demoSession(request.cookies.get(DEMO_COOKIE)?.value,process.env.NODE_ENV))return response;
 if(demoSession(request.cookies.get(DEMO_COOKIE)?.value,process.env.NODE_ENV)) {
  if(request.nextUrl.pathname.startsWith('/api/')&&!publicApi(request.nextUrl.pathname)) return NextResponse.json({error:'Deze functie vereist een echt account. In de testmodus worden alleen lokale voorbeeldgegevens gebruikt.'},{status:403});
  response.headers.set('Cache-Control','private, no-store');
  return response;
 }
 if(!supabaseUrl()||!supabasePublicKey()){if(requiresAuthentication(request.nextUrl.pathname))return NextResponse.redirect(new URL('/login?setup=required',request.url));return response;}
 const db=createServerClient(supabaseUrl(),supabasePublicKey(),{cookieOptions:{httpOnly:true,secure:process.env.APP_URL?.startsWith('https:'),sameSite:'lax',path:'/'},cookies:{getAll:()=>request.cookies.getAll(),setAll:values=>{for(const c of values)request.cookies.set(c.name,c.value);response=NextResponse.next({request});for(const c of values)response.cookies.set(c.name,c.value,c.options);}}});
 // The session token is checked here with the public keys of the project (ES256),
 // so a page does not wait for a round trip to Supabase; getClaims also renews an
 // expired session. Pages hold no customer data: every API asks Supabase itself
 // whether the session is still valid. The login pages do that here, so a session
 // that was ended elsewhere is cleared instead of sending someone back and forth.
 const path=request.nextUrl.pathname;const login=['/login','/register'].includes(path);
 const userId=login?(await db.auth.getUser()).data.user?.id:await sessionUser(db);
 if(!userId&&requiresAuthentication(path)){const redirect=NextResponse.redirect(new URL('/login',request.url));for(const c of response.cookies.getAll())redirect.cookies.set(c);return redirect;}
 if(userId&&login){const redirect=NextResponse.redirect(new URL('/dashboard',request.url));for(const c of response.cookies.getAll())redirect.cookies.set(c);return redirect;}
 // Lets the browser notice that another person or workspace answered than the one
 // this tab was opened for (src/lib/api-cache.ts). Says nothing about who that is.
 if(userId&&path.startsWith('/api/'))response.headers.set(OWNER_HEADER,createHash('sha256').update(userId+':'+(request.cookies.get('mafix-workspace')?.value||'')).digest('hex').slice(0,24));
 response.headers.set('Cache-Control','private, no-store');return response;
}
async function sessionUser(db:ReturnType<typeof createServerClient>){
 const {data,error}=await db.auth.getClaims().catch(()=>({data:null,error:true}));
 if(data?.claims.sub)return data.claims.sub;
 // The keys could not be read or the token does not match: Supabase decides.
 return error?(await db.auth.getUser()).data.user?.id:undefined;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|opengraph-image|.*\\.(?:svg|png|jpg|webp|ico)$).*)']};
