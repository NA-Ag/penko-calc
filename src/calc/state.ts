import {useSyncExternalStore,type ReactNode} from 'react'
import {area,column,type Grid} from '../core/engine'
import type {CellStyle,Sheet,Value} from '../core/types'

export type Section='home'|'insert'|'layout'|'formulas'|'data'|'review'|'find'|'view'|'script'
/** One undoable change. The numbers say which sheet it belongs to. */
export interface Command{
 active:number
 changes:[id:string,before:string,after:string][]
 formats:[id:string,before:CellStyle,after:CellStyle][]
 metadata:[key:keyof Sheet,before:unknown,after:unknown][]
 renamed?:[sheet:number,id:string,before:string,after:string][]
}
export interface DialogAction{label:string;run:()=>void;primary?:boolean}
export interface DialogSpec{
 title:string;text?:string;className?:string;body?:ReactNode;actions?:DialogAction[]
 /** An extra warning above the contents. */
 alert?:string
 /** The dialog cannot be closed while a file is being read. */
 busy?:boolean
}
export interface Recovery{id:string;password:string;serial:number;timer?:ReturnType<typeof setTimeout>}
/** What the interface shows about the active cell. It is worked out once after every change. */
export interface CellView{
 cell:string;value:Value;raw:string;readOnly:boolean;locked:boolean
 choices:string[]|null;picked:string;stats:string;status:string
}

/**
 * The open workbook and the state of the workspace. Sheets hold large maps that are edited in
 * place, so components subscribe to a counter instead of comparing copies.
 */
export const app={
 sheets:[] as Sheet[],active:0,title:'',dirty:false,
 script:null as string|null,
 undo:[] as Command[],redo:[] as Command[],
 x:1,y:1,anchor:[1,1] as [number,number],left:0,topRow:0,zoom:1,dragging:false,
 /** Goes up with every change to the workbook. */
 revision:0,
 /** Goes up whenever the active cell or its contents are read again. */
 stamp:0,panelStamp:0,
 section:'' as Section|'',opens:0,lastSection:'home' as Section,
 /** What the function list of the Formulas panel starts with. */
 functionFilter:'',
 recording:false,recorded:[] as string[],recovery:null as Recovery|null,
 dark:false,lines:true,focus:false,leftClosed:false,rightClosed:false,
 dialog:null as DialogSpec|null,dialogId:0,
 editing:null as {left:number;top:number;width:number;height:number}|null,
 paper:null as ReactNode,
 view:{cell:'A1',value:'',raw:'',readOnly:false,locked:false,choices:null,picked:'',stats:'',status:''} as CellView
}
let version=0
const listeners=new Set<()=>void>()
/** Redraws the components that use the workbook. */
export function emit(){
 version++
 listeners.forEach(fn=>fn())
}
const subscribe=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}}
export function useApp(){
 useSyncExternalStore(subscribe,()=>version)
 return app
}

export const sheet=():Sheet=>app.sheets[app.active]
export const grid=():Grid=>sheet().grid
export const key=()=>column(app.x)+app.y
export const anchorKey=()=>column(app.anchor[0])+app.anchor[1]
export const single=()=>app.x===app.anchor[0]&&app.y===app.anchor[1]
export const range=()=>anchorKey()+':'+key()
export const selected=()=>[...area(anchorKey(),key())]
export const allCharts=()=>sheet().chart?[sheet().chart!,...sheet().extraCharts]:[]

export const narrow=()=>matchMedia('(max-width:690px)').matches
