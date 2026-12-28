import type {ButtonHTMLAttributes} from 'react'
import type {Rows} from '../core/types'
import {attempt,closeDialog,newRows,setTitle} from '../calc/book'
import {app,useApp} from '../calc/state'
import {t} from '../language'
import {Button,Field} from './ui'

/** A button that explains what went wrong when its action fails. */
export function Act({run,...props}:{run:()=>unknown;primary?:boolean}&ButtonHTMLAttributes<HTMLButtonElement>){
 return <Button {...props} onClick={()=>attempt(run)}/>
}
/** Closes the dialog before it runs. */
export const Leave=({run,...props}:Parameters<typeof Act>[0])=><Act {...props} run={()=>{closeDialog();run()}}/>
export function ResultButton({rows}:{rows:Rows}){
 return <Leave primary run={()=>newRows(rows)}>{t('Results to new sheet','Resultados en hoja nueva')}</Leave>
}
export function WorkbookName(){
 useApp()
 return <Field label={t('Workbook title','Título del libro')} className="bookName" value={app.title} onChange={setTitle} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
}
