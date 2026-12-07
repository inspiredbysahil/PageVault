import {createClient} from '@supabase/supabase-js';
import {clsx, type ClassValue} from 'clsx';import {twMerge} from 'tailwind-merge';
export const cn=(...v:ClassValue[])=>twMerge(clsx(v));
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;const key=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
export const configured=!!url&&!!key&&!url.includes('YOUR_PROJECT')&&!key.includes('YOUR_PUBLIC');
export const supabase=createClient(configured?url!:'https://example.supabase.co',configured?key!:'missing-config');
export type Product={id:string;title:string;description:string;short_description:string;category_id:string|null;categories?:{name:string}|null;price_paise:number;list_price_paise:number|null;pages:number|null;bytes:number|null;language:string;cover_path:string|null;preview_path:string|null;access_mode:'view'|'download';published:boolean;archived:boolean;featured:boolean;created_at:string};
export type Category={id:string;name:string};export type Profile={id:string;email:string;display_name:string;role:'admin'|'customer';suspended:boolean;created_at:string};
export type Settings={id:string;guest_checkout_enabled:boolean;store_name:string;logo_path:string|null;upi_id:string;payee_name:string;qr_path:string|null;payment_instructions:string;support_email:string;whatsapp:string;refund_policy:string;terms:string;privacy_policy:string;announcement:string};
export type Order={id:string;customer_id:string;amount_paise:number;status:string;upi_id:string;payee_name:string;payment_instructions:string;qr_path:string|null;created_at:string;order_items?:{product_id:string;title_snapshot:string}[]|{product_id:string;title_snapshot:string};payments?:Payment[];profiles?:Profile};
export type Payment={id:string;order_id:string;customer_id:string;utr:string|null;screenshot_path:string|null;status:string;rejection_reason:string|null;created_at:string;orders?:Order;profiles?:Profile;admin_payment_notes?:{note:string}|{note:string}[]|null};
export type Purchase={id:string;customer_id:string;product_id:string;order_id:string;active:boolean;created_at:string;products?:Product;orders?:{status:string};reading_progress?:{page:number}[]|{page:number}};
export const money=(p:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(p/100);export const date=(s:string)=>new Date(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});export const label=(s:string)=>s.replaceAll('_',' ');
export function errorText(e:unknown){return typeof e==='object'&&e&&'message'in e?String(e.message):String(e);}
export function unwrap<T>(r:{data:T;error:unknown}):NonNullable<T>{if(r.error)throw r.error;if(r.data===null||r.data===undefined)throw new Error('No data returned');return r.data as NonNullable<T>;}
export function ensure(r:{error:unknown}){if(r.error)throw r.error;}
export async function signed(bucket:string,path:string|null){if(!path)return null;return unwrap(await supabase.storage.from(bucket).createSignedUrl(path,300)).signedUrl;}
export async function vault(action:string,body:FormData|Record<string,unknown>){const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error('Please sign in');const form=body instanceof FormData;const r=await fetch(`${url}/functions/v1/vault?action=${encodeURIComponent(action)}`,{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,apikey:key!,...(!form?{'Content-Type':'application/json'}:{})},body:form?body:JSON.stringify(body)});if(!r.ok){const data=await r.json().catch(()=>({}));throw new Error(data.error||`Request failed (${r.status})`);}return r;}
export async function upload(bucket:string,file:File){const f=new FormData();f.set('bucket',bucket);f.set('file',file);return await (await vault('upload',f)).json() as {path:string;pages?:number;bytes:number};}

export function one<T>(v:T[]|T|null|undefined):T|undefined{return Array.isArray(v)?v[0]:v??undefined;}
