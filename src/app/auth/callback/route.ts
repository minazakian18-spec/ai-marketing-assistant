import {NextResponse} from 'next/server';
import {authClient,appUrl} from '@/lib/server/supabase';
// Behind the hosting proxy request.url holds the internal address
// (0.0.0.0:3000), so redirects are built from APP_URL.
export async function GET(request:Request){const url=new URL(request.url);const origin=appUrl();try{const code=url.searchParams.get('code');if(code){const db=await authClient();const {error}=await db.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(new URL(url.searchParams.get('next')==='/reset-password'?'/reset-password':'/dashboard',origin));}}catch{/* No provider error or token in redirect. */}return NextResponse.redirect(new URL('/login?session=expired',origin));}
