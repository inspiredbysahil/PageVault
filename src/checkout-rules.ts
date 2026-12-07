// Pure, shared rules; never authoritative for payment settlement.
export function paymentUri(payee:string,name:string,amountPaise:number,order:string):string{
 if(!/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/.test(payee.trim())||!name.trim()||!Number.isSafeInteger(amountPaise)||amountPaise<1)throw new Error('Payment details unavailable');
 const fields={pa:payee.trim(),pn:name.trim(),am:(amountPaise/100).toFixed(2),cu:'INR',tn:'PageVault '+order.slice(0,8)};
 return 'upi://pay?'+Object.entries(fields).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
}
export function normalizeReference(value:string):string{return value.trim().replace(/[\s-]/g,'').toUpperCase()}
export function validReference(value:string):boolean{return /^[A-Z0-9]{6,40}$/.test(normalizeReference(value))}
export function canSubmit(status:string):boolean{return status==='pending_payment'||status==='rejected'}
export function fitScale(mode:'width'|'page',width:number,height:number,pageWidth:number,pageHeight:number):number{
 if([width,height,pageWidth,pageHeight].some(n=>!Number.isFinite(n)||n<=0))return 0;
 return mode==='page'?Math.min(width/pageWidth,height/pageHeight):width/pageWidth;
}

export function validEvidence(file:{size:number;type:string}|null|undefined):boolean{return !!file&&Number.isFinite(file.size)&&file.size>0&&file.size<=2097152&&['image/jpeg','image/png','image/webp'].includes(file.type)}
