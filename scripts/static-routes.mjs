import {mkdir,copyFile} from 'node:fs/promises';
for(const route of ['admin','login','register','forgot-password','reset-password','account','catalog','orders','library','info/support','info/privacy','info/terms','info/refund']){
 await mkdir('dist/'+route,{recursive:true});await copyFile('dist/index.html','dist/'+route+'/index.html');
}
