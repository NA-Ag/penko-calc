import {useState} from 'react'
import {openDialog,protectedNotice,renameSheet} from '../calc/book'
import {sheet} from '../calc/state'
import {Button,Field} from '../components/ui'
import {t} from '../language'

function Rename(){
 const [name,setName]=useState(sheet().name)
 return <>
  <Field label={t('Rename sheet','Renombrar hoja')} focus maxLength={31} value={name} onChange={setName}/>
  <Button primary onClick={()=>renameSheet(name)}>{t('Apply','Aplicar')}</Button>
 </>
}
export function renameDialog(){
 if(sheet().protection){protectedNotice();return}
 openDialog({title:t('Rename sheet','Renombrar hoja'),body:<Rename/>})
}
