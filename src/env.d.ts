/// <reference types="vite/client" />
/** Written by vite.config.ts, because the website and the single file start their workers differently. */
declare module 'virtual:runtime'{
 export function spawn(name:'calculate'|'worker'):Worker
 export function manual(name:'guide.txt'|'guide-es.txt'):Promise<string>
 export const icon:string
 export const website:boolean
}
